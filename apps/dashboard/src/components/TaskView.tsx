import React, { useState } from 'react';
import { Bot, Sparkles, DollarSign, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { TaskItem, LedgerRow } from '../types';
import { formatUsdc, shortHash, EXPLORER_TX_BASE } from '../utils/format';

interface TaskViewProps {
  tasks: TaskItem[];
  ledger: LedgerRow[];
  onSelectTask?: (taskId: string) => void;
}

export const TaskView: React.FC<TaskViewProps> = ({ tasks, ledger }) => {
  const [selectedTaskId, setSelectedTaskId] = useState<string>(tasks[0]?.id || '');

  const activeTask = tasks.find(t => t.id === selectedTaskId) || tasks[0];
  const relatedLedgerRows = ledger.filter(r => r.task_id === activeTask?.id);

  return (
    <div>
      {/* Task Selector Bar */}
      <div className="filter-bar">
        <div className="filter-group">
          <Bot size={15} style={{ color: 'var(--primary)' }} />
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)' }}>Buyer Task:</span>
          {tasks.map(t => (
            <button
              key={t.id}
              id={`task-btn-${t.id}`}
              onClick={() => setSelectedTaskId(t.id)}
              className="schema-accordion-btn"
              style={{
                backgroundColor: activeTask?.id === t.id ? 'var(--primary)' : 'var(--bg-tertiary)',
                color: activeTask?.id === t.id ? '#ffffff' : 'var(--text-secondary)',
                fontWeight: 600,
              }}
            >
              {t.id}
            </button>
          ))}
        </div>
      </div>

      {activeTask && (
        <div className="task-card">
          <div className="task-header">
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 700 }}>
                  {activeTask.title}
                </h2>
                <span style={{
                  padding: '2px 8px',
                  borderRadius: '999px',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  background: activeTask.status === 'completed' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                  color: activeTask.status === 'completed' ? '#34d399' : '#fbbf24',
                  border: `1px solid ${activeTask.status === 'completed' ? '#10b981' : '#f59e0b'}`
                }}>
                  {activeTask.status.toUpperCase()}
                </span>
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', maxWidth: '850px' }}>
                &ldquo;{activeTask.query}&rdquo;
              </p>
            </div>
          </div>

          {/* Budget Breakdown Chips */}
          <div className="budget-chip-group">
            <div className="budget-chip">
              <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem', textTransform: 'uppercase' }}>
                Allocated Budget
              </span>
              <span className="budget-chip-val" style={{ color: 'var(--text-primary)' }}>
                ${formatUsdc(activeTask.budget_units)} USDC
              </span>
            </div>

            <div className="budget-chip">
              <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem', textTransform: 'uppercase' }}>
                Actual Settled
              </span>
              <span className="budget-chip-val" style={{ color: '#10b981' }}>
                ${formatUsdc(activeTask.spent_units)} USDC
              </span>
            </div>

            <div className="budget-chip">
              <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem', textTransform: 'uppercase' }}>
                Budget Remaining
              </span>
              <span className="budget-chip-val" style={{ color: 'var(--text-primary)' }}>
                ${formatUsdc(activeTask.remaining_units)} USDC
              </span>
            </div>
          </div>

          {/* Associated Ledger Sequence */}
          <div style={{ marginTop: '20px' }}>
            <h3 style={{ fontSize: '0.85rem', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '10px', letterSpacing: '0.05em' }}>
              Autonomous Execution Step Log ({relatedLedgerRows.length} calls)
            </h3>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {relatedLedgerRows.map((row, index) => (
                <div 
                  key={row.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-tertiary)',
                    border: '1px solid var(--border-subtle)',
                    flexWrap: 'wrap',
                    gap: '12px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <span style={{ 
                      width: '24px', 
                      height: '24px', 
                      borderRadius: '50%', 
                      background: 'var(--bg-secondary)', 
                      display: 'flex', 
                      alignItems: 'center', 
                      justifyContent: 'center',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      fontFamily: 'var(--font-mono)'
                    }}>
                      {index + 1}
                    </span>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                        {row.service_id} &rarr; <span style={{ color: 'var(--text-muted)' }}>{row.seller_id}</span>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                        Listed: ${formatUsdc(row.listed_units)} USDC &bull; Latency: {row.latency_ms == null ? '—' : `${row.latency_ms}ms`}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ textAlign: 'right' }}>
                      <span className="mono-text" style={{ fontWeight: 700, color: row.paid_units === '0' ? 'var(--text-muted)' : '#10b981' }}>
                        ${formatUsdc(row.paid_units)} USDC
                      </span>
                      {row.tx_hash && (
                        <div style={{ fontSize: '0.72rem' }}>
                          <a 
                            href={`${EXPLORER_TX_BASE}${row.tx_hash}`} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="tx-link"
                          >
                            {shortHash(row.tx_hash)}
                          </a>
                        </div>
                      )}
                    </div>

                    <div>
                      <span className={`status-badge ${row.status}`}>
                        {row.status === 'paid' ? 'Paid' : row.status}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Final LLM Synthesis / Explanation */}
          <div className="explanation-box">
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--primary)', fontWeight: 700, marginBottom: '4px' }}>
              <Sparkles size={14} />
              Buyer Agent Autonomous Synthesis & Decision Rationalization:
            </div>
            <p>{activeTask.explanation}</p>
          </div>
        </div>
      )}
    </div>
  );
};
