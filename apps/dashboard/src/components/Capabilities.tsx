// Step 13/14: what the registered agents can do today (registry GET /services joined with the buyer's GET /sources),
// and the product-search result table. No hardcoded copy of either list.
import React, { useEffect, useState } from 'react';
import { formatUsdc } from '../utils/format';
import { BUYER_URL } from '../config';

const REGISTRY_URL: string | undefined = import.meta.env.VITE_API_BASE_URL;

interface Source { domain: string; seller: string; what: string }
interface Listing { name: string; category: string; price_units: string; description: string }

export const CapabilitiesPanel: React.FC = () => {
  const [sources, setSources] = useState<Record<string, Source[]> | null>(null);
  const [services, setServices] = useState<Listing[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([
      fetch(`${BUYER_URL}/sources`).then(r => (r.ok ? r.json() : Promise.reject(new Error(`buyer GET /sources: HTTP ${r.status}`)))),
      REGISTRY_URL ? fetch(`${REGISTRY_URL}/services`).then(r => (r.ok ? r.json() : Promise.reject(new Error(`registry GET /services: HTTP ${r.status}`)))) : Promise.reject(new Error('VITE_API_BASE_URL is not set')),
    ]).then(([s, r]) => { setSources(s.sources); setServices(Array.isArray(r) ? r : r.services); })
      .catch(e => setError((e as Error).message === 'Failed to fetch' ? 'Cannot reach the buyer or the registry.' : (e as Error).message));
  }, []);

  return (
    <details id="capabilities-panel" className="wf-card" style={{ marginBottom: '16px' }}>
      <summary className="stat-label" style={{ cursor: 'pointer' }}>What the registered agents can do today</summary>
      {error && <div role="alert" className="status-badge failed_not_charged" style={{ whiteSpace: 'normal', marginTop: '8px' }}>{error}</div>}
      {sources && services && (
        <table className="data-table" style={{ marginTop: '8px' }}>
          <thead><tr><th>Capability</th><th>Source fetched</th><th>What</th><th>Registered agents (price USDC)</th></tr></thead>
          <tbody>
            {Object.entries(sources).flatMap(([cap, list]) => list.map((s, i) => (
              <tr key={`${cap}-${i}`}>
                <td className="mono-text">{i === 0 ? cap : ''}</td>
                <td className="mono-text">{s.domain === 'local' ? 'computed by the seller' : s.domain}</td>
                <td className="stat-sub" style={{ whiteSpace: 'normal' }}>{s.what}</td>
                <td className="mono-text">
                  {services.filter(x => x.category === cap && s.seller.split(', ').includes(x.name)).map(x => `${x.name} (${formatUsdc(x.price_units)})`).join(', ') || 'not registered'}
                </td>
              </tr>
            )))}
          </tbody>
        </table>
      )}
    </details>
  );
};

/** Product search output from a product-search seller. */
export const ProductTable: React.FC<{ out: any }> = ({ out }) => (
  <div className="product-results" style={{ marginTop: '8px' }}>
    <div className="status-badge paid_output_rejected" style={{ whiteSpace: 'normal', marginBottom: '8px' }}>
      {out.label} · source <strong>{out.source}</strong> · as of {out.as_of}
    </div>
    <div className="stat-sub">“{out.query}”: page {out.page}, {out.items.length} of {out.total_matches} match(es) in a catalog of {out.catalog_size}.</div>
    <table className="data-table">
      <thead><tr><th></th><th>Title</th><th>Price</th><th>Rating</th><th>Product id</th></tr></thead>
      <tbody>
        {out.items.map((it: any) => (
          <tr key={it.id}>
            <td>{it.thumbnail && <img src={it.thumbnail} alt="" width={40} height={40} style={{ objectFit: 'cover', borderRadius: '4px' }} loading="lazy" />}</td>
            <td style={{ whiteSpace: 'normal' }}>{it.title}</td>
            <td className="mono-text">{it.price} <span className="stat-sub">{it.currency}</span></td>
            <td className="mono-text">{it.rating ?? '—'}</td>
            <td className="mono-text">{it.id}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export const isProductResult = (o: any) => !!o && Array.isArray(o.items) && typeof o.label === 'string' && typeof o.source === 'string';
