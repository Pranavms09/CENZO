import React, { useEffect, useRef, useState } from 'react';
import { Play, ExternalLink, TriangleAlert } from 'lucide-react';
import { formatUsdc, shortHash, EXPLORER_TX_BASE } from '../utils/format';
import { BUYER_URL, RUN_FINISHED_EVENT } from '../config';

// Buyer API run view (apps/buyer/src/server.ts `view`): units are integer base-unit strings.
interface RunStep { service_name: string; status: string; units: string; tx_hash: string | null; reason: string | null }
interface RunView {
  run_id: string;
  status: 'running' | 'done' | 'stopped_budget' | 'failed';
  budget_units: string;
  reserved_units: string;
  spent_units: string;
  steps: RunStep[];
  explanation: string | null;
  stop_reason: string | null;
  result: any;
}

const DEMO_SPEC = { pages: [1], sort: 'price_asc', limit: 1, currency: { base: 'GBP', quote: 'INR' }, summarize: { language: 'hi', per: 'all' } };
const MAX_BUDGET_UNITS = 50_000n; // UI cap: 0.05 USDC

/** "0.025" -> 25000n with string math; null if not a USDC amount with at most 6 decimals. */
function toUnits(usdc: string): bigint | null {
  const m = usdc.trim().match(/^(\d+)(?:\.(\d{0,6}))?$/);
  return m ? BigInt(m[1]) * 1_000_000n + BigInt((m[2] || '').padEnd(6, '0')) : null;
}

const STEP_CHIP: Record<string, string> = {
  paid: 'paid', paid_output_rejected: 'paid_output_rejected', refused: 'refused',
  failed_not_charged: 'failed_not_charged', settlement_unknown: 'paid_output_rejected',
};
const RUN_CHIP: Record<RunView['status'], string> = {
  running: 'refused', done: 'paid', stopped_budget: 'paid_output_rejected', failed: 'failed_not_charged',
};

