import React, { useState } from 'react';
import { X, ShieldAlert, Check } from 'lucide-react';
import { PolicySettings } from '../../types';

interface SpendingPoliciesModalProps {
  isOpen: boolean;
  onClose: () => void;
  policies: PolicySettings;
  onSave: (newPolicies: PolicySettings) => void;
}

export const SpendingPoliciesModal: React.FC<SpendingPoliciesModalProps> = ({
  isOpen,
  onClose,
  policies,
  onSave
}) => {
  const [maxPerCall, setMaxPerCall] = useState(policies.maxPerCallUsdc.toString());
  const [dailyCap, setDailyCap] = useState(policies.dailyCapUsdc.toString());
  const [requireApprovalAbove, setRequireApprovalAbove] = useState(policies.requireApprovalAboveUsdc.toString());
  const [networks, setNetworks] = useState<string[]>(policies.allowedNetworks);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      maxPerCallUsdc: parseFloat(maxPerCall) || 0.020,
      dailyCapUsdc: parseFloat(dailyCap) || 1.000,
      requireApprovalAboveUsdc: parseFloat(requireApprovalAbove) || 0.020,
      allowedNetworks: networks
    });
    onClose();
  };

  const toggleNetwork = (net: string) => {
    setNetworks(prev => 
      prev.includes(net) ? prev.filter(n => n !== net) : [...prev, net]
    );
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '620px' }}>
        <div className="modal-header">
          <div>
            <div className="eyebrow">Stretch Feature 2</div>
            <h3 className="h3" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldAlert size={20} color="var(--primary)" />
              Spending & Governance Policies
            </h3>
            <div className="sub">
              Define strict rules on automatic micro-payments, threshold escalations, and permitted networks.
            </div>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flexcol" style={{ gap: '16px' }}>
          <div>
            <label htmlFor="policy-max-call">Max Price Per Call (USDC)</label>
            <input 
              id="policy-max-call"
              type="number"
              step="0.001"
              min="0.001"
              max="1.0"
              className="field mono"
              value={maxPerCall}
              onChange={e => setMaxPerCall(e.target.value)}
              required
            />
            <div style={{ fontSize: '12px', color: 'var(--text-sub)', marginTop: '4px' }}>
              Hard ceiling. Calls with 402 quotes above this value are rejected immediately by the buyer guard.
            </div>
          </div>

          <div>
            <label htmlFor="policy-approval-thresh">Human Approval Threshold (USDC)</label>
            <input 
              id="policy-approval-thresh"
              type="number"
              step="0.001"
              min="0.001"
              max="1.0"
              className="field mono"
              value={requireApprovalAbove}
              onChange={e => setRequireApprovalAbove(e.target.value)}
              required
            />
            <div style={{ fontSize: '12px', color: 'var(--text-sub)', marginTop: '4px' }}>
              Calls between this amount and the ceiling pause execution and require one-click approval from the operator.
            </div>
          </div>

          <div>
            <label htmlFor="policy-daily-cap">Daily Cumulative Spending Cap (USDC)</label>
            <input 
              id="policy-daily-cap"
              type="number"
              step="0.01"
              min="0.01"
              max="100.0"
              className="field mono"
              value={dailyCap}
              onChange={e => setDailyCap(e.target.value)}
              required
            />
            <div style={{ fontSize: '12px', color: 'var(--text-sub)', marginTop: '4px' }}>
              Total allowable expenditure across all agents in a 24-hour window.
            </div>
          </div>

          <div>
            <label>Permitted Settlement Networks</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
              {[
                { id: 'eip155:84532', name: 'Base Sepolia Testnet (EIP-3009 Native)' },
                { id: 'eip155:421614', name: 'Arbitrum Sepolia Testnet' },
                { id: 'solana:devnet', name: 'Solana Devnet (SPL Transfer Hook)' }
              ].map(net => (
                <label 
                  key={net.id} 
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', fontWeight: 500, cursor: 'pointer' }}
                >
                  <input 
                    type="checkbox" 
                    checked={networks.includes(net.id)}
                    onChange={() => toggleNetwork(net.id)}
                    style={{ width: '16px', height: '16px', accentColor: 'var(--primary)' }}
                  />
                  <span>{net.name}</span>
                  <span className="mono" style={{ fontSize: '11px', color: 'var(--text-sub)' }}>({net.id})</span>
                </label>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '14px' }}>
            <button type="button" className="btn2" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn">
              <Check size={16} />
              Save Policies
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
