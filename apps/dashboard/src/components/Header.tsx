import React, { useState } from 'react';
import { Copy, Check, ExternalLink, Sun, Moon, Zap, ArrowLeft, Bot } from 'lucide-react';
import { shortAddress, EXPLORER_ADDR_BASE } from '../utils/format';

interface HeaderProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  buyerAddress: string;
  onOpenTester?: () => void;
  activeNetwork?: string;
  onOpenNetworks?: () => void;
  onBackToWelcome?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  theme,
  onToggleTheme,
  buyerAddress,
  onOpenTester,
  activeNetwork = 'Base Sepolia · testnet',
  onOpenNetworks,
  onBackToWelcome
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(buyerAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="app-header-wrapper">
      {/* Top Banner */}
      <div className="app-banner">
        <span className="live-pill">Live Environment</span>
        <span>Interactive Mode: All 402 protocol features, safety guards, dynamic pipeline simulation &amp; ledger telemetry active.</span>
      </div>

      <header className="app-header">
        {/* Brand identity */}
        <div 
          className="app-brand-area" 
          onClick={onBackToWelcome}
          title={onBackToWelcome ? "Return to 3D Robot Welcome Page" : "Cenzo Platform"}
        >
          <div className="logo-cenzo" aria-hidden="true">
            C
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="app-title">CENZO</span>
              <span className="welcome-status-pill" style={{ padding: '2px 8px', fontSize: '11px' }}>
                <span className="status-dot-pulse"></span>
                Active
              </span>
            </div>
            <div className="app-subtitle">
              <span>Autonomous Agent Economy</span>
              <span>·</span>
              <span style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}>x402 Settled</span>
            </div>
          </div>
        </div>

        {/* Section anchor navigation */}
        <nav className="app-nav" aria-label="Section Navigation">
          {onBackToWelcome && (
            <button 
              type="button"
              onClick={onBackToWelcome}
              className="nav-tab"
              style={{
                color: 'var(--text-primary)',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-color)',
                marginRight: '6px'
              }}
              title="Return to 3D Robot Showcase"
            >
              <ArrowLeft size={13} />
              <span>3D Showcase</span>
            </button>
          )}
          <a href="#registry" className="nav-tab">Registry</a>
          <a href="#buyer" className="nav-tab">Buyer Agent</a>
          <a href="#safety" className="nav-tab">Safety</a>
          <a href="#ledger" className="nav-tab">Ledger</a>
          <a href="#reputation" className="nav-tab">Reputation</a>
          <a href="#flow" className="nav-tab">402 Flow</a>
          <a href="#stretch" className="nav-tab">Governance</a>
          
          {onOpenTester && (
            <button 
              onClick={onOpenTester}
              className="nav-tab"
              style={{
                color: 'var(--text-primary)',
                background: 'var(--accent-cyan-subtle)',
                border: '1px solid var(--accent-cyan-border)',
                fontWeight: 700
              }}
              title="Open Live 402 Protocol Testbench"
            >
              <Zap size={13} color="var(--accent-cyan)" />
              <span>Testbench</span>
            </button>
          )}
        </nav>

        {/* Action Controls */}
        <div className="header-actions">
          {/* Network Selector Pill */}
          <button 
            onClick={onOpenNetworks}
            className="badge b-cat" 
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              gap: '6px', 
              cursor: 'pointer',
              padding: '6px 12px',
              borderRadius: 'var(--radius-pill)',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              fontFamily: 'inherit'
            }}
            title="Click to switch settlement network"
          >
            <span className="pulse-dot"></span>
            <span>{activeNetwork}</span>
          </button>

          {/* Buyer Wallet Address */}
          <div 
            className="mono" 
            style={{ 
              fontSize: '12.5px', 
              background: 'var(--bg-card)', 
              border: '1px solid var(--border-color)', 
              borderRadius: 'var(--radius-pill)', 
              padding: '5px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: 'var(--shadow-card)'
            }}
          >
            <span style={{ color: 'var(--text-secondary)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Wallet</span>
            <a 
              href={`${EXPLORER_ADDR_BASE}${buyerAddress}`}
              target="_blank"
              rel="noopener noreferrer"
              style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              title="View buyer wallet on Base Sepolia block explorer"
            >
              {shortAddress(buyerAddress)}
              <ExternalLink size={12} color="var(--text-muted)" />
            </a>
            <button
              onClick={handleCopy}
              className="btn2"
              style={{ minHeight: '24px', width: '24px', padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
              title="Copy buyer address"
              aria-label="Copy buyer address"
            >
              {copied ? <Check size={13} color="#10B981" /> : <Copy size={13} color="var(--text-muted)" />}
            </button>
          </div>

          {/* Dark/Light Mode Switcher */}
          <button
            onClick={onToggleTheme}
            className="btn2"
            style={{ minHeight: '36px', width: '36px', padding: 0, borderRadius: '50%' }}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? <Sun size={16} color="#FBBF24" /> : <Moon size={16} />}
          </button>
        </div>
      </header>
    </div>
  );
};
