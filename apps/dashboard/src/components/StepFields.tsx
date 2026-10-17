import React from 'react';

export interface ServiceLite { name: string; category: string; description: string; input_schema: any }

/** One "task type" per distinct input shape in a category; competing sellers with the same shape share one type. */
export interface TaskType { id: string; category: string; label: string; schema: any; services: string[] }

const keysOf = (schema: any) => Object.keys(schema?.properties ?? {}).sort();

export function taskTypes(services: ServiceLite[]): TaskType[] {
  const by = new Map<string, TaskType>();
  for (const s of services) {
    const sig = `${s.category}|${keysOf(s.input_schema).join(',')}`;
    const t = by.get(sig);
    if (t) t.services.push(s.name);
    else by.set(sig, { id: sig, category: s.category, label: s.description.split('. ')[0].split(' (')[0], schema: s.input_schema, services: [s.name] });
  }
  return [...by.values()];
}

/** Task type whose fields cover this input (used to show templates as forms). */
export const typeFor = (types: TaskType[], capability: string, input: Record<string, unknown>) =>
  types.find(t => t.category === capability && Object.keys(input).every(k => k in (t.schema?.properties ?? {})));

const LABELS: Record<string, string> = {
  page: 'Catalogue page', base: 'From currency', quote: 'To currency', value: 'Value', from_unit: 'From unit', to_unit: 'To unit',
  content: 'Text', top: 'Top keywords', texts: 'Texts (one per line)', max_price_usd: 'Max price (USD)',
  min_return_1y_pct: 'Min 1y return %', max_volatility_pct: 'Max volatility %', limit: 'How many results',
};
const label = (k: string) => LABELS[k] ?? k.replace(/_/g, ' ');

/** Example value for one schema property. */
export function exampleValue(key: string, p: any): unknown {
  if (p?.enum) return p.enum[0];
  if (p?.type === 'array') return ['At least twenty characters of text to summarise.'];
  if (p?.type === 'integer' || p?.type === 'number') return p.minimum ?? 1;
  if (p?.pattern === '^[A-Z]{3}$') return key === 'quote' ? 'INR' : 'GBP';
  return key === 'page' || key === 'value' ? '1' : '';
}
export const exampleInput = (t: TaskType) =>
  Object.fromEntries(Object.entries<any>(t.schema?.properties ?? {}).filter(([k]) => (t.schema?.required ?? []).includes(k)).map(([k, p]) => [k, exampleValue(k, p)]));

/** Plain form fields generated from a JSON schema's properties. */
export const StepFields: React.FC<{ schema: any; value: Record<string, unknown>; disabled: boolean; onChange: (v: Record<string, unknown>) => void }> = ({ schema, value, disabled, onChange }) => {
  const props: Record<string, any> = schema?.properties ?? {};
  const required: string[] = schema?.required ?? [];
  const set = (k: string, v: unknown) => {
    const next = { ...value };
    if (v === '' || v === undefined) delete next[k]; else next[k] = v;
    onChange(next);
  };
  return (
    <div className="wf-grid" style={{ marginTop: '8px' }}>
      {Object.entries(props).map(([k, p]) => {
        const id = `f-${k}`;
        const v = value[k];
        const name = `${label(k)}${required.includes(k) ? '' : ' (optional)'}`;
        let field: React.ReactNode;
        if (p.enum) {
          field = <select className="filter-select" style={{ width: '100%' }} value={String(v ?? '')} disabled={disabled} onChange={e => set(k, e.target.value)}>
            {!required.includes(k) && <option value="">—</option>}
            {p.enum.map((o: string) => <option key={o} value={o}>{o}</option>)}
          </select>;
        } else if (p.type === 'array') {
          field = <textarea className="search-input" style={{ width: '100%', minHeight: '60px' }} disabled={disabled}
            value={Array.isArray(v) ? v.join('\n') : ''} onChange={e => set(k, e.target.value.split('\n').filter(Boolean))} />;
        } else if (p.type === 'integer' || p.type === 'number') {
          field = <input type="number" className="search-input" style={{ width: '100%' }} disabled={disabled} min={p.minimum} max={p.maximum}
            step={p.type === 'integer' ? 1 : 'any'} value={v === undefined ? '' : String(v)}
            onChange={e => set(k, e.target.value === '' ? undefined : Number(e.target.value))} />;
        } else if ((p.maxLength ?? 0) > 200 || k === 'content') {
          field = <textarea className="search-input" style={{ width: '100%', minHeight: '60px' }} disabled={disabled} maxLength={p.maxLength}
            value={String(v ?? '')} onChange={e => set(k, e.target.value)} />;
        } else {
          field = <input className="search-input" style={{ width: '100%' }} disabled={disabled} maxLength={p.pattern === '^[A-Z]{3}$' ? 3 : p.maxLength}
            value={String(v ?? '')} onChange={e => set(k, p.pattern === '^[A-Z]{3}$' ? e.target.value.toUpperCase() : e.target.value)} />;
        }
        return <label key={k} htmlFor={id} style={{ gridColumn: p.type === 'array' || k === 'content' ? '1 / -1' : undefined }}>
          <span className="stat-label">{name}</span>{field}
        </label>;
      })}
    </div>
  );
};

/** Readable rendering of any JSON output: key/value rows, arrays of objects as tables. */
export const Readable: React.FC<{ value: unknown }> = ({ value }) => {
  if (value === null || value === undefined) return <span className="stat-sub">—</span>;
  if (Array.isArray(value)) {
    if (value.length && value.every(x => x && typeof x === 'object' && !Array.isArray(x))) {
      const cols = [...new Set(value.flatMap(x => Object.keys(x as object)))];
      return <table className="data-table"><thead><tr>{cols.map(c => <th key={c}>{label(c)}</th>)}</tr></thead>
        <tbody>{value.map((row: any, i) => <tr key={i}>{cols.map(c => <td key={c} className="mono-text">{typeof row[c] === 'object' && row[c] !== null ? Object.entries(row[c]).map(([a, b]) => `${a}: ${String(b)}`).join(', ') : String(row[c] ?? '—')}</td>)}</tr>)}</tbody></table>;
    }
    return <span className="mono-text">{value.map(String).join(', ')}</span>;
  }
  if (typeof value === 'object') {
    return <div style={{ display: 'grid', gridTemplateColumns: 'minmax(140px, max-content) 1fr', gap: '4px 16px' }}>
      {Object.entries(value as object).map(([k, v]) => (
        <React.Fragment key={k}><span className="stat-label" style={{ margin: 0 }}>{label(k)}</span><div><Readable value={v} /></div></React.Fragment>
      ))}
    </div>;
  }
  return <span className="mono-text">{String(value)}</span>;
};
