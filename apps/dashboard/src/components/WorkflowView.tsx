import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Play, TriangleAlert, Plus, Trash2 } from 'lucide-react';
import { formatUsdc } from '../utils/format';
import { BUYER_URL } from '../config';
import { useBuyerRun, toUnits } from '../hooks/useBuyerRun';
import { useWalletBalance } from '../hooks/useWalletBalance';
import { PipelineDiagram, type PlannedLane } from './PipelineDiagram';
import { LangToggle, BooksResult, STOCK_TEXT, type Lang } from './ResultView';
import { StepFields, Readable, taskTypes, typeFor, exampleInput } from './StepFields';
import { PlanCompare, savings, type ComparedPlanStep } from './PlanCompare';
import { ProductTable, isProductResult } from './Capabilities';
import { BooksFormFields, DOC_PRESET, QUICK_PRESET, batchOf, callsOf, formError, planStepsOf, specOf, type BookForm } from './BooksForm';

const REGISTRY_URL: string | undefined = import.meta.env.VITE_API_BASE_URL;
const MAX_BUDGET_UNITS = 50_000n; // UI cap: 0.05 USDC
const MAX_STEPS = 6;

interface Service { name: string; category: string; description: string; price_units: string; input_schema: any }
interface StepDraft { capability: string; input: string } // input is the JSON text the user edits
interface PlanStep extends ComparedPlanStep {
  candidates: { name: string; price_units: string; history: string; why: string }[];
  predicted: string | null;
  price_units: string;
}
interface PlanResponse { steps: PlanStep[]; ranking_rule: string; estimate_units: string; budget_units: string | null; covered_steps: number | null; budget_covers: boolean | null }

// The books pipeline (POST /tasks): form in BooksForm.tsx; its plan is asked with the pipeline's canonical inputs.

interface Template { id: string; label: string; budget: string; steps: StepDraft[]; books?: BookForm }
const TEMPLATES: Template[] = [
  { id: 'books', label: 'Book research (original)', budget: '0.050', steps: planStepsOf(DOC_PRESET), books: DOC_PRESET },
  { id: 'quick', label: 'Quick check', budget: '0.025', steps: planStepsOf(QUICK_PRESET), books: QUICK_PRESET },
  {
    id: 'convert', label: 'Unit + currency check', budget: '0.006', steps: [
      { capability: 'data', input: '{"value":"12","from_unit":"lb","to_unit":"kg"}' },
      { capability: 'inference', input: '{"content":"CENZO agents buy API calls with USDC. Agents pay only when sellers deliver. Failed calls cost nothing.","top":3}' },
      { capability: 'data', input: '{"base":"GBP","quote":"INR"}' },
    ],
  },
  {
    id: 'stocks', label: 'Stock screen + INR', budget: '0.025', steps: [
      { capability: 'data', input: '{"max_price_usd":50,"limit":5}' },
      { capability: 'data', input: '{"base":"USD","quote":"INR"}' },
    ],
  },
  {
    id: 'products', label: 'Product search', budget: '0.025', steps: [
      { capability: 'product-search', input: '{"query":"phone","page":1,"page_size":5,"sort":"price_asc"}' },
    ],
  },
  {
    id: 'text', label: 'Text insight + conversion', budget: '0.004', steps: [
      { capability: 'inference', input: '{"content":"A marathon is 42.195 km long. Runners train for months, and most finish in four to five hours.","top":5}' },
      { capability: 'data', input: '{"value":"42.195","from_unit":"km","to_unit":"mi"}' },
    ],
  },
];

