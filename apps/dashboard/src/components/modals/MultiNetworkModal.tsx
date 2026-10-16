import React from 'react';
import { X, Layers, Check, Zap, Globe, Coins } from 'lucide-react';

interface MultiNetworkModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentNetwork: string;
  onSelectNetwork: (networkId: string) => void;
}

export const MultiNetworkModal: React.FC<MultiNetworkModalProps> = ({
  isOpen,
  onClose,
  currentNetwork,
  onSelectNetwork
}) => {
  if (!isOpen) return null;

  const networks = [
    {
      id: 'eip155:84532',
      name: 'Base Sepolia',
      type: 'Ethereum L2 (OP Stack)',
      token: 'USDC (EIP-3009 transferWithAuthorization)',
      avgFeeUsdc: '$0.00004',
      latency: '~850 ms',
      status: 'Active · Primary',
      recommended: true,
      contract: '0x036CbD53842c5426634e7929541eC2318f3dCF7e'
    },
    {
      id: 'solana:devnet',
      name: 'Solana Devnet',
      type: 'High-Throughput L1',
      token: 'USDC (SPL Token-2022 Transfer Hook)',
      avgFeeUsdc: '$0.00001',
      latency: '~420 ms',
      status: 'Available',
      recommended: false,
      contract: '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'
    },
    {
      id: 'eip155:421614',
      name: 'Arbitrum Sepolia',
      type: 'Ethereum L2 (Nitro Rollup)',
      token: 'USDC (EIP-2612 Permit + Direct)',
      avgFeeUsdc: '$0.00008',
      latency: '~920 ms',
      status: 'Available',
      recommended: false,
      contract: '0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d'
    }
  ];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '740px' }}>
        <div className="modal-header">
          <div>
            <div className="eyebrow">Stretch Feature 4</div>
            <h3 className="h3" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Globe size={20} color="var(--primary)" />
              Multi-Network Settlement & Fee Benchmark
            </h3>
            <div className="sub">
              Compare on-chain settlement costs, cryptographic signature schemes, and finality latencies.
            </div>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        <div className="flexcol" style={{ gap: '14px' }}>
          {networks.map(net => {
            const isCurrent = currentNetwork === net.id;
            return (
              <div 
                key={net.id}
                className="item"
                style={{
                  border: isCurrent ? '2px solid var(--primary)' : '1px solid var(--border-color)',
                  background: isCurrent ? 'var(--bg-subtle)' : 'var(--bg-card)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '14px'
                }}
              >
                <div style={{ flex: '1 1 300px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: '16px' }}>{net.name}</strong>
                    <span className="badge b-cat">{net.type}</span>
                    {isCurrent && <span className="badge b-paid">Connected</span>}
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--text-sub)', marginTop: '4px' }}>
                    Scheme: {net.token}
                  </div>
                  <div className="mono" style={{ fontSize: '12px', color: 'var(--text-sub)', marginTop: '4px' }}>
                    Contract: {net.contract}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-sub)', textTransform: 'uppercase' }}>Gas Fee</div>
                    <div className="num mono" style={{ fontWeight: 700, color: 'var(--primary)' }}>{net.avgFeeUsdc}</div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '11px', color: 'var(--text-sub)', textTransform: 'uppercase' }}>Finality</div>
                    <div className="num mono" style={{ fontWeight: 700 }}>{net.latency}</div>
                  </div>

                  <button 
                    className={isCurrent ? "btn2" : "btn"}
                    style={{ minHeight: '38px', padding: '6px 14px', fontSize: '13px' }}
                    onClick={() => onSelectNetwork(net.id)}
                    disabled={isCurrent}
                  >
                    {isCurrent ? <Check size={14} color="#10B981" /> : null}
                    {isCurrent ? 'Active' : 'Select'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', fontSize: '13px', color: 'var(--text-sub)' }}>
          <strong>Cross-Chain x402 Support:</strong> The buyer client signs EIP-712 transfer authorizations on EVM chains, while utilizing Ed25519 instructions on Solana. All settle natively in USDC with zero bridge slippage.
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
          <button className="btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
};
