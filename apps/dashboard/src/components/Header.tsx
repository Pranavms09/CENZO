import React, { useState } from 'react';
import { Copy, Check, ExternalLink, Sun, Moon, Radio, Zap } from 'lucide-react';
import { shortAddress, EXPLORER_ADDR_BASE } from '../utils/format';

interface HeaderProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  buyerAddress: string;
  onOpenTester?: () => void;
  activeNetwork?: string;
  onOpenNetworks?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  theme,
  onToggleTheme,
  buyerAddress,
  onOpenTester,
  activeNetwork = 'Base Sepolia · testnet',
  onOpenNetworks
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(buyerAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      {/* Banner */}
      <div className="banner">
        <span className="live-pill">Live</span>
        <span>Interactive Mode: All 402 features, safety guards, dynamic pipeline simulation &amp; ledger export are working.</span>
      </div>

      <header>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div className="logo-402" aria-hidden="true" title="x402 Protocol">
            402
          </div>
          <div>
            <div style={{ fontSize: '22px', fontWeight: 700, letterSpacing: '-0.01em' }}>
              Pay-per-call Agent Economy
            </div>
            <div style={{ fontSize: '13px', color: 'var(--text-sub)' }}>
              Agents hire agents. Settled per request in USDC.
            </div>
          </div>
        </div>

        <nav>
          <a href="#registry">Registry</a>
          <a href="#buyer">Buyer agent</a>
          <a href="#safety">Payment safety</a>
          <a href="#ledger">Ledger</a>
          <a href="#reputation">Reputation</a>
          <a href="#flow">402 flow</a>
          <a href="#stretch">Stretch</a>
          {onOpenTester && (
            <button 
              onClick={onOpenTester}
              className="btn2"
              style={{
                minHeight: '32px',
                padding: '4px 12px',
                fontSize: '13px',
                color: 'var(--primary)',
                borderColor: 'var(--primary)',
                cursor: 'pointer'
              }}
            >
              <Zap size={14} />
              402 Testbench
            </button>
          )}
        </nav>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <button 
            onClick={onOpenNetworks}
            className="badge b-cat" 
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '6px', 
              cursor: 'pointer',
              border: 'none',
              fontFamily: 'inherit',
              padding: '6px 12px'
            }}
            title="Click to view network settlement options"
          >
            <span className="pulse-dot"></span>
            <span>{activeNetwork}</span>
          </button>

          <div 
            className="mono" 
            style={{ 
              fontSize: '13px', 
              background: 'var(--bg-card)', 
              border: '1px solid var(--border-color)', 
              borderRadius: '10px', 
              padding: '6px 10px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <span style={{ color: 'var(--text-sub)' }}>Buyer wallet</span>
            <a 
              href={`${EXPLORER_ADDR_BASE}${buyerAddress}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontWeight: 600, color: 'var(--text-main)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              title="View on Base Sepolia block explorer"
            >
              {shortAddress(buyerAddress)}
              <ExternalLink size={12} color="var(--text-sub)" />
            </a>
            <button
              onClick={handleCopy}
              className="btn2"
              style={{ minHeight: '26px', padding: '2px 6px', border: 'none', background: 'transparent', cursor: 'pointer' }}
              title="Copy buyer address"
              aria-label="Copy buyer address"
            >
              {copied ? <Check size={13} color="#10B981" /> : <Copy size={13} color="var(--text-sub)" />}
            </button>
          </div>

          <button
            onClick={onToggleTheme}
            className="btn2"
            style={{ minHeight: '36px', width: '36px', padding: 0 }}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun size={17} color="#FBBF24" /> : <Moon size={17} />}
          </button>
        </div>
      </header>
    </>
  );
};
