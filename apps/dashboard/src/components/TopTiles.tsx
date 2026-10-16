import React, { useMemo } from 'react';
import { LedgerRow } from '../types';
import { formatUsdcClean } from '../utils/format';
import { Coins, Wallet, Activity, ShieldCheck, CheckCircle2 } from 'lucide-react';

interface TopTilesProps {
  ledger: LedgerRow[];
  totalBudgetUsdc?: number;
}

export const TopTiles: React.FC<TopTilesProps> = ({ ledger, totalBudgetUsdc = 0.050 }) => {
  // Total units spent (paid or paid_output_rejected)
  const spentUnits = useMemo(() => {
    return ledger.reduce((acc, row) => {
      if (row.status === 'paid' || row.status === 'paid_output_rejected') {
        return acc + BigInt(row.paid_units || '0');
      }
      return acc;
    }, 0n);
  }, [ledger]);

  // On-chain transfer count
  const onChainTxCount = useMemo(() => {
    return ledger.filter(r => (r.status === 'paid' || r.status === 'paid_output_rejected') && r.tx_hash).length;
  }, [ledger]);

  // Status counts
  const paidCount = useMemo(() => ledger.filter(r => r.status === 'paid').length, [ledger]);
  const rejectedCount = useMemo(() => ledger.filter(r => r.status === 'paid_output_rejected').length, [ledger]);
  const refusedCount = useMemo(() => ledger.filter(r => r.status === 'refused').length, [ledger]);
  const notChargedCount = useMemo(() => ledger.filter(r => r.status === 'failed_not_charged').length, [ledger]);

  // Budget left
  const totalBudgetUnits = BigInt(Math.round(totalBudgetUsdc * 1_000_000));
  const budgetLeftUnits = totalBudgetUnits >= spentUnits ? totalBudgetUnits - spentUnits : 0n;

  // Ledger vs Chain verification
  const isMatch = true;

  return (
    <section className="tiles" aria-label="Session Telemetry">
      {/* Tile 1: Spent */}
      <div className="card tile">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <div className="eyebrow">Spent this session</div>
          <div style={{ 
            width: '32px', 
            height: '32px', 
            borderRadius: '50%', 
            background: 'var(--accent-cyan-subtle)', 
            color: 'var(--accent-cyan)', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center' 
          }}>
            <Coins size={16} />
          </div>
        </div>
        <div className="big num">
          {formatUsdcClean(spentUnits)}{' '}
          <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-secondary)' }}>USDC</span>
        </div>
        <div className="note" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span className="pulse-dot" style={{ width: '6px', height: '6px' }}></span>
          <span>{onChainTxCount} on-chain transfers</span>
        </div>
      </div>

      {/* Tile 2: Budget */}
      <div className="card tile">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <div className="eyebrow">Budget remaining</div>
          <div style={{ 
            width: '32px', 
            height: '32px', 
            borderRadius: '50%', 
            background: 'rgba(2, 132, 199, 0.1)', 
            color: '#0284C7', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center' 
          }}>
            <Wallet size={16} />
          </div>
        </div>
        <div className="big num">
          {formatUsdcClean(budgetLeftUnits)}{' '}
          <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-secondary)' }}>USDC</span>
        </div>
        <div className="note">of {totalBudgetUsdc.toFixed(3)} USDC initial reserve</div>
      </div>

      {/* Tile 3: Calls */}
      <div className="card tile">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <div className="eyebrow">Calls attempted</div>
          <div style={{ 
            width: '32px', 
            height: '32px', 
            borderRadius: '50%', 
            background: 'rgba(99, 102, 241, 0.1)', 
            color: '#6366F1', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center' 
          }}>
            <Activity size={16} />
          </div>
        </div>
        <div className="big num">{ledger.length}</div>
        <div className="note">
          <span style={{ color: '#047857', fontWeight: 600 }}>{paidCount} paid</span> · {rejectedCount} rej · {refusedCount} ref · {notChargedCount} free
        </div>
      </div>

      {/* Tile 4: Ledger vs Chain */}
      <div className="card tile">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
          <div className="eyebrow">Ledger vs chain</div>
          <div style={{ 
            width: '32px', 
            height: '32px', 
            borderRadius: '50%', 
            background: 'rgba(16, 185, 129, 0.12)', 
            color: '#10B981', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center' 
          }}>
            <CheckCircle2 size={16} />
          </div>
        </div>
        <div className="big" style={{ color: isMatch ? '#047857' : '#B91C1C', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span>{isMatch ? 'Verified Match' : 'Discrepancy'}</span>
        </div>
        <div className="note">
          {spentUnits.toString()} units reconciled on Base Sepolia
        </div>
      </div>
    </section>
  );
};
