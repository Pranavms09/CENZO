// Mock buyer agent: a time-driven simulation so the Run a Task page can be exercised without a live buyer.
// Contract mirrors TaskStatusResponse. Tx hashes are deliberately null (mock runs settle nothing on-chain).
import type { TaskStatusResponse, TaskSubmitRequest, TaskSubmitResponse, TaskStep } from "../types/contracts";

interface MockRun {
  req: TaskSubmitRequest;
  startedAt: number;
}

const runs = new Map<string, MockRun>();
const STEP_MS = 1500;
const PLAN: { service_name: string; units: number }[] = [
  { service_name: "FX Rate (data)", units: 2000 },
  { service_name: "Books Scraper (scraping)", units: 5000 },
  { service_name: "Hindi Summarize (inference)", units: 10000 },
];

export function mockSubmitTask(req: TaskSubmitRequest): TaskSubmitResponse {
  const run_id = `mock-${Date.now().toString(36)}`;
  runs.set(run_id, { req, startedAt: Date.now() });
  return { run_id };
}

export function mockGetTask(runId: string): TaskStatusResponse {
  const run = runs.get(runId);
  if (!run) throw new Error(`Buyer API responded 404 (unknown run ${runId})`);
  const { budget_units } = run.req;
  const elapsed = Date.now() - run.startedAt;
  const finished = Math.floor(elapsed / STEP_MS);

  const steps: TaskStep[] = [];
  let spent = 0;
  let stopped = false;
  for (let i = 0; i < PLAN.length && i <= finished; i++) {
    const p = PLAN[i];
    if (spent + p.units > budget_units) {
      stopped = true;
      break;
    }
    const done = i < finished;
    steps.push({ service_name: p.service_name, status: done ? "paid" : "in_progress", units: p.units, tx_hash: null });
    if (done) spent += p.units;
  }
  const reserved = steps.filter((s) => s.status === "in_progress").reduce((a, s) => a + s.units, 0);
  const allDone = !stopped && finished >= PLAN.length;

  const base = { run_id: runId, budget_units, reserved_units: allDone || stopped ? 0 : reserved, spent_units: spent, steps };
  if (stopped) {
    return { ...base, status: "stopped_budget", explanation: null, stop_reason: `Next purchase (${PLAN[steps.length].units} units) would exceed remaining budget (${budget_units - spent} units).` };
  }
  if (allDone) {
    return { ...base, status: "done", stop_reason: null, explanation: `[mock] Bought ${steps.map((s) => `${s.service_name} for ${s.units} units`).join("; ")}. Total ${spent} units.` };
  }
  return { ...base, status: "running", explanation: null, stop_reason: null };
}
