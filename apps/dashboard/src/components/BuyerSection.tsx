import React, { useState } from 'react';
import { Play, Square, Loader2, CheckCircle, AlertTriangle, XCircle, Sparkles } from 'lucide-react';
import { StepItem, LedgerRow } from '../types';
import { formatUsdcClean } from '../utils/format';

interface BuyerSectionProps {
  steps: StepItem[];
  budgetTotalUsdc: number;
  budgetSpentUnits: bigint;
  isRunning: boolean;
  onRunTask: (taskQuery: string, budgetUsdc: number, concurrency: number, approveAbove: number) => void;
  onStopTask: () => void;
}

export const BuyerSection: React.FC<BuyerSectionProps> = ({
  steps,
  budgetTotalUsdc,
  budgetSpentUnits,
  isRunning,
  onRunTask,
  onStopTask
}) => {
  const [taskQuery, setTaskQuery] = useState(
    'From pages 1 to 4 of books.toscrape.com, find the three cheapest 5-star books, give their prices in rupees, and summarise each description in Hindi.'
  );
  const [budgetInput, setBudgetInput] = useState(budgetTotalUsdc.toFixed(3));
  const [maxConcurrency, setMaxConcurrency] = useState('5');
  const [approveAbove, setApproveAbove] = useState('0.020 / call');

  const budgetTotalUnits = BigInt(Math.round((parseFloat(budgetInput) || 0.050) * 1_000_000));
  const spentUsdcFormatted = formatUsdcClean(budgetSpentUnits);
  const totalUsdcFormatted = formatUsdcClean(budgetTotalUnits);

  const percentUsed = budgetTotalUnits > 0n 
    ? Math.min(100, Number((budgetSpentUnits * 100n) / budgetTotalUnits))
    : 0;

  const remainingUnits = budgetTotalUnits >= budgetSpentUnits ? budgetTotalUnits - budgetSpentUnits : 0n;
  const remainingUsdcFormatted = formatUsdcClean(remainingUnits);

  const handleRun = () => {
    const budgetVal = parseFloat(budgetInput) || 0.050;
    const concurrencyVal = parseInt(maxConcurrency, 10) || 5;
    const approveVal = parseFloat(approveAbove.replace(/[^0-9.]/g, '')) || 0.020;
    onRunTask(taskQuery, budgetVal, concurrencyVal, approveVal);
  };

  const getStepStatusBadge = (status?: string) => {
    switch (status) {
      case 'running':
        return <Loader2 size={15} className="pulse-dot" style={{ animation: 'spin 1s linear infinite' }} />;
      case 'refused':
        return <span className="badge b-ref" style={{ fontSize: '11px' }}>Refused</span>;
      case 'rejected':
        return <span className="badge b-rej" style={{ fontSize: '11px' }}>Schema Fail</span>;
      case 'success':
        return <span className="badge b-paid" style={{ fontSize: '11px' }}>Paid</span>;
      default:
        return null;
    }
  };

  return (
    <section id="buyer" className="row">
      {/* Buyer Agent Form Card */}
      <div className="card" style={{ flex: '1 1 420px', minWidth: 0 }}>
        <div className="eyebrow">2 · Buyer agent</div>
        <h2 className="h2">Give it a task and a budget</h2>

        <div className="flexcol" style={{ marginTop: '18px', gap: '14px' }}>
          <div>
            <label htmlFor="task">Task</label>
            <textarea 
              id="task" 
              className="field" 
              rows={4}
              value={taskQuery}
              onChange={e => setTaskQuery(e.target.value)}
              disabled={isRunning}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ flex: '1 1 140px' }}>
              <label htmlFor="bud">Budget (USDC)</label>
              <input 
                id="bud" 
                className="field mono" 
                type="text" 
                value={budgetInput}
                onChange={e => setBudgetInput(e.target.value)}
                disabled={isRunning}
              />
            </div>

            <div style={{ flex: '1 1 140px' }}>
              <label htmlFor="mc">max_concurrency</label>
              <select 
                id="mc" 
                className="field"
                value={maxConcurrency}
                onChange={e => setMaxConcurrency(e.target.value)}
                disabled={isRunning}
              >
                <option value="1">1</option>
                <option value="3">3</option>
                <option value="5">5</option>
                <option value="10">10</option>
              </select>
            </div>

            <div style={{ flex: '1 1 140px' }}>
              <label htmlFor="pol">Approve above</label>
              <input 
                id="pol" 
                className="field mono" 
                type="text" 
                value={approveAbove}
                onChange={e => setApproveAbove(e.target.value)}
                disabled={isRunning}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <button 
              className="btn" 
              type="button" 
              onClick={handleRun}
              disabled={isRunning}
            >
              {isRunning ? (
                <>
                  <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} />
                  Running task...
                </>
              ) : (
                <>
                  <Play size={16} />
                  Run task
                </>
              )}
            </button>

            <button 
              className="btn2" 
              type="button" 
              onClick={onStopTask}
              disabled={!isRunning}
            >
              <Square size={16} />
              Stop
            </button>
          </div>
        </div>

        {/* Budget Progress Meter */}
        <div style={{ marginTop: '22px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px', fontWeight: 700, marginBottom: '6px' }}>
            <span>Budget used</span>
            <span className="num mono">
              {spentUsdcFormatted} / {totalUsdcFormatted}
            </span>
          </div>

          <div className="bar" role="img" aria-label={`${percentUsed} percent of the budget used`}>
            <i 
              className={percentUsed > 90 ? 'warn' : ''} 
              style={{ width: `${percentUsed}%` }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--text-sub)', marginTop: '6px' }}>
            <span>Reserved in flight: {isRunning ? '0.010' : '0.000'}</span>
            <span>Remaining: {remainingUsdcFormatted}</span>
          </div>
        </div>
      </div>

      {/* Agent Explanation Card */}
      <div className="card" style={{ flex: '1.4 1 480px', minWidth: 0 }}>
        <div className="eyebrow">Agent explanation</div>
        <h3 className="h3">What I bought, from whom, why, and what it cost</h3>

        <ol id="steps" className="flexcol" style={{ margin: '16px 0 0', padding: 0, listStyle: 'none' }}>
          {steps.map(st => (
            <li 
              key={st.n} 
              className="item" 
              style={{ 
                display: 'flex', 
                gap: '14px', 
                alignItems: 'flex-start',
                borderLeft: st.status === 'running' ? '3px solid var(--primary)' : undefined,
                background: st.status === 'running' ? 'var(--bg-subtle)' : 'var(--bg-card)'
              }}
            >
              <div className="circle">{st.n}</div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>{st.title}</span>
                  {getStepStatusBadge(st.status)}
                </div>
                <div style={{ color: 'var(--text-sub)', fontSize: '14px', marginTop: '2px' }}>
                  {st.body}
                </div>
              </div>
              <div className="num mono" style={{ marginLeft: 'auto', fontSize: '13px', whiteSpace: 'nowrap' }}>
                {st.cost}
              </div>
            </li>
          ))}
        </ol>

        {/* Result Card */}
        <div style={{ marginTop: '16px', padding: '16px', background: 'var(--bg-subtle)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Sparkles size={16} color="var(--primary)" />
            Result
          </div>
          <div style={{ fontSize: '14px', color: 'var(--text-label)', marginTop: '4px' }}>
            Three cheapest 5-star books found across pages 1–4, prices converted at the GBP→INR rate, and Hindi summaries written in 2 calls. Total spent {spentUsdcFormatted} USDC, {remainingUsdcFormatted} left. One summary per book would have taken 3 calls and gone over budget.
          </div>
        </div>
      </div>
    </section>
  );
};
