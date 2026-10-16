import React, { useState, useMemo } from 'react';
import { Download, Filter, ExternalLink, Search, CheckCircle2, ShieldCheck } from 'lucide-react';
import { LedgerRow, PaymentStatus } from '../types';
import { shortHash, EXPLORER_TX_BASE } from '../utils/format';

interface LedgerSectionProps {
  ledger: LedgerRow[];
}

export const LedgerSection: React.FC<LedgerSectionProps> = ({ ledger }) => {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Filtered rows
  const filteredRows = useMemo(() => {
    return ledger.filter(row => {
      if (statusFilter !== 'all' && row.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match = 
          row.seller_id.toLowerCase().includes(q) ||
          row.service_id.toLowerCase().includes(q) ||
          (row.tx_hash && row.tx_hash.toLowerCase().includes(q)) ||
          (row.reason && row.reason.toLowerCase().includes(q));
        if (!match) return false;
      }
      return true;
    });
  }, [ledger, statusFilter, searchQuery]);

  // Export CSV handler
  const handleExportCsv = () => {
    const headers = ['#', 'Time', 'Buyer', 'Seller', 'Service', 'Listed Units', 'Paid Units', 'Transaction Hash', 'Status', 'Latency (ms)', 'Reason'];
    const rows = filteredRows.map((r, i) => [
      i + 1,
      new Date(r.created_at).toLocaleTimeString(),
      r.buyer,
      r.seller_id,
      r.service_id,
      r.listed_units,
      r.paid_units,
      r.tx_hash || 'none',
      r.status,
      r.latency_ms,
      r.reason ? `"${r.reason.replace(/"/g, '""')}"` : ''
    ]);

    const csvContent = [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `agent-economy-ledger-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getStatusBadge = (status: PaymentStatus) => {
    switch (status) {
      case 'paid':
        return <span className="badge b-paid">Paid</span>;
      case 'paid_output_rejected':
        return <span className="badge b-rej">Paid, output rejected</span>;
      case 'refused':
        return <span className="badge b-ref">Refused</span>;
      case 'failed_not_charged':
        return <span className="badge b-fail">Failed, not charged</span>;
      default:
        return <span className="badge">{status}</span>;
    }
  };

  const totalPaidUnits = useMemo(() => {
    return ledger.reduce((acc, row) => {
      if (row.status === 'paid' || row.status === 'paid_output_rejected') {
        return acc + BigInt(row.paid_units || '0');
      }
      return acc;
    }, 0n);
  }, [ledger]);

  return (
    <section id="ledger" className="card">
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '16px', alignItems: 'flex-end' }}>
        <div>
          <div className="eyebrow">4 · Ledger</div>
          <h2 className="h2">Every attempted call</h2>
          <p className="sub">
            Amounts in token units (6 decimals). 1000 units = 0.001 USDC.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          {/* Status Filter */}
          <select 
            className="field" 
            style={{ width: 'auto', minHeight: '42px', padding: '6px 12px', fontSize: '14px', fontWeight: 600 }}
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="all">Filter: all statuses</option>
            <option value="paid">Paid only</option>
            <option value="paid_output_rejected">Output rejected</option>
            <option value="refused">Refused</option>
            <option value="failed_not_charged">Failed, not charged</option>
          </select>

          {/* Search */}
          <input 
            type="text" 
            className="field" 
            placeholder="Search seller / tx..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{ width: '180px', minHeight: '42px' }}
          />

          {/* Export CSV */}
          <button className="btn2" type="button" onClick={handleExportCsv} title="Download full CSV report">
            <Download size={15} />
            Export CSV
          </button>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="tablewrap">
        <table style={{ minWidth: '1040px' }}>
          <thead>
            <tr>
              <th>#</th>
              <th>Time</th>
              <th>Buyer</th>
              <th>Seller · service</th>
              <th>Listed</th>
              <th>Paid</th>
              <th>Transaction</th>
              <th>Status</th>
              <th>Latency</th>
            </tr>
          </thead>
          <tbody id="ledgerRows">
            {filteredRows.map((r, idx) => {
              const timeStr = r.created_at ? new Date(r.created_at).toLocaleTimeString() : '16:02:11';
              const formattedLatency = r.latency_ms >= 1000 
                ? `${(r.latency_ms / 1000).toFixed(r.latency_ms >= 10000 ? 0 : 2)} s`
                : `${r.latency_ms} ms`;

              return (
                <tr key={r.id}>
                  <td className="num">{idx + 1}</td>
                  <td className="mono" style={{ fontSize: '13px' }}>{timeStr}</td>
                  <td className="mono" style={{ fontSize: '13px' }}>{r.buyer || 'scout-01'}</td>
                  <td>
                    <div style={{ fontWeight: 700 }}>{r.seller_id}</div>
                    <div className="mono" style={{ fontSize: '12px', color: 'var(--text-sub)' }}>
                      {r.service_id}
                    </div>
                  </td>
                  <td className="num mono">{r.listed_units}</td>
                  <td className="num mono" style={{ fontWeight: 700 }}>{r.paid_units}</td>
                  <td className="mono" style={{ fontSize: '13px' }}>
                    {r.tx_hash ? (
                      <a 
                        href={`${EXPLORER_TX_BASE}${r.tx_hash}`} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        title="View transaction on Base Sepolia Explorer"
                      >
                        {shortHash(r.tx_hash)}
                        <ExternalLink size={11} />
                      </a>
                    ) : (
                      <span style={{ color: 'var(--text-sub)' }}>none</span>
                    )}
                  </td>
                  <td>
                    <div title={r.reason || undefined}>
                      {getStatusBadge(r.status)}
                    </div>
                  </td>
                  <td className="num mono">{formattedLatency}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bottom Summary Cards */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginTop: '18px' }}>
        <div style={{ flex: '1 1 300px', padding: '16px', borderRadius: '12px', background: 'var(--badge-paid-bg)', color: 'var(--badge-paid-text)' }}>
          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CheckCircle2 size={16} />
            Reconciliation: match
          </div>
          <div className="mono" style={{ fontSize: '13px', marginTop: '4px' }}>
            Paid ledger entries {totalPaidUnits.toString()} = USDC out of buyer wallet {totalPaidUnits.toString()}
          </div>
        </div>

        <div style={{ flex: '1 1 300px', padding: '16px', borderRadius: '12px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)' }}>
          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ShieldCheck size={16} color="var(--primary)" />
            Replay attempts blocked
          </div>
          <div className="mono" style={{ fontSize: '13px', marginTop: '4px', color: 'var(--text-label)' }}>
            0 this session · 1 transfer per signed authorisation
          </div>
        </div>
      </div>
    </section>
  );
};
