// Step 11: side-by-side candidate comparison from POST /tasks/plan. Every cell is a field of the plan response
// (registry listing, ledger history, unpaid 402 probe). The "why" sentence is a template over those fields.
import React from 'react';
import { formatUsdc } from '../utils/format';

export interface Checks { network_ok: boolean; asset_ok: boolean; pay_to_matches_listing: boolean; price_matches_listing: boolean }
export interface Compared {
  name: string; service_id: string; price_units: string; why: string; description: string;
  probe: { reachable: boolean; probe_latency_ms: number | null; challenge: { network: string; asset: string; pay_to: string; amount: string; scheme: string } | null; checks: Checks; error: string | null };
  reliability: { n: number; paid: number; failed_not_charged: number; refused: number; paid_output_rejected: number; success_rate: number | null; median_latency_ms: number | null };
  verdict: 'pick' | 'eligible' | 'excluded'; reason: string | null;
}
export interface ComparedPlanStep {
  capability: string;
  excluded: { name: string; reason: string }[];
  pick: string | null; pick_price_units: string;
  comparison: Compared[];
}

const MIN_N = 3;
const known = (c: Compared) => c.reliability.n >= MIN_N && c.reliability.success_rate !== null;
const pctOf = (x: bigint, base: bigint) => (base > 0n ? Number((x * 10_000n) / base) / 100 : 0);
const CHECK_LABELS: [keyof Checks, string][] = [['network_ok', 'network'], ['asset_ok', 'asset'], ['pay_to_matches_listing', 'payTo'], ['price_matches_listing', 'price']];

/** Best value per column among eligible agents (pick included). Ties give the badge to each tied agent. */
function badges(step: ComparedPlanStep): Map<string, string[]> {
  const ok = step.comparison.filter(c => c.verdict !== 'excluded');
  const out = new Map<string, string[]>(ok.map(c => [c.name, []]));
  if (!ok.length) return out;
  const minPrice = ok.reduce((m, c) => (BigInt(c.price_units) < m ? BigInt(c.price_units) : m), BigInt(ok[0].price_units));
  ok.filter(c => BigInt(c.price_units) === minPrice).forEach(c => out.get(c.name)!.push('Cheapest'));
  const lat = ok.filter(c => c.reliability.median_latency_ms !== null);
  if (lat.length) { const m = Math.min(...lat.map(c => c.reliability.median_latency_ms!)); lat.filter(c => c.reliability.median_latency_ms === m).forEach(c => out.get(c.name)!.push('Fastest')); }
  const rel = ok.filter(known);
  if (rel.length) { const m = Math.max(...rel.map(c => c.reliability.success_rate!)); rel.filter(c => c.reliability.success_rate === m).forEach(c => out.get(c.name)!.push('Most reliable')); }
  return out;
}

/** "Why this pick" from real fields only. */
export function whyPick(step: ComparedPlanStep): string {
  const ok = step.comparison.filter(c => c.verdict !== 'excluded');
  const pick = step.comparison.find(c => c.verdict === 'pick');
  if (!pick) return `No pick: ${step.comparison.length + step.excluded.length ? 'every agent was excluded' : 'no agent is registered for this capability'}.`;
  const p = BigInt(pick.price_units);
  const cheaper = ok.filter(c => BigInt(c.price_units) < p);
  const others = ok.filter(c => c !== pick);
  const priceClause = others.length === 0
    ? 'the only eligible agent'
    : cheaper.length === 0
      ? (() => { const next = others.reduce((m, c) => (BigInt(c.price_units) < BigInt(m.price_units) ? c : m)); const d = BigInt(next.price_units) - p;
          return `cheapest of ${ok.length} eligible${d > 0n ? `, saves ${formatUsdc(d)} USDC vs ${next.name}` : `, same price as ${next.name}`}`; })()
      : `ranked first on expected cost per valid output although ${cheaper.map(c => c.name).join(', ')} ${cheaper.length > 1 ? 'are' : 'is'} cheaper`;
  const passed = CHECK_LABELS.filter(([k]) => pick.probe.checks[k]).length;
  const r = pick.reliability;
  const hist = known(pick) ? `success ${Math.round(r.success_rate! * 100)}% over ${r.n} calls` : `no history (n=${r.n})`;
  return `Picked ${pick.name}: ${priceClause}; passes ${passed} of 4 checks; ${hist}.`;
}

