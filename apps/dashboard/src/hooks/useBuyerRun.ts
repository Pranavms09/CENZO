import { useEffect, useRef, useState } from 'react';
import { BUYER_URL, RUN_FINISHED_EVENT } from '../config';

// Buyer API run view (apps/buyer/src/server.ts `view`): units are integer base-unit strings.
export interface RunStep { service_name: string; status: string; units: string; tx_hash: string | null; reason: string | null }
export interface RunView {
  run_id: string;
  status: 'running' | 'done' | 'stopped_budget' | 'failed';
  budget_units: string;
  reserved_units: string;
  spent_units: string;
  steps: RunStep[];
  explanation: string | null;
  stop_reason: string | null;
  result: any;
  // Present only for POST /tasks/generic runs.
  generic?: { capability: string; input: unknown; predicted: string | null; candidates: { name: string; price_units: string; history: string }[];
    chosen: string | null; status: 'pending' | 'running' | 'done' | 'stopped_budget' | 'failed'; output: unknown; attempts: number[] }[];
}
export type TaskBody = { budget_units: string; max_concurrency: number; spec?: unknown; task?: string; steps?: unknown[] };

/** "0.025" -> 25000n with string math; null if not a USDC amount with at most 6 decimals. */
export function toUnits(usdc: string): bigint | null {
  const m = usdc.trim().match(/^(\d+)(?:\.(\d{0,6}))?$/);
  return m ? BigInt(m[1]) * 1_000_000n + BigInt((m[2] || '').padEnd(6, '0')) : null;
}

/** Summary text from the buyer's result (per "all" or per book). */
export function resultSummary(result: any): string | null {
  return result?.summary_hi
    ?? (Array.isArray(result?.books) ? result.books.map((x: any) => x?.summary_hi).filter(Boolean).join('\n\n') || null : null);
}

/** POST /tasks to the buyer, then poll GET /tasks/:id every second until a terminal status. */
export function useBuyerRun() {
  const [run, setRun] = useState<RunView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [stalled, setStalled] = useState(false);
  const lastChange = useRef(Date.now());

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

  const start = async (body: TaskBody, path: '/tasks' | '/tasks/generic' = '/tasks'): Promise<boolean> => {
    if (starting || run?.status === 'running') return false;
    setStarting(true);
    setError(null);
    setRun(null);
    setStalled(false);
    try {
      const res = await fetch(`${BUYER_URL}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      let j: any = null;
      try { j = await res.json(); } catch { /* non-JSON error body */ }
      if (res.status === 429) throw new Error(`Rate limited (${j?.detail || j?.error || '429'}). Wait a minute and try again.`);
      if (!res.ok) throw new Error(j?.message || j?.detail || j?.error || `HTTP ${res.status}`);
      lastChange.current = Date.now();
      setRun({ run_id: j.run_id, status: 'running', budget_units: body.budget_units, reserved_units: '0', spent_units: '0', steps: [], explanation: null, stop_reason: null, result: null });
      return true;
    } catch (e) {
      const msg = (e as Error).message;
      setError(msg === 'Failed to fetch' ? `Cannot reach the buyer at ${BUYER_URL}. Is it running (npm run dev:all)?` : msg);
      return false;
    } finally {
      setStarting(false);
    }
  };

  return { run, error, starting, stalled, active: starting || run?.status === 'running', start };
}
