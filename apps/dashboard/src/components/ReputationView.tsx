import React, { useState, useMemo } from 'react';
import { 
  ShieldCheck, ShieldAlert, TrendingUp, Clock, DollarSign, 
  Activity, ArrowUpDown, ExternalLink 
} from 'lucide-react';
import { SellerReputation } from '../types';
import { formatUsdc, shortAddress, EXPLORER_ADDR_BASE } from '../utils/format';

interface ReputationViewProps {
  reputations: SellerReputation[];
}

type SortField = 'success_rate' | 'median_latency_ms' | 'median_price_units' | 'call_count';

export const ReputationView: React.FC<ReputationViewProps> = ({ reputations }) => {
  const [sortField, setSortField] = useState<SortField>('success_rate');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(field === 'median_latency_ms' || field === 'median_price_units');
    }
  };

  const sortedReputations = useMemo(() => {
    return [...reputations].sort((a, b) => {
      let valA = a[sortField];
      let valB = b[sortField];
      if (sortField === 'median_price_units') {
        valA = Number(valA);
        valB = Number(valB);
      }
      if (valA < valB) return sortAsc ? -1 : 1;
      if (valA > valB) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [reputations, sortField, sortAsc]);

  return (
    <div>
      {/* Sort Options Bar */}
      <div className="filter-bar">
        <div className="filter-group">
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>Sort by:</span>
          
          <button 
            id="sort-success-rate-btn"
            onClick={() => handleSort('success_rate')} 
            className="schema-accordion-btn"
            style={{ 
              backgroundColor: sortField === 'success_rate' ? 'var(--primary)' : 'var(--bg-tertiary)',
              color: sortField === 'success_rate' ? '#ffffff' : 'var(--text-primary)'
            }}
          >
            <TrendingUp size={13} />
            Success Rate {sortField === 'success_rate' && (sortAsc ? '↑' : '↓')}
          </button>

          <button 
            id="sort-latency-btn"
            onClick={() => handleSort('median_latency_ms')} 
            className="schema-accordion-btn"
            style={{ 
              backgroundColor: sortField === 'median_latency_ms' ? 'var(--primary)' : 'var(--bg-tertiary)',
              color: sortField === 'median_latency_ms' ? '#ffffff' : 'var(--text-primary)'
            }}
          >
            <Clock size={13} />
            Median Latency {sortField === 'median_latency_ms' && (sortAsc ? '↑' : '↓')}
          </button>

          <button 
            id="sort-price-btn"
            onClick={() => handleSort('median_price_units')} 
            className="schema-accordion-btn"
            style={{ 
              backgroundColor: sortField === 'median_price_units' ? 'var(--primary)' : 'var(--bg-tertiary)',
              color: sortField === 'median_price_units' ? '#ffffff' : 'var(--text-primary)'
            }}
          >
            <DollarSign size={13} />
            Median Price {sortField === 'median_price_units' && (sortAsc ? '↑' : '↓')}
          </button>

          <button 
            id="sort-calls-btn"
            onClick={() => handleSort('call_count')} 
            className="schema-accordion-btn"
            style={{ 
              backgroundColor: sortField === 'call_count' ? 'var(--primary)' : 'var(--bg-tertiary)',
              color: sortField === 'call_count' ? '#ffffff' : 'var(--text-primary)'
            }}
          >
            <Activity size={13} />
            Total Calls {sortField === 'call_count' && (sortAsc ? '↑' : '↓')}
          </button>
        </div>

        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          Autonomous ranking algorithm prioritises high success & low latency
        </div>
      </div>

      {/* Seller Cards */}
      <div className="reputation-grid">
        {sortedReputations.map(rep => {
          const isAdversarial = rep.is_adversarial || rep.success_rate < 50;
          return (
            <div 
              key={rep.seller_id} 
              className={`reputation-card ${isAdversarial ? 'adversarial' : ''}`}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '10px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', fontWeight: 700 }}>
                      {rep.name}
                    </h3>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Role: <strong>{rep.seller_id}</strong> &bull; {rep.category}
                  </div>
                </div>

                {isAdversarial ? (
                  <span className="adversarial-tag" title="Flagged as adversarial or untrusted">
                    <ShieldAlert size={12} />
                    Adversarial
                  </span>
                ) : (
                  <span style={{ 
                    display: 'inline-flex', 
                    alignItems: 'center', 
                    gap: '4px', 
                    fontSize: '0.72rem', 
                    color: '#10b981', 
                    fontWeight: 600,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    background: 'rgba(16, 185, 129, 0.12)'
                  }}>
                    <ShieldCheck size={12} />
                    Verified Seller
                  </span>
                )}
              </div>

              {/* Progress Bar for Success Rate */}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginTop: '14px' }}>
                <span style={{ color: 'var(--text-muted)' }}>Success Rate</span>
                <span className="mono-text" style={{ 
                  fontWeight: 700, 
                  color: rep.success_rate >= 90 ? '#10b981' : rep.success_rate >= 70 ? '#f59e0b' : '#ef4444' 
                }}>
                  {rep.success_rate.toFixed(1)}% ({rep.success_count}/{rep.call_count})
                </span>
              </div>
              <div className="reputation-progress-bar">
                <div 
                  className="reputation-progress-fill" 
                  style={{ 
                    width: `${rep.success_rate}%`,
                    backgroundColor: rep.success_rate >= 90 ? '#10b981' : rep.success_rate >= 70 ? '#f59e0b' : '#ef4444'
                  }}
                />
              </div>

              {/* Key Telemetry Stats */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '12px' }}>
                <div style={{ background: 'var(--bg-tertiary)', padding: '10px', borderRadius: 'var(--radius-sm)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Median Latency</div>
                  <div className="mono-text" style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)', marginTop: '2px' }}>
                    {rep.median_latency_ms} ms
                  </div>
                </div>

                <div style={{ background: 'var(--bg-tertiary)', padding: '10px', borderRadius: 'var(--radius-sm)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Median Price</div>
                  <div className="mono-text" style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)', marginTop: '2px' }}>
                    ${formatUsdc(rep.median_price_units)}
                  </div>
                </div>
              </div>

              {/* Seller Address & Notes */}
              <div style={{ marginTop: '14px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)', fontSize: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>PayTo Address:</span>
                  <a 
                    href={`${EXPLORER_ADDR_BASE}${rep.address}`} 
                    target="_blank" 
                    rel="noopener noreferrer" 
                    className="tx-link"
                    title={rep.address}
                  >
                    {shortAddress(rep.address)}
                    <ExternalLink size={11} />
                  </a>
                </div>
                {rep.notes && (
                  <p style={{ marginTop: '8px', color: 'var(--text-secondary)', lineHeight: 1.4, fontSize: '0.75rem' }}>
                    {rep.notes}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
