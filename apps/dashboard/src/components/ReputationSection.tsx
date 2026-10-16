import React from 'react';
import { SellerReputation } from '../types';
import { formatUsdcClean } from '../utils/format';
import { ShieldCheck, AlertTriangle, AlertOctagon } from 'lucide-react';

interface ReputationSectionProps {
  reputations: SellerReputation[];
}

export const ReputationSection: React.FC<ReputationSectionProps> = ({ reputations }) => {
  const getTagBadge = (rate: number, isAdversarial?: boolean) => {
    if (isAdversarial || rate < 75) {
      return (
        <span className="badge b-ref" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <AlertOctagon size={12} />
          Flagged
        </span>
      );
    }
    if (rate < 95) {
      return (
        <span className="badge b-rej" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <AlertTriangle size={12} />
          Watch
        </span>
      );
    }
    return (
      <span className="badge b-paid" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        <ShieldCheck size={12} />
        Trusted
      </span>
    );
  };

  return (
    <section id="reputation" className="card">
      <div className="eyebrow">5 · Reputation</div>
      <h2 className="h2">Seller scores the buyer uses to choose</h2>
      <p className="sub">
        Success rate, median latency and price. Sellers that return junk or time out are flagged.
      </p>

      <div id="rep" className="flexcol" style={{ marginTop: '20px', gap: '14px' }}>
        {reputations.map(p => {
          const rateFormatted = `${p.success_rate}%`;
          const isWarn = p.success_rate < 95;
          const latFormatted = p.median_latency_ms >= 1000 
            ? `${(p.median_latency_ms / 1000).toFixed(p.median_latency_ms >= 10000 ? 0 : 1)} s` 
            : `${p.median_latency_ms} ms`;
          const priceFormatted = formatUsdcClean(p.median_price_units);

          return (
            <div 
              key={p.seller_id} 
              className="item" 
              style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 24px', alignItems: 'center' }}
            >
              <div style={{ flex: '1 1 200px' }}>
                <div style={{ fontWeight: 700, fontSize: '15px' }}>{p.name}</div>
                <div style={{ fontSize: '13px', color: 'var(--text-sub)' }}>
                  {p.notes || p.category}
                </div>
              </div>

              <div style={{ flex: '2 1 260px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                  <span>Success rate</span>
                  <span className="num" style={{ fontWeight: 700 }}>{rateFormatted}</span>
                </div>
                <div className="bar" role="img" aria-label={`success rate ${rateFormatted}`}>
                  <i className={isWarn ? 'warn' : ''} style={{ width: rateFormatted }} />
                </div>
              </div>

              <div style={{ flex: '0 1 110px' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-sub)' }}>Median latency</div>
                <div className="num mono" style={{ fontWeight: 700 }}>{latFormatted}</div>
              </div>

              <div style={{ flex: '0 1 110px' }}>
                <div style={{ fontSize: '12px', color: 'var(--text-sub)' }}>Price</div>
                <div className="num mono" style={{ fontWeight: 700 }}>{priceFormatted}</div>
              </div>

              <div>
                {getTagBadge(p.success_rate, p.is_adversarial)}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
