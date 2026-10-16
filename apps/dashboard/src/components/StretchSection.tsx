import React, { useState } from 'react';
import { StretchFeature } from '../types';
import { AlertCircle, CheckCircle2, XCircle } from 'lucide-react';

interface StretchSectionProps {
  stretchFeatures: StretchFeature[];
  onOpenChain: () => void;
  onOpenPolicies: () => void;
  onOpenDisputes: () => void;
  onOpenNetworks: () => void;
  onApproveOverLimit: () => void;
  onDenyOverLimit: () => void;
}

export const StretchSection: React.FC<StretchSectionProps> = ({
  stretchFeatures,
  onOpenChain,
  onOpenPolicies,
  onOpenDisputes,
  onOpenNetworks,
  onApproveOverLimit,
  onDenyOverLimit
}) => {
  const [approvalDecision, setApprovalDecision] = useState<'pending' | 'approved' | 'denied'>('pending');

  const handleActionClick = (id: string) => {
    switch (id) {
      case 'chain':
        onOpenChain();
        break;
      case 'policies':
        onOpenPolicies();
        break;
      case 'disputes':
        onOpenDisputes();
        break;
      case 'networks':
        onOpenNetworks();
        break;
      default:
        break;
    }
  };

  const handleApprove = () => {
    setApprovalDecision('approved');
    onApproveOverLimit();
  };

  const handleDeny = () => {
    setApprovalDecision('denied');
    onDenyOverLimit();
  };

  return (
    <section id="stretch" className="card">
      <div className="eyebrow">Extra credit</div>
      <h2 className="h2">Stretch features</h2>

      <div id="stretchList" style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginTop: '18px' }}>
        {stretchFeatures.map(x => (
          <div 
            key={x.id} 
            style={{ 
              flex: '1 1 260px', 
              border: '1px solid var(--border-color)', 
              borderRadius: '12px', 
              padding: '18px', 
              display: 'flex', 
              flexDirection: 'column', 
              gap: '10px',
              background: 'var(--bg-card)'
            }}
          >
            <div style={{ fontWeight: 700, fontSize: '16px' }}>{x.name}</div>
            <div style={{ fontSize: '14px', color: 'var(--text-label)' }}>{x.body}</div>
            <div style={{ marginTop: 'auto', paddingTop: '8px' }}>
              <button 
                className="btn2" 
                type="button" 
                onClick={() => handleActionClick(x.id)}
                style={{ width: '100%' }}
              >
                {x.action}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Human-in-the-loop Approval Banner */}
      <div 
        style={{ 
          marginTop: '22px', 
          padding: '16px 18px', 
          borderRadius: '12px', 
          background: approvalDecision === 'approved' 
            ? 'var(--badge-paid-bg)' 
            : approvalDecision === 'denied' 
            ? 'var(--badge-fail-bg)' 
            : 'var(--bg-subtle)', 
          border: '1px solid var(--border-color)',
          display: 'flex', 
          flexWrap: 'wrap', 
          gap: '12px', 
          justifyContent: 'space-between', 
          alignItems: 'center' 
        }}
      >
        <div>
          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
            {approvalDecision === 'approved' && <CheckCircle2 size={16} color="#10B981" />}
            {approvalDecision === 'denied' && <XCircle size={16} color="#8A1C1C" />}
            {approvalDecision === 'pending' && <AlertCircle size={16} color="#B26A00" />}
            <span>
              {approvalDecision === 'approved' 
                ? 'Payment Approved by Operator' 
                : approvalDecision === 'denied' 
                ? 'Payment Denied by Operator' 
                : 'Approval needed'}
            </span>
          </div>

          <div style={{ fontSize: '14px', color: 'var(--text-label)', marginTop: '2px' }}>
            {approvalDecision === 'approved' && '0.025 USDC transfer authorization signed and committed to Base Sepolia.'}
            {approvalDecision === 'denied' && '0.025 USDC call refused. Policy limit enforced; zero funds deducted.'}
            {approvalDecision === 'pending' && 'hindi-summary asked 0.025 USDC, above your 0.020 per-call limit.'}
          </div>
        </div>

        {approvalDecision === 'pending' ? (
          <div style={{ display: 'flex', gap: '10px' }}>
            <button className="btn" type="button" onClick={handleApprove}>
              Approve
            </button>
            <button className="btn2" type="button" onClick={handleDeny}>
              Deny
            </button>
          </div>
        ) : (
          <button 
            className="btn2" 
            style={{ fontSize: '12px', minHeight: '32px', padding: '4px 10px' }} 
            onClick={() => setApprovalDecision('pending')}
          >
            Reset test alert
          </button>
        )}
      </div>
    </section>
  );
};
