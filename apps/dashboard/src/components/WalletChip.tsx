import React from 'react';
import { RefreshCw, ExternalLink } from 'lucide-react';
import { useWalletBalance } from '../hooks/useWalletBalance';
import { formatUsdc, shortAddress, EXPLORER_ADDR_BASE } from '../utils/format';

export const WalletChip: React.FC<{ address: string | null }> = ({ address }) => {
  const { balance, delta, refresh, loading, error, updatedAt } = useWalletBalance(address);

  if (!address) return <span className="wallet-chip wallet-chip-muted">Wallet unknown</span>;

  const sign = delta !== null && delta < 0n ? '-' : '+';
  const abs = delta !== null && delta < 0n ? -delta : delta;

  return (
    <span className="wallet-chip" title={updatedAt ? `updated ${updatedAt.toLocaleTimeString()}` : undefined}>
      <span className="wallet-label">Wallet</span>
      <a href={`${EXPLORER_ADDR_BASE}${address}`} target="_blank" rel="noopener noreferrer" className="tx-link">
        {shortAddress(address)} <ExternalLink size={11} />
      </a>
      <span aria-hidden="true">·</span>
      {error && balance === null
        ? <span className="wallet-error">balance unavailable</span>
        : <span className="mono-text">{balance === null ? '…' : `${formatUsdc(balance)} USDC`}</span>}
      {abs !== null && (
        <span className={`mono-text ${sign === '-' ? 'wallet-delta-neg' : 'wallet-delta-pos'}`}>{sign}{formatUsdc(abs)}</span>
      )}
      <button
        type="button"
        className="copy-btn"
        onClick={refresh}
        disabled={loading}
        aria-label={error ? 'Retry balance' : 'Refresh balance'}
        title={error ? `Retry (${error})` : 'Refresh balance'}
      >
        <RefreshCw size={13} className={loading ? 'spin' : undefined} />
      </button>
    </span>
  );
};
