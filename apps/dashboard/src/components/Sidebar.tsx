import React from 'react';
import { Sun, Moon, Copy, Check, ExternalLink, LogOut, LucideIcon } from 'lucide-react';
import { shortAddress, EXPLORER_ADDR_BASE } from '../utils/format';
import { signOut, useSession } from '../auth';

const SessionRow = () => {
  const { session } = useSession();
  if (!session) return null;
  const label = session.kind === 'demo' ? 'Demo mode' : session.user.email ?? session.user.displayName ?? 'Signed in';
  return (
    <div className="wallet-row" title={label}>
      <span className="wallet-label">{session.kind === 'demo' ? 'Session' : 'User'}</span>
      <span className="session-label">{label}</span>
      <button
        id="sign-out-btn"
        onClick={async () => { await signOut(); window.location.hash = '#/'; }}
        className="copy-btn"
        title="Sign out"
        aria-label="Sign out"
      >
        <LogOut size={12} />
      </button>
    </div>
  );
};

export interface NavItem<T extends string> {
  id: T;
  label: string;
  icon: LucideIcon;
  count?: number;
}

interface SidebarProps<T extends string> {
  items: NavItem<T>[];
  active: T;
  onSelect: (id: T) => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  buyerAddress: string;
}

export function Sidebar<T extends string>({ items, active, onSelect, theme, onToggleTheme, buyerAddress }: SidebarProps<T>) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(buyerAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <aside className="sidebar">
      <a href="#/" className="brand-section" title="Back to home">
        <div className="logo-badge" aria-hidden="true" />
        <span className="brand-title">Cenzo</span>
      </a>

      <nav className="sidebar-nav" aria-label="Dashboard sections">
        {items.map(({ id, label, icon: Icon, count }) => (
          <button
            key={id}
            id={`tab-btn-${id}`}
            className={`nav-tab-btn ${active === id ? 'active' : ''}`}
            aria-current={active === id ? 'page' : undefined}
            onClick={() => onSelect(id)}
          >
            <Icon size={16} strokeWidth={1.5} />
            <span className="nav-label">{label}</span>
            {count !== undefined && <span className="tab-badge">{count}</span>}
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="wallet-row" title="Buyer wallet">
          <span className="wallet-label">Buyer</span>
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
            {copied ? <Check size={12} color="var(--accent)" /> : <Copy size={12} />}
          </button>
        </div>
        <SessionRow />
        <div className="sidebar-footer-row">
          <span className="network-chip" title="Active Chain: Base Sepolia Testnet · Facilitator x402.org">
            <span className="pulse-dot"></span>
            Base Sepolia · 84532
          </span>
          <button
            id="theme-toggle-btn"
            onClick={onToggleTheme}
            className="theme-toggle-btn"
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
            aria-label="Toggle Theme"
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </div>
    </aside>
  );
}
