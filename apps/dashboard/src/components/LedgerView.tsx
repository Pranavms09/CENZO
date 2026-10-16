import React, { useState, useMemo } from 'react';
import { 
  ExternalLink, Copy, Check, Filter, Search, RotateCcw, 
  CheckCircle2, AlertTriangle, XCircle, ShieldAlert 
} from 'lucide-react';
import { LedgerRow, PaymentStatus } from '../types';
import { formatUsdc, shortAddress, shortHash, formatTime, EXPLORER_TX_BASE, EXPLORER_ADDR_BASE } from '../utils/format';

interface LedgerViewProps {
  ledger: LedgerRow[];
  onRefresh: () => void;
  isPolling?: boolean;
  live?: boolean; // live registry rows carry no seller or task id
  totals?: { calls: number; paidCalls: number; paidUnits: string } | null; // all-time, from /ledger/summary
}

export const LedgerView: React.FC<LedgerViewProps> = ({ ledger, onRefresh, isPolling = true, live = false, totals = null }) => {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sellerFilter, setSellerFilter] = useState<string>('all');
  const [taskFilter, setTaskFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Unique tasks and sellers for filters
  const uniqueSellers = useMemo(() => Array.from(new Set(ledger.map(r => r.seller_id))), [ledger]);
  const uniqueTasks = useMemo(() => Array.from(new Set(ledger.map(r => r.task_id))), [ledger]);

  // Filtered and sorted rows (newest first)
  const filteredRows = useMemo(() => {
    return [...ledger]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .filter(row => {
        if (statusFilter !== 'all' && row.status !== statusFilter) return false;
        if (sellerFilter !== 'all' && row.seller_id !== sellerFilter) return false;
        if (taskFilter !== 'all' && row.task_id !== taskFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matches = 
            row.task_id.toLowerCase().includes(q) ||
            row.service_id.toLowerCase().includes(q) ||
            row.seller_id.toLowerCase().includes(q) ||
            (row.tx_hash && row.tx_hash.toLowerCase().includes(q)) ||
            (row.reason && row.reason.toLowerCase().includes(q));
          if (!matches) return false;
        }
        return true;
      });
  }, [ledger, statusFilter, sellerFilter, taskFilter, searchQuery]);

  // Calculate totals
  const totalPaidUnits = useMemo(() => {
    return filteredRows.reduce((acc, row) => {
      if (row.status === 'paid' || row.status === 'paid_output_rejected') {
        return acc + BigInt(row.paid_units || '0');
      }
      return acc;
    }, 0n);
  }, [filteredRows]);

  const totalCallCount = filteredRows.length;
  const successfulCalls = filteredRows.filter(r => r.status === 'paid').length;

  const renderStatusBadge = (status: PaymentStatus, reason?: string | null) => {
    switch (status) {
      case 'paid':
        return (
          <span className="status-badge paid" title="200 OK — Settled on Base Sepolia">
            <CheckCircle2 size={12} />
            paid
          </span>
        );
      case 'paid_output_rejected':
        return (
          <span className="status-badge paid_output_rejected" title={reason || "Output failed schema; seller reputation penalised"}>
            <AlertTriangle size={12} />
            paid, output rejected
          </span>
        );
      case 'refused':
        return (
          <span className="status-badge refused" title={reason || "Refused before signing"}>
            <XCircle size={12} />
            refused
          </span>
        );
      case 'failed_not_charged':
        return (
          <span className="status-badge failed_not_charged" title={reason || "Upstream failure / timeout; zero funds charged"}>
            <ShieldAlert size={12} />
            failed, not charged
          </span>
        );
      default:
        return <span className="status-badge">{status}</span>;
    }
  };

  return (
    <div>
      {/* Control / Filter Bar */}
      <div className="filter-bar">
        <div className="filter-group">
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)' }}>
            <Filter size={14} />
            <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Filters:</span>
          </div>

          <select 
            id="status-filter"
            className="filter-select" 
            value={statusFilter} 
            onChange={e => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses ({ledger.length})</option>
            <option value="paid">Paid</option>
            <option value="paid_output_rejected">Paid, Output Rejected</option>
            <option value="refused">Refused</option>
            <option value="failed_not_charged">Failed, Not Charged</option>
          </select>

          {!live && <>
          <select 
            id="seller-filter"
            className="filter-select" 
            value={sellerFilter} 
            onChange={e => setSellerFilter(e.target.value)}
          >
            <option value="all">All Sellers</option>
            {uniqueSellers.map(s => (
              <option key={s} value={s}>Seller: {s}</option>
            ))}
          </select>

          <select 
            id="task-filter"
            className="filter-select" 
            value={taskFilter} 
            onChange={e => setTaskFilter(e.target.value)}
          >
            <option value="all">All Tasks</option>
            {uniqueTasks.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          </>}

          <div style={{ position: 'relative' }}>
            <input 
              id="ledger-search-input"
              type="text" 
              className="search-input" 
              placeholder="Search tx, reason, service..." 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '28px', width: '220px' }}
            />
            <Search size={13} style={{ position: 'absolute', left: '9px', top: '10px', color: 'var(--text-muted)' }} />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="refresh-indicator">
            <span className="pulse-dot" style={{ backgroundColor: isPolling ? '#10b981' : '#f59e0b' }}></span>
            <span>{isPolling ? 'Live Polling (3s)' : 'Paused'}</span>
          </div>
          <button 
            id="refresh-ledger-btn"
            onClick={onRefresh} 
            className="schema-accordion-btn"
            title="Refresh Ledger"
          >
            <RotateCcw size={13} />
            Refresh
          </button>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="table-container">
        <table className="data-table" aria-label="Agent Payment Ledger">
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Buyer</th>
              <th scope="col">{live ? 'Service' : 'Seller / Service'}</th>
              <th scope="col">Listed Price</th>
              <th scope="col">Paid (USDC)</th>
              <th scope="col">On-Chain Tx (Base Sepolia)</th>
              <th scope="col">Status</th>
              <th scope="col">Latency</th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={8}>
                  <div className="empty-state">
                    <div className="empty-state-icon">📡</div>
                    <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      No calls matching current filters
                    </div>
                    <p style={{ marginTop: '4px', fontSize: '0.85rem' }}>
                      Execute the buyer agent via <code>npm run ping</code> or run a test task to see live ledger entries.
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              filteredRows.map(row => {
                const { local, iso } = formatTime(row.created_at);
                const copyBuyerKey = `buyer-${row.id}`;
                return (
                  <tr key={row.id}>
                    {/* Time */}
                    <td title={iso} className="mono-text" style={{ whiteSpace: 'nowrap' }}>
                      {local}
                    </td>

                    {/* Buyer */}
                    <td className="mono-text">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <a 
                          href={`${EXPLORER_ADDR_BASE}${row.buyer}`} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="tx-link"
                          title={row.buyer}
                        >
                          {shortAddress(row.buyer)}
                        </a>
                        <button 
                          onClick={() => handleCopy(row.buyer, copyBuyerKey)}
                          className="copy-btn"
                          title="Copy address"
                          aria-label="Copy buyer address"
                        >
                          {copiedId === copyBuyerKey ? <Check size={11} color="#10b981" /> : <Copy size={11} />}
                        </button>
                      </div>
                    </td>

                    {/* Seller / Service */}
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                            {row.service_id}
                          </span>
                          {!live && <span style={{ 
                            fontSize: '0.7rem', 
                            padding: '1px 6px', 
                            borderRadius: '4px', 
                            background: 'var(--bg-tertiary)',
                            color: 'var(--text-muted)' 
                          }}>
                            {row.seller_id}
                          </span>}
                        </div>
                        {!live && <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                          Task: {row.task_id}
                        </div>}
                      </div>
                    </td>

                    {/* Listed Price */}
                    <td className="mono-text" style={{ color: 'var(--text-secondary)' }}>
                      ${formatUsdc(row.listed_units)}
                    </td>

                    {/* Paid */}
                    <td className="mono-text" style={{ fontWeight: 700 }}>
                      {row.paid_units === '0' ? (
                        <span style={{ color: 'var(--text-muted)' }}>$0.000000</span>
                      ) : (
                        <span style={{ color: '#10b981' }}>${formatUsdc(row.paid_units)}</span>
                      )}
                    </td>

                    {/* Tx */}
                    <td className="mono-text">
                      {row.tx_hash ? (
                        <a 
                          href={`${EXPLORER_TX_BASE}${row.tx_hash}`} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="tx-link"
                          title={`View Base Sepolia Transaction: ${row.tx_hash}`}
                        >
                          {shortHash(row.tx_hash)}
                          <ExternalLink size={12} />
                        </a>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>

                    {/* Status */}
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {renderStatusBadge(row.status, row.reason)}
                        {row.reason && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', maxWidth: '280px', lineHeight: 1.3 }}>
                            {row.reason}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Latency */}
                    <td className="mono-text" style={{ color: (row.latency_ms ?? 0) > 2000 ? '#f59e0b' : 'var(--text-secondary)' }}>
                      {row.latency_ms == null ? '—' : `${row.latency_ms} ms`}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* Footer Totals Banner */}
        <div className="table-footer-totals">
          <div className="totals-group">
            {live && (
              <div className="total-item">
                <span className="total-item-label">{totals ? 'All-time' : `Last ${totalCallCount} calls`}</span>
              </div>
            )}
            <div className="total-item">
              <span className="total-item-label">Total Calls:</span>
              <span className="total-item-value">{totals ? totals.calls : totalCallCount}</span>
            </div>
            <div className="total-item">
              <span className="total-item-label">Success Rate:</span>
              <span className="total-item-value">
                {totals
                  ? (totals.calls > 0 ? ((totals.paidCalls / totals.calls) * 100).toFixed(1) : 0)
                  : (totalCallCount > 0 ? ((successfulCalls / totalCallCount) * 100).toFixed(1) : 0)}%
              </span>
            </div>
            <div className="total-item">
              <span className="total-item-label">Sum Paid (USDC):</span>
              <span className="total-item-value" style={{ color: '#10b981', fontSize: '1rem' }}>
                ${formatUsdc(totals ? totals.paidUnits : totalPaidUnits)}
              </span>
            </div>
          </div>

          {!live && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span className="reconcile-pill">
                <CheckCircle2 size={13} />
                Reconciliation: sample data
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