const parseInput = (t: string): Record<string, unknown> | null => {
  try { const v = JSON.parse(t); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
};

/** Stock screen output (stock-screen seller) as a table; INR uses the USD→INR rate another step returned. */
const StockTable: React.FC<{ screen: any; rate: number | null; lang: Lang }> = ({ screen, rate, lang }) => { const t = STOCK_TEXT[lang]; return (
  <div id="wf-stock-table" style={{ marginTop: '8px' }} lang={lang}>
    <div className="status-badge paid_output_rejected" style={{ whiteSpace: 'normal', marginBottom: '8px' }}>
      {t.disclaimer} · {t.source}: <strong>{screen.source}</strong> · {t.asOf} <strong>{screen.as_of}</strong>
    </div>
    <div className="stat-sub">{t.screen}: {screen.matched} {t.of} {screen.universe_size} {t.passed} {screen.ranking}.</div>
    <table className="data-table">
      <thead><tr><th>{t.ticker}</th><th>{t.closeUsd}</th>{rate !== null && <th>{t.closeInr}</th>}<th>{t.ret}</th><th>{t.vol}</th><th>{t.dd}</th><th>{t.window}</th></tr></thead>
      <tbody>
        {screen.stocks.map((r: any) => (
          <tr key={r.ticker}>
            <td className="mono-text">{r.ticker}</td>
            <td className="mono-text">{r.last_close_usd.toFixed(2)}</td>
            {rate !== null && <td className="mono-text">{(r.last_close_usd * rate).toFixed(2)}</td>}
            <td className="mono-text">{r.return_1y_pct}%</td>
            <td className="mono-text">{r.volatility_pct}%</td>
            <td className="mono-text">{r.max_drawdown_pct}%</td>
            <td className="mono-text">{r.window}</td>
          </tr>
        ))}
      </tbody>
    </table>
    {rate !== null && <div className="stat-sub">{t.inrNote} ({rate}).</div>}
  </div>
); };

const RUN_CHIP: Record<string, string> = { running: 'refused', done: 'paid', stopped_budget: 'paid_output_rejected', failed: 'failed_not_charged' };

export const WorkflowView: React.FC<{ walletAddress: string | null; onOpenLedger: () => void }> = ({ walletAddress, onOpenLedger }) => {
  // Registry services (capabilities and example inputs). No sample fallback.
  const [services, setServices] = useState<Service[] | null>(null);
  const [registryError, setRegistryError] = useState<string | null>(REGISTRY_URL ? null : 'VITE_API_BASE_URL is not set, so the registry cannot be reached.');
  const loadServices = async () => {
    if (!REGISTRY_URL) return;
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
    }
  };
  useEffect(() => { loadServices(); }, []);
  const types = useMemo(() => taskTypes(services ?? []), [services]);

  // Stage A: steps
  const [template, setTemplate] = useState<Template>(TEMPLATES[1]);
  const [steps, setSteps] = useState<StepDraft[]>(TEMPLATES[1].steps);
  const [budget, setBudget] = useState(TEMPLATES[1].budget);
  const [concurrency, setConcurrency] = useState(3);
  const [plan, setPlan] = useState<PlanResponse | null>(null);
  const [lang, setLang] = useState<Lang>('en');
  const [planError, setPlanError] = useState<string | null>(null);
  const [finding, setFinding] = useState(false);
  const [bookForm, setBookForm] = useState<BookForm>(DOC_PRESET);
  const isBooks = !!template.books;
  const bookError = isBooks ? formError(bookForm) : null;

  const useTemplate = (t: Template) => { setTemplate(t); setSteps(t.steps); setBudget(t.budget); if (t.books) { setBookForm(t.books); setConcurrency(3); } setPlan(null); setPlanError(null); };
  const editSteps = (next: StepDraft[]) => { setSteps(next); setPlan(null); };
  const editBooks = (f: BookForm) => { setBookForm(f); setSteps(planStepsOf(f)); setPlan(null); };

  const budgetUnits = toUnits(budget);
  const budgetError = budgetUnits === null ? 'Enter a USDC amount with at most 6 decimals, e.g. 0.006'
    : budgetUnits <= 0n || budgetUnits > MAX_BUDGET_UNITS ? 'Budget must be between 0.000001 and 0.05 USDC' : null;
  const inputErrors = steps.map(s => (parseInput(s.input) ? null : 'Fill in the fields for this step'));
  const stepsValid = steps.length > 0 && inputErrors.every(e => e === null) && steps.every(s => s.capability) && !bookError;
  const apiSteps = () => steps.map(s => ({ capability: s.capability, input: parseInput(s.input)! }));

  // Stage B: the buyer's own plan (real rank(), no payment)
  const findAgents = async () => {
    if (!stepsValid || budgetError || budgetUnits === null) return;
    setFinding(true);
    setPlanError(null);
    try {
      const res = await fetch(`${BUYER_URL}/tasks/plan`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ budget_units: budgetUnits.toString(), steps: apiSteps() }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) throw new Error(j?.detail || j?.error || `HTTP ${res.status}`);
      setPlan(j);
    } catch (e) {
      const msg = (e as Error).message;
      setPlan(null);
      setPlanError(msg === 'Failed to fetch' ? `Cannot reach the buyer at ${BUYER_URL}. Is it running (npm run dev:all)?` : msg);
    } finally {
      setFinding(false);
    }
  };
  // Books: one planned lane per paid call (pages x scrape, 1 FX, summary batches), priced at the plan's picks.
  const bookCalls = isBooks && plan ? callsOf(bookForm,
    Object.fromEntries(plan.steps.map(p => [p.capability, { name: p.pick, units: p.pick_price_units }])),
    batchOf(services?.find(x => x.name === plan.steps.find(p => p.capability === 'inference')?.pick)?.input_schema)) : null;
  const bookEstimate = bookCalls ? bookCalls.reduce((a, c) => a + BigInt(c.units), 0n) : null;
  const lanes: PlannedLane[] | null = bookCalls ?? (plan ? plan.steps.map((p, i) => ({
    key: `s${i}`, label: `${p.capability} step`, category: p.capability, pick: p.pick, units: p.pick_price_units,
  })) : null);
  const categoryOf = useMemo(() => {
    const m = new Map((services ?? []).map(s => [s.name, s.category] as [string, string]));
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
  const after = terminal && finishedAt.current !== null && wallet.updatedAt && wallet.updatedAt.getTime() > finishedAt.current ? wallet.balance : null;

  const approve = async () => {
    if (active || !plan || budgetUnits === null || budgetError) return;
    finishedAt.current = null;
    setBefore(wallet.balance);
    if (isBooks) await start({ spec: specOf(bookForm), budget_units: budgetUnits.toString(), max_concurrency: concurrency }, '/tasks');
    else await start({ steps: apiSteps(), budget_units: budgetUnits.toString(), max_concurrency: concurrency }, '/tasks/generic');
  };

  const head: ('idle' | 'active' | 'done' | 'failed')[] = [
    stepsValid ? 'done' : 'failed',
    plan ? 'done' : 'idle',
    finding ? 'active' : planError || registryError ? 'failed' : plan ? 'done' : 'idle',
    !plan ? 'idle' : plan.steps.some(s => !s.pick) ? 'failed' : 'done',
  ];

  const b = run ? BigInt(run.budget_units) : 0n;
  const spent = run ? BigInt(run.spent_units) : 0n;
  const reserved = run ? BigInt(run.reserved_units) : 0n;
  const pct = (x: bigint) => (b > 0n ? Number((x * 10_000n) / b) / 100 : 0);
  const actual = run?.generic
    ? run.generic.map(g => g.chosen ?? `(${g.status})`)
    : (run?.steps ?? []).filter(s => s.status !== 'estimate').map(s => `${s.service_name}${s.status === 'paid' ? '' : ` (${s.status})`}`);
  const covered = plan?.covered_steps ?? null;
  // Actual pick per plan step: generic runs report it; the books pipeline is matched by the paid service's category.
  const actualPick = (i: number): string | null => {
    if (run?.generic) return run.generic[i]?.chosen ?? null;
    const cap = plan?.steps[i]?.capability;
    return run?.steps.find(st => st.status === 'paid' && categoryOf(st.service_name) === cap)?.service_name ?? null;
  };
  const priceOf = (name: string) => services?.find(x => x.name === name)?.price_units;
  const save = plan ? savings(plan.steps) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Stage A */}
      <section className="live-runner-box" style={{ marginBottom: 0 }} aria-label="Stage A inputs">
        <h2 className="service-card-title" style={{ marginTop: 0 }}>A · Build the task</h2>
        {registryError && <div role="alert" id="wf-registry-error" className="status-badge failed_not_charged" style={{ whiteSpace: 'normal', marginBottom: '12px' }}>{registryError}</div>}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
          {TEMPLATES.map(t => (
            <button key={t.id} type="button" id={`wf-tpl-${t.id}`} className={template.id === t.id ? 'btn-primary' : 'schema-accordion-btn'} onClick={() => useTemplate(t)} disabled={active}>{t.label}</button>
          ))}
        </div>
        {isBooks && <>
          <div className="stat-sub" style={{ marginBottom: '10px' }}>Runs the books pipeline (POST /tasks) on books.toscrape.com. Each summary is written from the scraped title, price, rating and stock line, not a book description.</div>
          <BooksFormFields value={bookForm} onChange={editBooks} disabled={active} />
          {bookError && <div role="alert" className="stat-sub" style={{ color: 'var(--status-failed-text)' }}>{bookError}</div>}
        </>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {!isBooks && steps.map((s, i) => (
            <div key={i} className="wf-card" data-step={i}>
              {(() => {
                const parsed = parseInput(s.input) ?? {};
                const t = typeFor(types, s.capability, parsed) ?? types.find(x => x.category === s.capability);
                return (<>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <strong>{i + 1}.</strong>
                    <select className="filter-select" aria-label={`Step ${i + 1} task type`} value={t?.id ?? ''} disabled={active || isBooks}
                      onChange={e => { const nt = types.find(x => x.id === e.target.value)!; editSteps(steps.map((x, k) => (k === i ? { capability: nt.category, input: JSON.stringify(exampleInput(nt)) } : x))); }}>
                      {!t && <option value="">{s.capability}</option>}
                      {types.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
                    </select>
                    <span className="stat-sub">{s.capability} · sellers: {t?.services.join(', ') ?? 'none'}</span>
                    {!isBooks && steps.length > 1 && (
                      <button type="button" className="copy-btn" aria-label={`Remove step ${i + 1}`} onClick={() => editSteps(steps.filter((_, k) => k !== i))} disabled={active}><Trash2 size={14} /></button>
                    )}
                  </div>
                  {t && <StepFields schema={t.schema} value={parsed} disabled={active || isBooks}
                    onChange={v => editSteps(steps.map((x, k) => (k === i ? { ...x, input: JSON.stringify(v) } : x)))} />}
                </>);
              })()}
              {inputErrors[i] && <div className="stat-sub" style={{ color: 'var(--status-failed-text)' }}>{inputErrors[i]}</div>}
            </div>
          ))}
        </div>
        {!isBooks && steps.length < MAX_STEPS && types.length > 0 && (
          <button type="button" id="wf-add-step" className="schema-accordion-btn" style={{ marginTop: '10px' }} disabled={active}
            onClick={() => editSteps([...steps, { capability: types[0].category, input: JSON.stringify(exampleInput(types[0])) }])}>
            <Plus size={14} /> Add step
          </button>
        )}
        <div className="wf-grid" style={{ marginTop: '14px' }}>
          <label><span className="stat-label">Budget (USDC, max 0.05)</span>
            <input id="wf-budget" className="search-input" style={{ width: '100%' }} value={budget} onChange={e => { setBudget(e.target.value); setPlan(null); }} disabled={active} inputMode="decimal" />
            <span className="stat-sub">{budgetError ?? `${budgetUnits} base units`}</span></label>
          <label><span className="stat-label">max_concurrency</span>
            <select id="wf-concurrency" className="filter-select" style={{ width: '100%' }} value={concurrency} onChange={e => setConcurrency(Number(e.target.value))} disabled={active}>
              {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}</select>
            <span className="stat-sub">Paid calls in flight at once. It does not add agents: there is one agent per step ({steps.length} here).</span></label>
        </div>
      </section>

      {/* Stage B */}
      <section className="live-runner-box" style={{ marginBottom: 0 }} aria-label="Stage B agents and estimate">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
          <h2 className="service-card-title" style={{ margin: 0 }}>B · Find agents and estimate</h2>
          <button type="button" id="wf-find" className="btn-primary" onClick={findAgents} disabled={finding || !stepsValid || !!budgetError || active}>
            <Search size={14} /> {finding ? 'Asking the buyer…' : plan ? 'Refresh plan' : 'Find agents'}
          </button>
        </div>
        {planError && <div role="alert" id="wf-plan-error" className="status-badge failed_not_charged" style={{ whiteSpace: 'normal' }}>{planError}</div>}
        {plan && (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {plan.steps.map((s, i) => (
                <div key={i} className="wf-card" data-plan-step={i}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                    <strong>{i + 1}. {lanes?.[i]?.label}</strong>
                    <span className="stat-sub">capability: {s.capability}</span>
                  </div>
                  <PlanCompare step={s} priceOf={priceOf} />
                </div>
              ))}
            </div>
            <div className="stat-sub" id="wf-rule" style={{ marginTop: '8px', whiteSpace: 'normal' }}><strong>Ranking rule (buyer's rank()):</strong> {plan.ranking_rule}</div>
            {bookCalls && bookEstimate !== null && (() => {
              const budgetU = BigInt(plan.budget_units ?? '0');
              const head = budgetU - bookEstimate;
              const scrape = bookCalls.find(c => c.category === 'scraping');
              const low = scrape ? head < BigInt(scrape.units) : false;
              return (
                <div id="wf-book-estimate" style={{ marginTop: '14px' }}>
                  <table className="data-table">
                    <thead><tr><th>Planned call</th><th>Agent (plan pick)</th><th>Price (USDC)</th></tr></thead>
                    <tbody>{bookCalls.map(c => <tr key={c.key}><td>{c.label}</td><td className="mono-text">{c.pick ?? 'no candidate'}</td><td className="mono-text">{formatUsdc(c.units)}</td></tr>)}</tbody>
                  </table>
                  <div className="stats-grid" style={{ marginTop: '10px', marginBottom: 0 }}>
                    <div className="stat-card"><div className="stat-label"><span>Planned calls</span></div><div className="stat-value">{bookCalls.length}</div><div className="stat-sub">{bookCalls.filter(c => c.category === 'scraping').length} scrape · 1 FX · {bookCalls.filter(c => c.category === 'inference').length} summary</div></div>
                    <div className="stat-card"><div className="stat-label"><span>Estimated total</span></div><div className="stat-value">${formatUsdc(bookEstimate)}</div><div className="stat-sub">{bookEstimate.toString()} units at listed prices</div></div>
                    <div className="stat-card"><div className="stat-label"><span>Headroom</span></div><div className="stat-value">{head >= 0n ? `$${formatUsdc(head)}` : `-$${formatUsdc(-head)}`}</div><div className="stat-sub">budget ${formatUsdc(budgetU)} − estimate</div></div>
                  </div>
                  {low && <div role="note" id="wf-headroom-warning" className="status-badge paid_output_rejected" style={{ whiteSpace: 'normal', marginTop: '10px' }}>
                    <TriangleAlert size={14} /> Headroom is below one scrape call ({formatUsdc(scrape!.units)} USDC){head < 0n ? ': the budget does not cover the plan, so later calls will be refused before signing' : ': a retry or failover may not fit'}.
                  </div>}
                  <div className="stat-sub" style={{ marginTop: '6px' }}>Summary calls assume {bookForm.limit} book(s) pass the filter; fewer matches mean fewer calls.</div>
                </div>
              );
            })()}
            {!isBooks && save && (
              <div className="stats-grid" style={{ marginTop: '14px', marginBottom: 0 }} id="wf-savings">
                <div className="stat-card"><div className="stat-label"><span>Total with picks</span></div><div className="stat-value">${formatUsdc(save.pick)}</div><div className="stat-sub">{save.pick.toString()} units, probe-checked picks</div></div>
                <div className="stat-card"><div className="stat-label"><span>Most expensive eligible</span></div><div className="stat-value">${formatUsdc(save.worst)}</div><div className="stat-sub">same steps, priciest eligible agent each</div></div>
                <div className="stat-card"><div className="stat-label"><span>Savings</span></div><div className="stat-value">${formatUsdc(save.saved)}</div><div className="stat-sub">{save.pct}% vs most expensive eligible</div></div>
              </div>
            )}
            {!isBooks && <div className="stats-grid" style={{ marginTop: '14px', marginBottom: 0 }} id="wf-estimate">
              <div className="stat-card"><div className="stat-label"><span>Estimated total</span></div><div className="stat-value">${formatUsdc(plan.estimate_units)}</div><div className="stat-sub">{plan.estimate_units} units at listed prices</div></div>
              <div className="stat-card"><div className="stat-label"><span>Budget</span></div><div className="stat-value">${formatUsdc(plan.budget_units ?? '0')}</div><div className="stat-sub">{plan.budget_units} units</div></div>
              <div className="stat-card"><div className="stat-label"><span>Headroom</span></div>
                <div className="stat-value">{(() => { const h = BigInt(plan.budget_units ?? '0') - BigInt(plan.estimate_units); return h >= 0n ? `$${formatUsdc(h)}` : `-$${formatUsdc(-h)}`; })()}</div>
                <div className="stat-sub">budget − estimate</div></div>
            </div>}
            {!isBooks && covered !== null && covered < plan.steps.length && (
              <div role="note" id="wf-budget-warning" className="status-badge paid_output_rejected" style={{ whiteSpace: 'normal', marginTop: '12px' }}>
                <TriangleAlert size={14} /> Budget covers {covered} of {plan.steps.length} steps at listed prices; the rest will be refused before signing.{concurrency > 1 && !isBooks ? ' Steps run in parallel, so which step is refused may vary.' : ''}
              </div>
            )}
          </>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '16px', flexWrap: 'wrap' }}>
          <button type="button" id="wf-approve" className="btn-primary" onClick={approve} disabled={active || !plan || !!budgetError}>
            <Play size={14} /> {starting ? 'Starting…' : run?.status === 'running' ? 'Running…' : 'Approve and run with this plan'}
          </button>
          <span className="stat-sub">Real payment on Base Sepolia testnet USDC. {isBooks ? 'POST /tasks' : 'POST /tasks/generic'}</span>
        </div>
        {error && <div role="alert" id="wf-run-error" className="status-badge failed_not_charged" style={{ whiteSpace: 'normal', marginTop: '12px' }}>{error}</div>}
      </section>

      {/* Stage C */}
      <section className="live-runner-box" style={{ marginBottom: 0 }} aria-label="Stage C live pipeline">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <h2 className="service-card-title" style={{ margin: 0 }}>C · Live payment pipeline</h2>
          {run && <span id="wf-run-status" className={`status-badge ${RUN_CHIP[run.status]}`}>{run.status}</span>}
        </div>
        <PipelineDiagram head={head} plan={lanes} run={run} categoryOf={categoryOf} />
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
            {plan && terminal && (
              <div id="wf-compare" className="stat-sub" style={{ marginTop: '6px' }}>
                <div>Predicted pick vs actual pick:</div>
                {plan.steps.map((s, i) => {
                  const a = actualPick(i);
                  const same = !!a && a === s.pick;
                  return (
                    <div key={i} data-step={i} data-match={same ? 'yes' : 'no'} style={{ color: same ? 'var(--status-paid-text)' : 'var(--status-failed-text)' }}>
                      {i + 1}. {same ? `${a} ✓` : `predicted ${s.pick ?? '—'} · actual ${a ?? 'none'}`}
                    </div>
                  );
                })}
                <div>All attempts: {actual.join(', ') || 'none'} · estimate ${formatUsdc(bookEstimate ?? save?.pick ?? 0n)} vs spent ${formatUsdc(spent)}</div>
              </div>
            )}
            {run.stop_reason && <p className="explanation-box">{run.stop_reason}</p>}
            {run.generic && run.explanation && <p id="wf-explanation" className="explanation-box">{run.explanation}</p>}
            {terminal && (
              <div style={{ marginTop: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <span className="stat-label">Result</span>
                  <LangToggle lang={lang} onChange={setLang} />
                </div>
                {(() => {
                  const outs: any[] = run.generic?.map(g => g.output) ?? [];
                  const screen = outs.find(o => o && Array.isArray(o.stocks) && o.disclaimer);
                  const fx = outs.find(o => o && typeof o.rate === 'number' && o.base === 'USD' && o.quote === 'INR');
                  return screen ? <StockTable screen={screen} rate={fx ? fx.rate : null} lang={lang} /> : null;
                })()}
                {run.generic
                  ? <div id="wf-result" style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '8px' }}>
                      {run.generic.map((g, i) => (isProductResult(g.output) ? <ProductTable key={i} out={g.output} /> : g.output && !(Array.isArray((g.output as any).stocks)) ? (
                        <div key={i} className="wf-card"><strong>{i + 1}. {g.chosen}</strong><div style={{ marginTop: '6px' }}><Readable value={g.output} /></div></div>
                      ) : null))}
                    </div>
                  : <BooksResult result={run.result} lang={lang} />}
              </div>
            )}
            <button type="button" className="schema-accordion-btn" style={{ marginTop: '12px' }} onClick={onOpenLedger}>Open the Ledger tab</button>
          </div>
        )}
      </section>
    </div>
  );
};
