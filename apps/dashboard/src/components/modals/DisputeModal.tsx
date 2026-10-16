import React, { useState } from 'react';
import { X, Scale, AlertTriangle, CheckCircle, Clock } from 'lucide-react';
import { LedgerRow, DisputeItem } from '../../types';

interface DisputeModalProps {
  isOpen: boolean;
  onClose: () => void;
  ledger: LedgerRow[];
  disputes: DisputeItem[];
  onOpenDispute: (dispute: DisputeItem) => void;
}

export const DisputeModal: React.FC<DisputeModalProps> = ({
  isOpen,
  onClose,
  ledger,
  disputes,
  onOpenDispute
}) => {
  const eligibleRows = ledger.filter(r => r.status === 'paid_output_rejected' || r.status === 'failed_not_charged');
  const [selectedRowId, setSelectedRowId] = useState<string>(eligibleRows[0]?.id?.toString() || '');
  const [reason, setReason] = useState('Response violated listed JSON Schema contract');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const row = ledger.find(r => r.id.toString() === selectedRowId);
    if (!row) return;

    const newDispute: DisputeItem = {
      id: `disp_${Date.now()}`,
      rowId: row.id,
      seller: row.seller_id,
      service: row.service_id,
      amountUnits: row.paid_units || row.listed_units,
      reason,
      status: 'investigating',
      createdAt: new Date().toLocaleTimeString()
    };

    onOpenDispute(newDispute);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '680px' }}>
        <div className="modal-header">
          <div>
            <div className="eyebrow">Stretch Feature 3</div>
            <h3 className="h3" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Scale size={20} color="var(--primary)" />
              Refunds & Autonomous Escrow Disputes
            </h3>
            <div className="sub">
              Challenge non-conforming or corrupted micro-services with automatic cryptographic evidence submission.
            </div>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        <div className="flexcol" style={{ gap: '18px' }}>
          {/* Dispute form */}
          <form onSubmit={handleSubmit} className="item" style={{ background: 'var(--bg-subtle)' }}>
            <div style={{ fontWeight: 700, marginBottom: '12px', fontSize: '15px' }}>
              Open New Dispute on a Failed / Rejected Call
            </div>

            <div className="flexcol" style={{ gap: '12px' }}>
              <div>
                <label htmlFor="dispute-call">Select Ledger Call</label>
                <select 
                  id="dispute-call"
                  className="field" 
                  value={selectedRowId} 
                  onChange={e => setSelectedRowId(e.target.value)}
                  required
                >
                  {eligibleRows.map(row => (
                    <option key={row.id} value={row.id.toString()}>
                      #{row.id} · {row.seller_id} ({row.service_id}) — {row.status.replace(/_/g, ' ')} ({row.paid_units} units)
                    </option>
                  ))}
                  {eligibleRows.length === 0 && (
                    <option value="">No faulted calls in ledger to dispute</option>
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="dispute-reason">Dispute Ground & Evidence</label>
                <input 
                  id="dispute-reason"
                  type="text" 
                  className="field" 
                  value={reason} 
                  onChange={e => setReason(e.target.value)}
                  placeholder="e.g. Output broke schema or response timeout" 
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                <button type="submit" className="btn" disabled={!selectedRowId}>
                  Submit Dispute to Escrow
                </button>
              </div>
            </div>
          </form>

          {/* Active disputes list */}
          <div>
            <div style={{ fontWeight: 700, marginBottom: '10px', fontSize: '14px', color: 'var(--text-sub)' }}>
              Dispute Docket ({disputes.length})
            </div>

            <div className="flexcol" style={{ gap: '10px' }}>
              {disputes.length === 0 ? (
                <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-sub)', fontSize: '13px' }}>
                  No active disputes filed this session.
                </div>
              ) : (
                disputes.map(d => (
                  <div key={d.id} className="item" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className="badge b-rej">Under Arbitration</span>
                        <strong style={{ fontSize: '14px' }}>{d.seller}</strong>
                        <span className="mono" style={{ fontSize: '12px', color: 'var(--text-sub)' }}>{d.service}</span>
                      </div>
                      <div style={{ fontSize: '13px', color: 'var(--text-sub)', marginTop: '4px' }}>
                        {d.reason}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div className="num mono" style={{ fontWeight: 700, color: '#8A1C1C' }}>
                        {d.amountUnits} units
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-sub)', marginTop: '2px' }}>
                        {d.createdAt}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
          <button className="btn2" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};
