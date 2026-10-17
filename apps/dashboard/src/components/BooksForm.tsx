// Step 15: the books pipeline form (POST /tasks spec) and its call-by-call estimate.
// The call count mirrors apps/buyer/src/executor.ts runPipeline: one scrape per page, one FX call,
// and summaries batched by the summariser's input_schema texts.maxItems (one call when "all together").
import React from 'react';

export interface BookForm {
  from: number; to: number; rating: number | null; sort: 'price_asc' | 'price_desc'; limit: number;
  base: string; quote: string; per: 'book' | 'all';
}
export const MAX_PAGES_PER_RUN = 4; // keeps the 4-page research run under the 0.05 USDC budget cap

export const DOC_PRESET: BookForm = { from: 1, to: 4, rating: 5, sort: 'price_asc', limit: 3, base: 'GBP', quote: 'INR', per: 'book' };
export const QUICK_PRESET: BookForm = { from: 1, to: 1, rating: null, sort: 'price_asc', limit: 1, base: 'GBP', quote: 'INR', per: 'all' };

export const pagesOf = (f: BookForm) => Array.from({ length: Math.max(0, f.to - f.from + 1) }, (_, i) => f.from + i);

export function formError(f: BookForm): string | null {
  const int = (n: number, lo: number, hi: number) => Number.isInteger(n) && n >= lo && n <= hi;
  if (!int(f.from, 1, 10) || !int(f.to, 1, 10)) return 'Pages must be 1 to 10.';
  if (f.to < f.from) return '"Pages to" must be at least "Pages from".';
  if (f.to - f.from + 1 > MAX_PAGES_PER_RUN) return `At most ${MAX_PAGES_PER_RUN} pages per run (budget cap).`;
  if (f.rating !== null && !int(f.rating, 1, 5)) return 'Rating must be 1 to 5.';
  if (!int(f.limit, 1, 20)) return '"How many books" must be 1 to 20.';
  if (!/^[A-Z]{3}$/.test(f.base) || !/^[A-Z]{3}$/.test(f.quote)) return 'Currencies are 3-letter ISO codes, e.g. GBP, INR.';
  if (f.base === f.quote) return 'Currency from and to must differ.';
  return null;
}

/** The buyer's TaskSpec; rating is sent only when set. */
export const specOf = (f: BookForm) => ({
  pages: pagesOf(f), ...(f.rating !== null ? { rating: f.rating } : {}), sort: f.sort, limit: f.limit,
  currency: { base: f.base, quote: f.quote }, summarize: { language: 'hi', per: f.per },
});

/** Canonical inputs the buyer's plan endpoint ranks each capability with (one row per capability). */
export const planStepsOf = (f: BookForm) => [
  { capability: 'scraping', input: '{"page":"1"}' },
  { capability: 'data', input: JSON.stringify({ base: f.base, quote: f.quote }) },
  { capability: 'inference', input: '{"texts":["Filled at run time from the scraped book (title, price, rating)."]}' },
];

/** Summariser batch size from its listing, as the buyer's maxBatch() reads it. */
export function batchOf(schema: any): number {
  const p = schema?.properties?.texts ?? schema?.properties?.text;
  if (!p) return 1;
  if (p.type === 'string') return 1;
  return Number.isInteger(p.maxItems) && p.maxItems >= 1 ? p.maxItems : 1;
}

export interface Call { key: string; label: string; category: string; pick: string | null; units: string }
/** One entry per planned paid call, priced at the plan's picks. Summary count assumes `limit` books pass the filter. */
export function callsOf(f: BookForm, picks: { scraping?: { name: string | null; units: string }; data?: { name: string | null; units: string }; inference?: { name: string | null; units: string } }, batch: number): Call[] {
  const s = picks.scraping, d = picks.data, n = picks.inference;
  const nSum = f.per === 'book' ? Math.ceil(f.limit / batch) : 1;
  return [
    ...pagesOf(f).map(p => ({ key: `scrape-${p}`, label: `Scrape page ${p}`, category: 'scraping', pick: s?.name ?? null, units: s?.units ?? '0' })),
    { key: 'fx', label: `FX ${f.base}→${f.quote}`, category: 'data', pick: d?.name ?? null, units: d?.units ?? '0' },
    ...Array.from({ length: nSum }, (_, i) => ({ key: `sum-${i}`, label: f.per === 'book' ? `Hindi summary ${i + 1} of ${nSum}` : 'Hindi summary (all)', category: 'inference', pick: n?.name ?? null, units: n?.units ?? '0' })),
  ];
}

export const BooksFormFields: React.FC<{ value: BookForm; onChange: (f: BookForm) => void; disabled: boolean }> = ({ value: f, onChange, disabled }) => {
  const set = (patch: Partial<BookForm>) => onChange({ ...f, ...patch });
  const num = (v: string) => (v === '' ? NaN : Number(v));
  return (
    <div className="wf-grid" id="wf-books-form">
      <label><span className="stat-label">Pages from</span>
        <input id="bk-from" className="search-input" type="number" min={1} max={10} value={Number.isNaN(f.from) ? '' : f.from} disabled={disabled} onChange={e => set({ from: num(e.target.value) })} /></label>
      <label><span className="stat-label">Pages to</span>
        <input id="bk-to" className="search-input" type="number" min={1} max={10} value={Number.isNaN(f.to) ? '' : f.to} disabled={disabled} onChange={e => set({ to: num(e.target.value) })} /></label>
      <label><span className="stat-label">Minimum rating</span>
        <select id="bk-rating" className="filter-select" value={f.rating ?? ''} disabled={disabled} onChange={e => set({ rating: e.target.value === '' ? null : Number(e.target.value) })}>
          <option value="">Any</option>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} star{n > 1 ? 's' : ''}</option>)}</select>
        <span className="stat-sub">The buyer keeps books with exactly this rating.</span></label>
      <label><span className="stat-label">Sort</span>
        <select id="bk-sort" className="filter-select" value={f.sort} disabled={disabled} onChange={e => set({ sort: e.target.value as BookForm['sort'] })}>
          <option value="price_asc">Cheapest first</option><option value="price_desc">Most expensive first</option></select></label>
      <label><span className="stat-label">How many books</span>
        <input id="bk-limit" className="search-input" type="number" min={1} max={20} value={Number.isNaN(f.limit) ? '' : f.limit} disabled={disabled} onChange={e => set({ limit: num(e.target.value) })} /></label>
      <label><span className="stat-label">Currency from</span>
        <input id="bk-base" className="search-input" value={f.base} maxLength={3} disabled={disabled} onChange={e => set({ base: e.target.value.toUpperCase() })} /></label>
      <label><span className="stat-label">Currency to</span>
        <input id="bk-quote" className="search-input" value={f.quote} maxLength={3} disabled={disabled} onChange={e => set({ quote: e.target.value.toUpperCase() })} /></label>
      <label><span className="stat-label">Summary per</span>
        <select id="bk-per" className="filter-select" value={f.per} disabled={disabled} onChange={e => set({ per: e.target.value as BookForm['per'] })}>
          <option value="book">Each book</option><option value="all">All together</option></select></label>
    </div>
  );
};