export const PlanCompare: React.FC<{ step: ComparedPlanStep; priceOf: (name: string) => string | undefined }> = ({ step, priceOf }) => {
  const b = badges(step);
  const ok = step.comparison.filter(c => c.verdict !== 'excluded');
  const cheapest = ok.length ? ok.reduce((m, c) => (BigInt(c.price_units) < m ? BigInt(c.price_units) : m), BigInt(ok[0].price_units)) : null;
  const rows = step.comparison.length + step.excluded.length;
  if (!rows) return <div className="stat-sub" style={{ color: 'var(--status-failed-text)' }}>No registered agent for this capability.</div>;
  return (
    <>
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table wf-compare-table" style={{ marginTop: '8px' }}>
          <thead><tr><th>Agent</th><th>Price (USDC)</th><th>vs cheapest</th><th>Reliability</th><th>Median latency</th><th>Compatibility</th><th>Verdict</th></tr></thead>
          <tbody>
            {step.comparison.map(c => {
              const excluded = c.verdict === 'excluded';
              const r = c.reliability;
              const diff = cheapest !== null && !excluded ? BigInt(c.price_units) - cheapest : null;
              return (
                <tr key={c.name} className={c.verdict === 'pick' ? 'wf-pick' : excluded ? 'wf-excluded' : undefined} data-agent={c.name} data-verdict={c.verdict}>
                  <td className="mono-text">{c.name}{(b.get(c.name) ?? []).length > 0 && <div>{b.get(c.name)!.map(t => <span key={t} className="wf-badge">{t}</span>)}</div>}{c.description && <div className="stat-sub" style={{ whiteSpace: 'normal', maxWidth: '280px' }}>{c.description}</div>}</td>
                  <td className="mono-text">{formatUsdc(c.price_units)}</td>
                  <td className="mono-text">{diff === null ? '—' : diff === 0n ? 'cheapest' : `+${pctOf(diff, cheapest!)}%`}</td>
                  <td className="mono-text">{known(c) ? `${Math.round(r.success_rate! * 100)}% (n=${r.n})` : `no history, n=${r.n}`}</td>
                  <td className="mono-text">{r.median_latency_ms !== null ? `${r.median_latency_ms} ms` : '—'}<div className="stat-sub">probe {c.probe.probe_latency_ms !== null ? `${c.probe.probe_latency_ms} ms` : 'n/a'}</div></td>
                  <td className="mono-text"><div className="wf-checks">
                    {CHECK_LABELS.map(([k, label]) => (
                      <span key={k} title={label} aria-label={`${label} ${c.probe.checks[k] ? 'ok' : 'fails'}`} style={{ color: c.probe.checks[k] ? 'var(--status-paid-text)' : 'var(--status-failed-text)' }}>
                        {c.probe.checks[k] ? '✓' : '✗'} {label}
                      </span>
                    ))}
                  </div></td>
                  <td>
                    <span className={`status-badge ${c.verdict === 'pick' ? 'paid' : excluded ? 'failed_not_charged' : 'refused'}`}>{c.verdict}</span>
                    {c.reason && <div className="stat-sub" style={{ whiteSpace: 'normal' }}>{c.reason}</div>}
                  </td>
                </tr>
              );
            })}
            {step.excluded.map(e => (
              <tr key={e.name} className="wf-excluded" data-agent={e.name} data-verdict="excluded">
                <td className="mono-text">{e.name}</td>
                <td className="mono-text">{priceOf(e.name) ? formatUsdc(priceOf(e.name)!) : '—'}</td>
                <td colSpan={4} className="stat-sub" style={{ whiteSpace: 'normal' }}>{e.reason} (not probed)</td>
                <td><span className="status-badge failed_not_charged">excluded</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="stat-sub wf-why" style={{ marginTop: '6px', whiteSpace: 'normal' }}><strong>Why this pick:</strong> {whyPick(step)}</div>
    </>
  );
};

/** Totals: picks vs the most expensive eligible agent on every step. Steps with no eligible agent are skipped. */
export function savings(steps: ComparedPlanStep[]): { pick: bigint; worst: bigint; saved: bigint; pct: number } {
  let pick = 0n, worst = 0n;
  for (const s of steps) {
    const ok = s.comparison.filter(c => c.verdict !== 'excluded');
    if (!ok.length) continue;
    pick += BigInt(s.pick_price_units);
    worst += ok.reduce((m, c) => (BigInt(c.price_units) > m ? BigInt(c.price_units) : m), 0n);
  }
  return { pick, worst, saved: worst - pick, pct: pctOf(worst - pick, worst) };
}
