import React from 'react';
import { Sun, Moon, Copy, Check, Radio, ShieldCheck, ExternalLink } from 'lucide-react';
import { shortAddress, EXPLORER_ADDR_BASE } from '../utils/format';

interface HeaderProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  buyerAddress: string;
}

export const Header: React.FC<HeaderProps> = ({ theme, onToggleTheme, buyerAddress }) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(buyerAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <header className="header-wrapper">
      <div className="header-content">
        <div className="brand-section">
          <div className="logo-badge" title="Kurukshetra Arena">
            ⚔️
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h1 className="brand-title">Kurukshetra The Arena</h1>
              <span className="network-chip" title="Active Chain: Base Sepolia Testnet">
                <span className="pulse-dot"></span>
                Base Sepolia (84532)
              </span>
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Autonomous x402 AI Agent Micro-Economy & Verification Ledger
            </div>
          </div>
        </div>

        <div className="header-right">
          <div className="facilitator-indicator" title="Connected to Coinbase x402 Facilitator">
            <Radio size={13} color="#10b981" />
            <span>Facilitator: <strong style={{ color: 'var(--text-primary)' }}>x402.org</strong></span>
          </div>

          <div className="facilitator-indicator" style={{ fontFamily: 'var(--font-mono)' }}>
            <span style={{ color: 'var(--text-muted)' }}>Buyer:</span>
            <a 
              href={`${EXPLORER_ADDR_BASE}${buyerAddress}`} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="tx-link"
              title="View on Base Sepolia Explorer"
            >
              {shortAddress(buyerAddress)}
              <ExternalLink size={11} />
            </a>
            <button 
              id="copy-buyer-btn"
              onClick={handleCopy} 
              className="copy-btn" 
              title="Copy Buyer Address"
              aria-label="Copy Buyer Address"
            >
              {copied ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
            </button>
          </div>

          <button 
            id="theme-toggle-btn"
            onClick={onToggleTheme} 
            className="theme-toggle-btn" 
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
            aria-label="Toggle Theme"
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </div>
      </div>
    </header>
  );
};
