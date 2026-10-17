import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Play, TriangleAlert } from 'lucide-react';
import { formatUsdc } from '../utils/format';
import { useBuyerRun, toUnits, resultSummary } from '../hooks/useBuyerRun';
import { useWalletBalance } from '../hooks/useWalletBalance';
import { buildPlan, coveredSteps, type Listing, type Spec, type Category } from '../workflowPlan';
import { PipelineDiagram } from './PipelineDiagram';

const REGISTRY_URL: string | undefined = import.meta.env.VITE_API_BASE_URL;
const MAX_BUDGET_UNITS = 50_000n; // UI cap: 0.05 USDC

const DEMO = { pages: 1, sort: 'price_asc' as const, limit: 1, from: 'GBP', to: 'INR', per: 'all' as const, budget: '0.025', concurrency: 3 };

const RUN_CHIP: Record<string, string> = { running: 'refused', done: 'paid', stopped_budget: 'paid_output_rejected', failed: 'failed_not_charged' };

export const WorkflowView: React.FC<{ walletAddress: string | null; onOpenLedger: () => void }> = ({ walletAddress, onOpenLedger }) => {
  // Stage A: structured inputs
  const [pages, setPages] = useState(DEMO.pages);
  const [sort, setSort] = useState<Spec['sort']>(DEMO.sort);
  const [limit, setLimit] = useState(DEMO.limit);
  const [from, setFrom] = useState(DEMO.from);
  const [to, setTo] = useState(DEMO.to);
  const [per, setPer] = useState<Spec['summarize']['per']>(DEMO.per);
  const [budget, setBudget] = useState(DEMO.budget);
  const [concurrency, setConcurrency] = useState(DEMO.concurrency);
  const [freeText, setFreeText] = useState(false);
  const [taskText, setTaskText] = useState('Find the cheapest book on page 1, show its price in INR, and give me a Hindi summary.');
  const [showSpec, setShowSpec] = useState(false);

  const useDemo = () => {
    setPages(DEMO.pages); setSort(DEMO.sort); setLimit(DEMO.limit); setFrom(DEMO.from); setTo(DEMO.to);
    setPer(DEMO.per); setBudget(DEMO.budget); setConcurrency(DEMO.concurrency); setFreeText(false);
  };

  const inputError =
    !Number.isInteger(pages) || pages < 1 || pages > 10 ? 'Pages must be 1 to 10'
    : !Number.isInteger(limit) || limit < 1 || limit > 20 ? 'Books must be 1 to 20'
    : !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) ? 'Currencies must be 3 capital letters, e.g. GBP'
    : null;
  const budgetUnits = toUnits(budget);
  const budgetError = budgetUnits === null ? 'Enter a USDC amount with at most 6 decimals, e.g. 0.025'
    : budgetUnits <= 0n || budgetUnits > MAX_BUDGET_UNITS ? 'Budget must be between 0.000001 and 0.05 USDC' : null;
  const spec: Spec = useMemo(() => ({
    pages: Array.from({ length: Math.max(1, Math.min(10, pages || 1)) }, (_, i) => i + 1),
    sort, limit, currency: { base: from, quote: to }, summarize: { language: 'hi', per },
  }), [pages, sort, limit, from, to, per]);

  // Stage B: discover candidates from the registry (no sample fallback)
  const [services, setServices] = useState<Listing[] | null>(null);
  const [finding, setFinding] = useState(false);
  const [registryError, setRegistryError] = useState<string | null>(REGISTRY_URL ? null : 'VITE_API_BASE_URL is not set, so the registry cannot be reached.');
  const findAgents = async () => {
    if (!REGISTRY_URL) return;
    setFinding(true);
    try {
      const res = await fetch(`${REGISTRY_URL}/services`);
      if (!res.ok) throw new Error(`GET /services: HTTP ${res.status}`);
      const j = await res.json();
      const list = Array.isArray(j) ? j : j?.services;
      if (!Array.isArray(list)) throw new Error('GET /services returned no list');
      setServices(list);
      setRegistryError(null);
    } catch (e) {
      setServices(null);
      setRegistryError(`Registry unreachable at ${REGISTRY_URL}: ${(e as Error).message}`);
    } finally {
      setFinding(false);
    }
  };
  const plan = useMemo(() => (services && !inputError ? buildPlan(spec, services) : null), [services, spec, inputError]);
  const covered = plan && budgetUnits !== null ? coveredSteps(plan, budgetUnits) : null;
  const categoryOf = useMemo(() => {
    const m = new Map((services ?? []).map(s => [s.name, s.category] as [string, Category]));
    return (name: string) => m.get(name);
  }, [services]);

  // Stage C: real run + wallet before/after
  const { run, error, starting, stalled, active, start } = useBuyerRun();
  const wallet = useWalletBalance(walletAddress);
  const [before, setBefore] = useState<bigint | null>(null);
  const finishedAt = useRef<number | null>(null);
  const terminal = !!run && run.status !== 'running';
  useEffect(() => {
    if (!terminal) return;
    if (finishedAt.current === null) finishedAt.current = Date.now();
    // The RPC can lag the last transfer by a block or two: re-read a few times after the run ends.
    const ids = [3000, 6000, 10000, 15000].map(ms => window.setTimeout(wallet.refresh, ms));
    return () => ids.forEach(id => window.clearTimeout(id));
  }, [terminal, wallet.refresh]);
  const after = run && run.status !== 'running' && finishedAt.current !== null && wallet.updatedAt && wallet.updatedAt.getTime() > finishedAt.current
    ? wallet.balance : null;

  const approve = async () => {
    if (active || budgetError || budgetUnits === null) return;
    if (!freeText && (inputError || !plan)) return;
    finishedAt.current = null;
    setBefore(wallet.balance);
    const body = freeText
      ? { task: taskText, budget_units: budgetUnits.toString(), max_concurrency: concurrency }
      : { spec, budget_units: budgetUnits.toString(), max_concurrency: concurrency };
    await start(body);
  };

  const head: ('idle' | 'active' | 'done' | 'failed')[] = [
    inputError ? 'failed' : 'done',
    plan ? 'done' : 'idle',
    finding ? 'active' : registryError && REGISTRY_URL ? 'failed' : services ? 'done' : 'idle',
    !plan ? 'idle' : plan.steps.some(s => !s.pick) ? 'failed' : 'done',
  ];

  const b = run ? BigInt(run.budget_units) : 0n;
  const spent = run ? BigInt(run.spent_units) : 0n;
  const reserved = run ? BigInt(run.reserved_units) : 0n;
  const pct = (x: bigint) => (b > 0n ? Number((x * 10_000n) / b) / 100 : 0);
  const actualPicks = (run?.steps ?? []).filter(s => s.status !== 'estimate').map(s => s.service_name);
  const summary = resultSummary(run?.result);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Stage A */}
      <section className="live-runner-box" style={{ marginBottom: 0 }} aria-label="Stage A inputs">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
          <h2 className="service-card-title" style={{ margin: 0 }}>A · Task inputs</h2>
          <button type="button" id="wf-demo" className="schema-accordion-btn" onClick={useDemo} disabled={active}>Use demo values</button>
        </div>
        {!freeText && (
          <div className="wf-grid">
            <label><span className="stat-label">Pages to scrape (1-10)</span>
              <input id="wf-pages" type="number" min={1} max={10} className="search-input" style={{ width: '100%' }} value={pages} onChange={e => setPages(Number(e.target.value))} disabled={active} /></label>
            <label><span className="stat-label">Sort</span>
              <select className="filter-select" style={{ width: '100%' }} value={sort} onChange={e => setSort(e.target.value as Spec['sort'])} disabled={active}>
                <option value="price_asc">Cheapest</option><option value="price_desc">Most expensive</option></select></label>
            <label><span className="stat-label">How many books (1-20)</span>
              <input id="wf-limit" type="number" min={1} max={20} className="search-input" style={{ width: '100%' }} value={limit} onChange={e => setLimit(Number(e.target.value))} disabled={active} /></label>
            <label><span className="stat-label">Currency from</span>
              <input className="search-input" style={{ width: '100%' }} maxLength={3} value={from} onChange={e => setFrom(e.target.value.toUpperCase())} disabled={active} /></label>
            <label><span className="stat-label">Currency to</span>
              <input className="search-input" style={{ width: '100%' }} maxLength={3} value={to} onChange={e => setTo(e.target.value.toUpperCase())} disabled={active} /></label>
            <label><span className="stat-label">Summary language</span>
              <select className="filter-select" style={{ width: '100%' }} value="hi" disabled><option value="hi">Hindi (only supported)</option></select></label>
            <label><span className="stat-label">Summary per</span>
              <select className="filter-select" style={{ width: '100%' }} value={per} onChange={e => setPer(e.target.value as Spec['summarize']['per'])} disabled={active}>
                <option value="all">All books together</option><option value="book">Each book</option></select></label>
          </div>
        )}
        {freeText && (
          <label style={{ display: 'block' }}><span className="stat-label">Free text (may fail if the parser quota is exhausted)</span>
            <textarea className="search-input" style={{ width: '100%', minHeight: '70px' }} value={taskText} onChange={e => setTaskText(e.target.value)} disabled={active} maxLength={2000} /></label>
        )}
        <div className="wf-grid" style={{ marginTop: '14px' }}>
          <label><span className="stat-label">Budget (USDC, max 0.05)</span>
            <input id="wf-budget" className="search-input" style={{ width: '100%' }} value={budget} onChange={e => setBudget(e.target.value)} disabled={active} inputMode="decimal" />
            <span className="stat-sub">{budgetError ?? `${budgetUnits} base units`}</span></label>
          <label><span className="stat-label">max_concurrency</span>
            <select className="filter-select" style={{ width: '100%' }} value={concurrency} onChange={e => setConcurrency(Number(e.target.value))} disabled={active}>
              {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
        </div>
        {inputError && !freeText && <div className="stat-sub" style={{ color: 'var(--status-failed-text)' }}>{inputError}</div>}
        <div style={{ display: 'flex', gap: '10px', marginTop: '12px', flexWrap: 'wrap' }}>
          {!freeText && <button type="button" className="schema-accordion-btn" onClick={() => setShowSpec(v => !v)}>{showSpec ? 'Hide spec' : 'Show spec'}</button>}
          <button type="button" className="schema-accordion-btn" onClick={() => setFreeText(v => !v)} disabled={active}>{freeText ? 'Use structured fields' : 'Free text (may fail)'}</button>
        </div>
        {showSpec && !freeText && <pre className="schema-viewer-pre">{JSON.stringify(spec, null, 2)}</pre>}
      </section>

      {/* Stage B */}
      <section className="live-runner-box" style={{ marginBottom: 0 }} aria-label="Stage B agents and estimate">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
          <h2 className="service-card-title" style={{ margin: 0 }}>B · Find agents and estimate</h2>
          <button type="button" id="wf-find" className="btn-primary" onClick={findAgents} disabled={!REGISTRY_URL || finding || freeText || !!inputError}>
            <Search size={14} /> {finding ? 'Finding…' : services ? 'Refresh agents' : 'Find agents'}
          </button>
        </div>
        {freeText && <div className="stat-sub">Free text is parsed by the buyer at run time, so no plan can be shown in advance.</div>}
        {registryError && <div role="alert" id="wf-registry-error" className="status-badge failed_not_charged" style={{ whiteSpace: 'normal' }}>{registryError}</div>}
        {plan && !freeText && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {plan.steps.map((s, i) => (
                <div key={s.key} className="wf-card" data-step={s.key}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                    <strong>{i + 1}. {s.label}</strong>
                    <span className="stat-sub">category: {s.category}</span>
                  </div>
                  {s.ranked.length === 0 ? <div className="stat-sub" style={{ color: 'var(--status-failed-text)' }}>No usable candidate in the registry.</div> : (
                    <table className="data-table" style={{ marginTop: '8px' }}>
                      <thead><tr><th>Agent</th><th>Price (USDC)</th><th>History</th><th>Reliability</th><th>Expected cost / valid output</th><th></th></tr></thead>
                      <tbody>
                        {s.ranked.map((r, k) => (
                          <tr key={r.listing.id} className={k === 0 ? 'wf-pick' : undefined}>
                            <td className="mono-text">{r.listing.name}</td>
                            <td className="mono-text">${formatUsdc(r.listing.price_units)}</td>
                            <td className="mono-text">{r.history}</td>
                            <td className="mono-text">{r.reliability}</td>
                            <td className="mono-text">{r.costPerValid.toString()} units</td>
                            <td>{k === 0 && <span className="status-badge paid">predicted pick</span>}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ))}
            </div>
            {plan.dropped.length > 0 && <div className="stat-sub">Dropped by the buyer's listing checks: {plan.dropped.map(d => `${d.name} (${d.why})`).join(', ')}</div>}
            <div className="stat-sub">Ranking mirrors the buyer: price ÷ reliability, reliability = (success × calls + 1) / (calls + 2), from the registry's reputation. The buyer agent makes the final choice at run time.</div>
            <div className="stats-grid" style={{ marginTop: '14px', marginBottom: 0 }} id="wf-estimate">
              <div className="stat-card"><div className="stat-label"><span>Estimated total</span></div><div className="stat-value">${formatUsdc(plan.estimate)}</div><div className="stat-sub">{plan.estimate.toString()} units at listed prices</div></div>
              <div className="stat-card"><div className="stat-label"><span>Budget</span></div><div className="stat-value">${budgetUnits !== null ? formatUsdc(budgetUnits) : '—'}</div><div className="stat-sub">{budgetUnits?.toString() ?? '—'} units</div></div>
              <div className="stat-card"><div className="stat-label"><span>Headroom</span></div>
                <div className="stat-value">{budgetUnits === null ? '—' : budgetUnits >= plan.estimate ? `$${formatUsdc(budgetUnits - plan.estimate)}` : `-$${formatUsdc(plan.estimate - budgetUnits)}`}</div>
                <div className="stat-sub">budget − estimate</div></div>
            </div>
            {covered !== null && covered < plan.steps.length && (
              <div role="note" id="wf-budget-warning" className="status-badge paid_output_rejected" style={{ whiteSpace: 'normal', marginTop: '12px' }}>
                <TriangleAlert size={14} /> Budget covers steps 1..{covered} of {plan.steps.length}; step {covered + 1} ({plan.steps[covered].label}) will be refused before signing.
                {spec.pages.length > 1 && covered < spec.pages.length ? ' Scrapes run in parallel, so which page is refused may vary.' : ''}
              </div>
            )}
          </>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '16px', flexWrap: 'wrap' }}>
          <button type="button" id="wf-approve" className="btn-primary" onClick={approve}
            disabled={active || !!budgetError || (!freeText && (!plan || !!inputError))}>
            <Play size={14} /> {starting ? 'Starting…' : run?.status === 'running' ? 'Running…' : 'Approve and run with this plan'}
          </button>
          <span className="stat-sub">Real payment on Base Sepolia testnet USDC.</span>
        </div>
        {error && <div role="alert" id="wf-run-error" className="status-badge failed_not_charged" style={{ whiteSpace: 'normal', marginTop: '12px' }}>{error}</div>}
      </section>

      {/* Stage C */}
      <section className="live-runner-box" style={{ marginBottom: 0 }} aria-label="Stage C live pipeline">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <h2 className="service-card-title" style={{ margin: 0 }}>C · Live payment pipeline</h2>
          {run && <span id="wf-run-status" className={`status-badge ${RUN_CHIP[run.status]}`}>{run.status}</span>}
        </div>
        <PipelineDiagram head={head} plan={freeText ? null : plan} run={run} categoryOf={categoryOf} />
        {stalled && (
          <div className="status-badge paid_output_rejected" style={{ whiteSpace: 'normal', marginTop: '12px' }}>
            Waiting for the facilitator to settle (up to ~70 s). Money moves only on success.
          </div>
        )}
        {run && (
          <div style={{ marginTop: '16px' }}>
            <div style={{ display: 'flex', height: '10px', borderRadius: 'var(--radius-full)', overflow: 'hidden', background: 'var(--bg-tertiary)' }}>
              <div style={{ width: `${pct(spent)}%`, background: 'var(--accent)' }} />
              <div style={{ width: `${pct(reserved)}%`, background: 'var(--status-amber-border)' }} />
            </div>
            <div id="wf-budget-label" className="stat-sub">
              spent ${formatUsdc(spent)} · reserved ${formatUsdc(reserved)} · remaining ${formatUsdc(b - spent - reserved)} of ${formatUsdc(b)} USDC
            </div>
            <div id="wf-wallet" className="stat-sub" style={{ marginTop: '6px' }}>
              Wallet before {before !== null ? `${formatUsdc(before)} USDC` : 'unknown'} · after {after !== null ? `${formatUsdc(after)} USDC` : run.status === 'running' ? '(after the run)' : 'refreshing…'}
              {before !== null && after !== null && ` · delta ${after < before ? '-' : '+'}${formatUsdc(after < before ? before - after : after - before)}`}
              {before !== null && after !== null && (before - after === spent ? ' · matches spent' : ' · confirming on-chain…')}
            </div>
            {plan && !freeText && run.status !== 'running' && (
              <div id="wf-compare" className="stat-sub" style={{ marginTop: '6px' }}>
                Predicted {plan.steps.map(s => s.pick?.name ?? '—').join(', ')} · actual {actualPicks.join(', ') || 'none'} · estimate ${formatUsdc(plan.estimate)} vs spent ${formatUsdc(spent)}
              </div>
            )}
            {run.stop_reason && <p className="explanation-box">{run.stop_reason}</p>}
            {run.status !== 'running' && (
              <div style={{ marginTop: '12px' }}>
                <span className="stat-label">Result</span>
                <div id="wf-result" className="explanation-box" style={{ whiteSpace: 'pre-wrap' }}>{summary ?? 'No summary returned.'}</div>
              </div>
            )}
            <button type="button" className="schema-accordion-btn" style={{ marginTop: '12px' }} onClick={onOpenLedger}>Open the Ledger tab</button>
          </div>
        )}
      </section>
    </div>
  );
};