export const RunTaskView: React.FC = () => {
  const [budget, setBudget] = useState('0.025');
  const [concurrency, setConcurrency] = useState(3);
  const [advanced, setAdvanced] = useState(false);
  const [taskText, setTaskText] = useState('Find the cheapest book on page 1, show its price in INR, and give me a Hindi summary.');
  const [run, setRun] = useState<RunView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [stalled, setStalled] = useState(false);
  const lastChange = useRef(Date.now());

  const active = starting || run?.status === 'running';
  const budgetUnits = toUnits(budget);
  const budgetError = budgetUnits === null ? 'Enter a USDC amount with at most 6 decimals, e.g. 0.025'
    : budgetUnits <= 0n || budgetUnits > MAX_BUDGET_UNITS ? 'Budget must be between 0.000001 and 0.05 USDC' : null;

  // Poll the run every second until a terminal status, then tell the ledger and wallet to refresh.
  useEffect(() => {
    if (!run || run.status !== 'running') return;
    const id = window.setInterval(async () => {
      try {
        const res = await fetch(`${BUYER_URL}/tasks/${encodeURIComponent(run.run_id)}`);
        if (!res.ok) throw new Error(`GET /tasks: HTTP ${res.status}`);
        const next: RunView = await res.json();
        const changed = next.steps.length !== run.steps.length || next.spent_units !== run.spent_units || next.reserved_units !== run.reserved_units;
        if (changed) lastChange.current = Date.now();
        setStalled(next.status === 'running' && Date.now() - lastChange.current > 10_000);
        setRun(next);
        setError(null);
        if (next.status !== 'running') window.dispatchEvent(new Event(RUN_FINISHED_EVENT));
      } catch (e) {
        setError(`Lost contact with the buyer: ${(e as Error).message}. Retrying…`);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [run]);

  const start = async () => {
    if (budgetError || budgetUnits === null || active) return;
    setStarting(true);
    setError(null);
    setRun(null);
    setStalled(false);
    try {
      const body = advanced
        ? { task: taskText, budget_units: budgetUnits.toString(), max_concurrency: concurrency }
        : { spec: DEMO_SPEC, budget_units: budgetUnits.toString(), max_concurrency: concurrency };
      const res = await fetch(`${BUYER_URL}/tasks`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      let j: any = null;
      try { j = await res.json(); } catch { /* non-JSON error body */ }
      if (res.status === 429) throw new Error(`Rate limited (${j?.detail || j?.error || '429'}). Wait a minute and try again.`);
      if (!res.ok) throw new Error(j?.detail || j?.error || `HTTP ${res.status}`);
      lastChange.current = Date.now();
      setRun({ run_id: j.run_id, status: 'running', budget_units: budgetUnits.toString(), reserved_units: '0', spent_units: '0', steps: [], explanation: null, stop_reason: null, result: null });
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg === 'Failed to fetch' ? `Cannot reach the buyer at ${BUYER_URL}. Is it running (npm run dev:all)?` : msg);
    } finally {
      setStarting(false);
    }
  };

  const b = run ? BigInt(run.budget_units) : 0n;
  const spent = run ? BigInt(run.spent_units) : 0n;
  const reserved = run ? BigInt(run.reserved_units) : 0n;
  const remaining = b - spent - reserved;
  const pct = (x: bigint) => (b > 0n ? Number((x * 10_000n) / b) / 100 : 0);
  const steps = run?.steps.filter(s => s.status !== 'estimate') ?? [];
  const estimate = run?.steps.find(s => s.status === 'estimate');
  const summary: string | null = run?.result?.summary_hi
    ?? (Array.isArray(run?.result?.books) ? run!.result.books.map((x: any) => x?.summary_hi).filter(Boolean).join('\n\n') || null : null);

  return (
    <div className="live-runner-box">
      <div role="note" style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px', padding: '10px 14px', borderRadius: 'var(--radius-md)', background: 'var(--status-paid-bg)', border: '1px solid var(--status-paid-border)', color: 'var(--status-paid-text)', fontSize: '0.85rem', fontWeight: 600 }}>
        <TriangleAlert size={16} />
        Real payment on Base Sepolia testnet USDC.
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '16px' }}>
        <label>
          <span className="stat-label">Budget (USDC, max 0.05)</span>
          <input id="run-budget" className="search-input" style={{ width: '100%' }} value={budget} onChange={e => setBudget(e.target.value)} disabled={active} inputMode="decimal" />
          <span className="stat-sub">{budgetError ?? `${budgetUnits} base units`}</span>
        </label>
        <label>
          <span className="stat-label">max_concurrency</span>
          <select id="run-concurrency" className="filter-select" style={{ width: '100%' }} value={concurrency} onChange={e => setConcurrency(Number(e.target.value))} disabled={active}>
            {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      </div>

      {!advanced ? (
        <div style={{ marginBottom: '16px' }}>
          <span className="stat-label">Demo task (structured spec)</span>
          <pre className="schema-viewer-pre" style={{ marginTop: '6px' }}>{JSON.stringify(DEMO_SPEC, null, 2)}</pre>
          <span className="stat-sub">Cheapest book on page 1, price in INR, one Hindi summary. About 0.017 USDC at listed prices.</span>
        </div>
      ) : (
        <label style={{ display: 'block', marginBottom: '16px' }}>
          <span className="stat-label">Free-text task (may fail if the parser quota is exhausted)</span>
          <textarea className="search-input" style={{ width: '100%', minHeight: '70px' }} value={taskText} onChange={e => setTaskText(e.target.value)} disabled={active} maxLength={2000} />
        </label>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '20px' }}>
        <button id="run-task-btn" className="btn-primary" onClick={start} disabled={active || !!budgetError}>
          <Play size={14} />
          {starting ? 'Starting…' : run?.status === 'running' ? 'Running…' : 'Run task'}
        </button>
        <button type="button" className="schema-accordion-btn" onClick={() => setAdvanced(a => !a)} disabled={active}>
          {advanced ? 'Use demo spec' : 'Advanced: free text'}
        </button>
      </div>

      {error && <div role="alert" className="status-badge failed_not_charged" style={{ whiteSpace: 'normal', marginBottom: '16px' }}>{error}</div>}

      {run && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px', flexWrap: 'wrap' }}>
            <span id="run-status" className={`status-badge ${RUN_CHIP[run.status]}`}>{run.status}</span>
            <span className="mono-text" style={{ color: 'var(--text-muted)' }}>run {run.run_id.slice(0, 8)}</span>
            {estimate && <span className="stat-sub">{estimate.reason}</span>}
          </div>

          {/* Budget bar: spent | reserved | remaining */}
          <div style={{ display: 'flex', height: '10px', borderRadius: 'var(--radius-full)', overflow: 'hidden', background: 'var(--bg-tertiary)' }}>
            <div style={{ width: `${pct(spent)}%`, background: 'var(--accent)' }} />
            <div style={{ width: `${pct(reserved)}%`, background: 'var(--status-amber-border)' }} />
          </div>
          <div id="run-budget-label" className="stat-sub" style={{ marginBottom: '16px' }}>
            spent ${formatUsdc(spent)} · reserved ${formatUsdc(reserved)} · remaining ${formatUsdc(remaining)} of ${formatUsdc(b)} USDC
          </div>

          {stalled && (
            <div className="status-badge paid_output_rejected" style={{ whiteSpace: 'normal', marginBottom: '12px' }}>
              Waiting for facilitator settlement (can take up to ~70 s). Money moves only on success.
            </div>
          )}

          <div className="table-container">
            <table className="data-table" aria-label="Run steps">
              <thead><tr><th>Service</th><th>Status</th><th>Amount (USDC)</th><th>Tx</th><th>Reason</th></tr></thead>
              <tbody>
                {steps.length === 0 ? (
                  <tr><td colSpan={5} className="stat-sub">{run.status === 'running' ? 'Quoting and paying…' : 'No paid steps.'}</td></tr>
                ) : steps.map((s, i) => (
                  <tr key={i}>
                    <td className="mono-text">{s.service_name}</td>
                    <td><span className={`status-badge ${STEP_CHIP[s.status] ?? 'refused'}`}>{s.status === 'settlement_unknown' ? 'settling' : s.status.replace(/_/g, ' ')}</span></td>
                    <td className="mono-text">${formatUsdc(/^\d+$/.test(s.units) ? s.units : '0')}</td>
                    <td>
                      {s.tx_hash ? (
                        <a className="tx-link" href={`${EXPLORER_TX_BASE}${s.tx_hash}`} target="_blank" rel="noopener noreferrer">
                          {shortHash(s.tx_hash)} <ExternalLink size={11} />
                        </a>
                      ) : <span className="mono-text" style={{ color: 'var(--text-muted)' }}>—</span>}
                    </td>
                    <td className="stat-sub" style={{ whiteSpace: 'normal', maxWidth: '360px' }}>{s.reason ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {run.stop_reason && <p id="run-stop-reason" className="explanation-box">{run.stop_reason}</p>}

          {run.status !== 'running' && (
            <div style={{ marginTop: '16px' }}>
              <span className="stat-label">Result</span>
              <div className="explanation-box" style={{ whiteSpace: 'pre-wrap' }}>{summary ?? 'No summary returned.'}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
