import React from 'react';
import { X, Network, ArrowRight, ShieldCheck, DollarSign, Layers } from 'lucide-react';

interface AgentChainModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AgentChainModal: React.FC<AgentChainModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '780px' }}>
        <div className="modal-header">
          <div>
            <div className="eyebrow">Stretch Feature 1</div>
            <h3 className="h3" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Network size={20} color="var(--primary)" />
              Autonomous Agent Sub-Delegation Chain
            </h3>
            <div className="sub">
              Sellers hire and pay sub-sellers recursively from what they earn, verified by atomic on-chain settlement.
            </div>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        <div className="flexcol" style={{ gap: '20px' }}>
          {/* Chain DAG Graphic */}
          <div style={{ background: 'var(--bg-subtle)', borderRadius: '12px', padding: '20px', border: '1px solid var(--border-color)' }}>
            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-sub)', textTransform: 'uppercase', marginBottom: '14px' }}>
              Active Multi-Tier Execution Graph
            </div>

            <div className="flexcol" style={{ gap: '14px' }}>
              {/* Level 0: Buyer Root */}
              <div className="item" style={{ background: 'var(--bg-card)', borderLeft: '4px solid var(--primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="badge b-cat">Root Buyer</span>
                    <strong style={{ fontSize: '15px' }}>Scout-01 Client Agent</strong>
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--text-sub)', marginTop: '4px' }}>
                    Authorizes 0.050 USDC total budget. Signs EIP-3009 transfer authorizations per sub-task.
                  </div>
                </div>
                <div className="num mono" style={{ fontWeight: 700, fontSize: '15px' }}>
                  Budget: 0.050 USDC
                </div>
              </div>

              {/* Down Arrow */}
              <div style={{ display: 'flex', justifyContent: 'center', color: 'var(--primary)' }}>
                <ArrowRight style={{ transform: 'rotate(90deg)' }} size={20} />
              </div>

              {/* Level 1: Primary Coordinator */}
              <div className="item" style={{ background: 'var(--bg-card)', borderLeft: '4px solid #1D3F8F', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="badge b-cat">Orchestrator</span>
                    <strong style={{ fontSize: '15px' }}>shelf-scraper coordinator</strong>
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--text-sub)', marginTop: '4px' }}>
                    Fetches raw HTML pages 1–4, extracts candidate 5-star books, and sub-contracts FX and translation.
                  </div>
                </div>
                <div className="num mono" style={{ fontWeight: 700, color: '#0A5A3F' }}>
                  Earns: 0.020 USDC
                </div>
              </div>

              {/* Split Branches */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px', marginTop: '4px' }}>
                {/* Branch A: FX Oracle */}
                <div className="item" style={{ background: 'var(--bg-card)', borderLeft: '4px solid #10B981' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge b-paid">Sub-Agent A</span>
                    <span className="num mono" style={{ fontWeight: 700, fontSize: '13px' }}>0.001 USDC</span>
                  </div>
                  <div style={{ fontWeight: 700, marginTop: '8px' }}>fx-rates oracle</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-sub)', marginTop: '2px' }}>
                    Provides GBP→INR spot conversion rate for prices.
                  </div>
                </div>

                {/* Branch B: Hindi Inference */}
                <div className="item" style={{ background: 'var(--bg-card)', borderLeft: '4px solid #8B5CF6' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="badge b-cat">Sub-Agent B</span>
                    <span className="num mono" style={{ fontWeight: 700, fontSize: '13px' }}>0.020 USDC</span>
                  </div>
                  <div style={{ fontWeight: 700, marginTop: '8px' }}>hindi-summary (Gemini)</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-sub)', marginTop: '2px' }}>
                    Translates descriptions and summarizes into Devanagari script.
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Revenue and Gas Settlement */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <div className="item" style={{ fontSize: '13px' }}>
              <div style={{ fontWeight: 700, marginBottom: '4px' }}>🛡️ Trust Minimization</div>
              <p style={{ margin: 0, color: 'var(--text-sub)' }}>
                Each hop verifies the upstream signature before performing the downstream call. No sub-agent can be charged without a validated cryptographic handshake.
              </p>
            </div>
            <div className="item" style={{ fontSize: '13px' }}>
              <div style={{ fontWeight: 700, marginBottom: '4px' }}>⚡ Settlement Guarantee</div>
              <p style={{ margin: 0, color: 'var(--text-sub)' }}>
                Facilitator gasless EIP-3009 relayers ensure all 5 micro-transfers execute on Base Sepolia with sub-second confirmation and zero ETH required from the buyer.
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
          <button className="btn" onClick={onClose}>Close Visualizer</button>
        </div>
      </div>
    </div>
  );
};
