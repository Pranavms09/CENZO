import React from 'react';
import { ExternalLink } from 'lucide-react';
import { formatUsdc, shortHash, EXPLORER_TX_BASE } from '../utils/format';
import type { RunView, RunStep } from '../hooks/useBuyerRun';

/** One planned paid call, from the buyer's POST /tasks/plan (label, category, predicted pick and its price). */
export interface PlannedLane { key: string; label: string; category: string; pick: string | null; units: string }

type NodeState = 'idle' | 'active' | 'done' | 'failed';

const HEAD_NODES = ['1 Task input', '2 Plan steps', '3 Discover (registry)', '4 Rank & select (buyer)'];
const LANE_NODES = ['5 Reserve budget', '6 Call seller (402)', '7 Sign (EIP-3009)', '8 Facilitator settle', '9 Seller delivers', '10 Ledger & wallet'];

const FILL: Record<NodeState, string> = {
  idle: 'var(--bg-tertiary)', active: 'var(--status-amber-border)', done: 'var(--accent)', failed: 'var(--status-failed-border)',
};

interface Lane { key: string; title: string; units: string; states: NodeState[]; tx: string | null; note: string | null }

/** Node 5..10 states from one real step. The API has no sub-phases, so in-flight shows 5-8 as one "paying" group. */
function laneStates(s: RunStep): { states: NodeState[]; note: string | null } {
  const r = s.reason ?? '';
  switch (s.status) {
    case 'paid': return { states: ['done', 'done', 'done', 'done', 'done', 'done'], note: null };
    case 'paid_output_rejected': return { states: ['done', 'done', 'done', 'done', 'failed', 'done'], note: r || 'output rejected (paid)' };
    case 'failed_not_charged': return { states: ['done', 'done', 'done', 'failed', 'idle', 'idle'], note: `${r} · no money moved` };
    case 'settlement_unknown': return { states: ['active', 'active', 'active', 'active', 'idle', 'idle'], note: 'paying: settlement being confirmed' };
    case 'refused':
      if (r.startsWith('budget')) return { states: ['failed', 'idle', 'idle', 'idle', 'idle', 'idle'], note: r };
      if (r.startsWith('not signed')) return { states: ['done', 'done', 'failed', 'idle', 'idle', 'idle'], note: r };
      return { states: ['idle', 'failed', 'idle', 'idle', 'idle', 'idle'], note: r }; // price check / bad 402
    default: return { states: ['idle', 'idle', 'idle', 'idle', 'idle', 'idle'], note: r || s.status };
  }
}

/** Lanes: every real attempt gets its own lane; planned calls not yet attempted stay idle placeholders. */
function buildLanes(plan: PlannedLane[] | null, run: RunView | null, categoryOf: (name: string) => string | undefined): Lane[] {
  const reserved = run ? BigInt(run.reserved_units) : 0n;
  // Generic runs say which attempts belong to which step, so map them exactly.
  if (run?.generic && plan) {
    return run.generic.flatMap((g, i): Lane[] => {
      const p = plan[i];
      const tried = g.attempts.map(k => run.steps[k]).filter(Boolean);
      if (tried.length) return tried.map((s, k) => {
        const { states, note } = laneStates(s);
        return { key: `g${i}-${k}`, title: `${i + 1}. ${p?.label ?? g.capability} · ${s.service_name}`, units: s.units, states, tx: s.tx_hash, note };
      });
      const paying = g.status === 'running' && reserved > 0n;
      return [{
        key: `g${i}`, title: `${i + 1}. ${p?.label ?? g.capability} · ${g.predicted ?? 'no candidate'}`, units: p?.units ?? '0',
        states: paying ? ['active', 'active', 'active', 'active', 'idle', 'idle'] : ['idle', 'idle', 'idle', 'idle', 'idle', 'idle'],
        tx: null,
        note: paying ? `started: paying or waiting for a free slot (${formatUsdc(reserved)} USDC reserved across the run)` : g.status === 'failed' ? 'no candidate accepted this input' : run.status === 'running' ? 'queued' : 'not attempted',
      }];
    });
  }
  const attempts = (run?.steps ?? []).filter(s => s.status !== 'estimate');
  const lanes: Lane[] = attempts.map((s, i) => {
    const { states, note } = laneStates(s);
    return { key: `a${i}`, title: `${s.service_name}${categoryOf(s.service_name) ? ` · ${categoryOf(s.service_name)}` : ''}`, units: s.units, states, tx: s.tx_hash, note };
  });
  if (!plan) return lanes;

  // A planned call is covered once an attempt in its category ended in anything but "failed, not charged" (which retries).
  const covered: Record<string, number> = {};
  for (const s of attempts) {
    const c = categoryOf(s.service_name);
    if (c && s.status !== 'failed_not_charged') covered[c] = (covered[c] ?? 0) + 1;
  }
  let inFlightShown = attempts.some(s => s.status === 'settlement_unknown');
  for (const p of plan) {
    if ((covered[p.category] ?? 0) > 0) { covered[p.category]--; continue; }
    const paying = run?.status === 'running' && reserved > 0n && !inFlightShown;
    if (paying) inFlightShown = true;
    lanes.push({
      key: `p-${p.key}`,
      title: `${p.label} · ${p.pick ?? 'no candidate'}`,
      units: p.units,
      states: paying ? ['active', 'active', 'active', 'active', 'idle', 'idle'] : ['idle', 'idle', 'idle', 'idle', 'idle', 'idle'],
      tx: null,
      note: paying ? `paying: ${formatUsdc(reserved)} USDC reserved in flight`
        : run && run.status !== 'running' ? 'not attempted' : run ? 'queued' : 'planned',
    });
  }
  return lanes;
}

