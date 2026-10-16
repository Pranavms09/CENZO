import React, { useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../api/client";
import type { TaskStatusResponse, TaskStep } from "../types/contracts";
import { formatTx, formatUsdc, getExplorerTxUrl, parseUsdcToUnits } from "../utils/format";

const POLL_MS = 1000;
const MAX_POLL_FAILURES = 3;
const TERMINAL = new Set(["done", "stopped_budget", "failed"]);

function stepTone(status: string): "ok" | "bad" | "wait" {
  const s = status.toLowerCase();
  if (/(fail|refus|reject|error)/.test(s)) return "bad";
  if (/(paid|done|ok|success|settled)/.test(s)) return "ok";
  return "wait";
}

function BudgetMeter({ run }: { run: TaskStatusResponse }) {
  const budget = Math.max(run.budget_units, 0);
  const spent = Math.min(Math.max(run.spent_units, 0), budget);
  const reserved = Math.min(Math.max(run.reserved_units, 0), budget - spent);
  const remaining = budget - spent - reserved;
  const pct = (n: number) => (budget > 0 ? (n / budget) * 100 : 0);
  const inconsistent = run.spent_units + run.reserved_units > run.budget_units;
  return (
    <section className="task-card" aria-label="Budget meter">
      <h2 className="task-h2">Budget</h2>
      <div
        className="meter"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={budget}
        aria-valuenow={spent + reserved}
        aria-label={`Spent ${formatUsdc(spent)} and reserved ${formatUsdc(reserved)} of ${formatUsdc(budget)} USDC`}
      >
        <div className="meter-spent" style={{ width: `${pct(spent)}%` }} />
        <div className="meter-reserved" style={{ width: `${pct(reserved)}%` }} />
      </div>
      <dl className="meter-figures">
        <div><dt><span className="swatch swatch-spent" />Spent</dt><dd>{formatUsdc(spent)}</dd></div>
        <div><dt><span className="swatch swatch-reserved" />Reserved</dt><dd>{formatUsdc(reserved)}</dd></div>
        <div><dt><span className="swatch swatch-left" />Remaining</dt><dd>{formatUsdc(remaining)}</dd></div>
        <div><dt>Budget</dt><dd>{formatUsdc(budget)}</dd></div>
      </dl>
      <p className="task-muted">USDC (Base Sepolia testnet).</p>
      {inconsistent && (
        <p className="task-warn" role="status">
          The API reported spent + reserved above the budget ({formatUsdc(run.spent_units)} + {formatUsdc(run.reserved_units)}); bars are capped.
        </p>
      )}
    </section>
  );
}

function Steps({ steps, running }: { steps: TaskStep[]; running: boolean }) {
  return (
    <section className="task-card" aria-label="Execution steps">
      <h2 className="task-h2">Steps</h2>
      {steps.length === 0 ? (
        <p className="task-muted">{running ? "Waiting for the buyer to pick its first service…" : "No purchases were made."}</p>
      ) : (
        <ol className="steps">
          {steps.map((s, i) => (
            <li key={i} className="step">
              <span className="step-name">{s.service_name}</span>
              <span className={`badge badge-${stepTone(s.status)}`}>{s.status.replace(/_/g, " ")}</span>
              <span className="step-units">{formatUsdc(s.units)} USDC</span>
              {s.tx_hash ? (
                <a href={getExplorerTxUrl(s.tx_hash)} target="_blank" rel="noreferrer" className="step-tx">
                  {formatTx(s.tx_hash)} ↗
                </a>
              ) : (
                <span className="task-muted">no tx</span>
              )}
              {s.reason && <span className="task-muted step-reason">{s.reason}</span>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export const TaskPage: React.FC = () => {
  const [task, setTask] = useState("");
  const [budget, setBudget] = useState("0.05");
  const [concurrency, setConcurrency] = useState(2);
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [run, setRun] = useState<TaskStatusResponse | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [pollStopped, setPollStopped] = useState(false);
  const [pollTick, setPollTick] = useState(0); // bump to restart polling after interruption
  const submitCtrl = useRef<AbortController | null>(null);
  const inFlight = useRef(false); // synchronous guard against double submit

  const budgetUnits = parseUsdcToUnits(budget);
  const errors: string[] = [];
  if (!task.trim()) errors.push("Enter a task description.");
  if (budgetUnits === null) errors.push("Budget must be a USDC amount with at most 6 decimals, e.g. 0.05.");
  else if (budgetUnits <= 0n) errors.push("Budget must be greater than zero.");
  else if (budgetUnits > BigInt(Number.MAX_SAFE_INTEGER)) errors.push("Budget is too large.");
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 5) errors.push("Concurrency must be between 1 and 5.");

  const active = runId !== null && !(run && TERMINAL.has(run.status));

  // Polling loop: one in-flight request at a time; aborted on unmount, new run, or restart.
  useEffect(() => {
    if (!runId) return;
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    setPollStopped(false);
    const tick = async () => {
      try {
        const next = await apiClient.getTask(runId, ctrl.signal);
        if (ctrl.signal.aborted) return;
        failures = 0;
        setPollError(null);
        setRun(next);
        if (TERMINAL.has(next.status)) return;
      } catch (e) {
        if (ctrl.signal.aborted) return;
        failures += 1;
        setPollError(e instanceof Error ? e.message : "Polling failed");
        if (failures >= MAX_POLL_FAILURES) {
          setPollStopped(true);
          return;
        }
      }
      timer = setTimeout(tick, POLL_MS);
    };
    void tick();
    return () => {
      ctrl.abort();
      if (timer) clearTimeout(timer);
    };
  }, [runId, pollTick]);

  useEffect(() => () => submitCtrl.current?.abort(), []);

  const onSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setTouched(true);
      if (errors.length > 0 || inFlight.current || active || budgetUnits === null) return;
      inFlight.current = true;
      setSubmitting(true);
      setSubmitError(null);
      setRun(null);
      setPollError(null);
      setRunId(null);
      const ctrl = new AbortController();
      submitCtrl.current = ctrl;
      try {
        const res = await apiClient.submitTask(
          { task: task.trim(), budget_units: Number(budgetUnits), max_concurrency: concurrency },
          ctrl.signal,
        );
        if (!ctrl.signal.aborted) setRunId(res.run_id);
      } catch (err) {
        if (!ctrl.signal.aborted) setSubmitError(err instanceof Error ? err.message : "Submission failed");
      } finally {
        inFlight.current = false;
        if (!ctrl.signal.aborted) setSubmitting(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [task, budget, concurrency, active],
  );

  const reset = () => {
    submitCtrl.current?.abort();
    inFlight.current = false;
    setRunId(null);
    setRun(null);
    setPollError(null);
    setSubmitError(null);
    setSubmitting(false);
  };

  const locked = submitting || active;

  return (
    <div className="animate-fade-in task-page">
      <header>
        <h1 className="task-h1">Run a Task</h1>
        <p className="task-muted">
          Give the buyer agent a task and a budget. It buys from registry services over x402; the meter and steps update every second.
          {apiClient.isMockMode() && " Mock buyer active: no on-chain payments are made."}
        </p>
      </header>

      <form className="task-card" onSubmit={onSubmit} noValidate aria-busy={submitting}>
        <label className="field">
          <span>Task</span>
          <textarea
            rows={3}
            value={task}
            onChange={(e) => setTask(e.target.value)}
            disabled={locked}
            placeholder="e.g. Get the USD to INR rate and summarize a book page in Hindi"
            aria-invalid={touched && !task.trim()}
          />
        </label>
        <div className="field-row">
          <label className="field">
            <span>Budget (USDC)</span>
            <input
              inputMode="decimal"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              disabled={locked}
              aria-invalid={touched && (budgetUnits === null || budgetUnits <= 0n)}
            />
            <small className="task-muted">{budgetUnits !== null ? `= ${budgetUnits.toString()} base units` : "Invalid amount"}</small>
          </label>
          <label className="field">
            <span>Max concurrency (1–5)</span>
            <input
              type="number"
              min={1}
              max={5}
              step={1}
              value={concurrency}
              onChange={(e) => setConcurrency(Number(e.target.value))}
              disabled={locked}
            />
          </label>
        </div>
        {touched && errors.length > 0 && (
          <ul className="task-error" role="alert">
            {errors.map((m) => <li key={m}>{m}</li>)}
          </ul>
        )}
        {submitError && <div className="task-error" role="alert"><strong>Could not start the task.</strong> {submitError}</div>}
        <div className="actions">
          <button type="submit" className="btn-primary" disabled={locked}>
            {submitting ? "Submitting…" : active ? "Running…" : "Run task"}
          </button>
          {runId && !active && <button type="button" className="btn-secondary" onClick={reset}>New task</button>}
        </div>
      </form>

      {pollError && active && (
        <div className="task-error" role="alert">
          <strong>{pollStopped ? "Lost contact with the buyer." : "Polling hiccup, retrying…"}</strong> {pollError}
          {pollStopped && (
            <div>
              <button type="button" className="btn-secondary" onClick={() => setPollTick((n) => n + 1)}>Resume polling</button>
            </div>
          )}
        </div>
      )}

      {runId && !run && !pollError && (
        <div className="task-card task-muted" role="status">Run <code>{runId}</code> started. Waiting for first status…</div>
      )}

      {!runId && !submitting && !submitError && (
        <div className="task-card task-muted">No run yet. Submit a task above to see live spending, steps and the final explanation.</div>
      )}

      {run && (
        <>
          <div className="run-head">
            <code>{run.run_id}</code>
            <span className={`badge badge-${run.status === "done" ? "ok" : run.status === "running" ? "wait" : "bad"}`} role="status">
              {run.status.replace(/_/g, " ")}
            </span>
          </div>

          {run.status === "stopped_budget" && (
            <div className="task-error task-stop" role="alert">
              <strong>Stopped: budget limit reached.</strong>
              <p>{run.stop_reason ?? "The API did not return a stop_reason."}</p>
            </div>
          )}
          {run.status === "failed" && (
            <div className="task-error" role="alert">
              <strong>Task failed.</strong> {run.stop_reason ?? "The API did not return a reason."}
            </div>
          )}

          <BudgetMeter run={run} />
          <Steps steps={run.steps} running={run.status === "running"} />

          {TERMINAL.has(run.status) && (
            <section className="task-card" aria-label="Explanation">
              <h2 className="task-h2">What was bought, from whom, why, and cost</h2>
              {run.explanation ? <p className="explain">{run.explanation}</p> : <p className="task-muted">The buyer returned no explanation for this run.</p>}
              <p className="task-muted">Total spent: <strong>{formatUsdc(run.spent_units)} USDC</strong></p>
            </section>
          )}
        </>
      )}
    </div>
  );
};