const Row: React.FC<{ labels: string[]; states: NodeState[]; showLabels: boolean; labelsOnly?: boolean }> = ({ labels, states, showLabels, labelsOnly }) => {
  const gap = 160, r = 9, w = gap * (labels.length - 1) + 2 * 80, h = labelsOnly ? 24 : showLabels ? 58 : 26;
  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMinYMid meet" role="img"
      aria-label={labels.map((l, i) => `${l}: ${states[i]}`).join(', ')} style={{ maxWidth: `${w}px`, display: 'block' }}>
      {!labelsOnly && labels.slice(1).map((_, i) => (
        <line key={i} x1={80 + i * gap + r} y1={13} x2={80 + (i + 1) * gap - r} y2={13}
          stroke={states[i] === 'done' && states[i + 1] !== 'idle' ? 'var(--accent)' : 'var(--border-glow)'} strokeWidth={2} />
      ))}
      {labels.map((label, i) => (
        <g key={label}>
          {!labelsOnly && <circle cx={80 + i * gap} cy={13} r={r} fill={FILL[states[i]]} stroke="var(--border-glow)" strokeWidth={1}
            className={states[i] === 'active' ? 'pipe-pulse' : undefined} data-state={states[i]} />}
          {showLabels && (
            <text x={80 + i * gap} y={labelsOnly ? 16 : 44} textAnchor="middle" fontSize="10.5" fill="var(--text-secondary)" fontFamily="var(--font-mono)">{label}</text>
          )}
        </g>
      ))}
    </svg>
  );
};

export const PipelineDiagram: React.FC<{
  head: NodeState[];
  plan: PlannedLane[] | null;
  run: RunView | null;
  categoryOf: (name: string) => string | undefined;
}> = ({ head, plan, run, categoryOf }) => {
  const lanes = buildLanes(plan, run, categoryOf);
  return (
    <div className="pipeline" aria-label="Payment pipeline">
      <div className="stat-label">Shared stages</div>
      <Row labels={HEAD_NODES} states={head} showLabels />
      <div className="stat-label" style={{ marginTop: '12px' }}>One lane per paid call</div>
      <Row labels={LANE_NODES} states={['idle', 'idle', 'idle', 'idle', 'idle', 'idle']} showLabels labelsOnly />
      {lanes.length === 0 && <div className="stat-sub">Find agents to plan the lanes.</div>}
      <div className={lanes.length > 6 ? 'pipe-lanes pipe-lanes-scroll' : 'pipe-lanes'} data-lanes={lanes.length}>
      {lanes.map(l => (
        <div key={l.key} className="pipe-lane" data-lane={l.key}>
          <div className="pipe-lane-head">
            <span className="mono-text">{l.title}</span>
            <span className="mono-text" style={{ color: 'var(--text-muted)' }}>${formatUsdc(/^\d+$/.test(l.units) ? l.units : '0')}</span>
            {l.tx && (
              <a className="tx-link" href={`${EXPLORER_TX_BASE}${l.tx}`} target="_blank" rel="noopener noreferrer">
                {shortHash(l.tx)} <ExternalLink size={11} />
              </a>
            )}
          </div>
          <Row labels={LANE_NODES} states={l.states} showLabels={false} />
          {l.note && <div className="stat-sub pipe-note">{l.note}</div>}
        </div>
      ))}
      </div>
    </div>
  );
};
