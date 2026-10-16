import React from 'react';
import { GuardItem } from '../types';
import { ShieldCheck, AlertCircle, Lock, Database, FileCheck } from 'lucide-react';

interface SafetySectionProps {
  guards: GuardItem[];
}

export const SafetySection: React.FC<SafetySectionProps> = ({ guards }) => {
  const getGuardIcon = (id: string) => {
    switch (id) {
      case 'budget':
        return <ShieldCheck size={18} color="var(--primary)" />;
      case 'price-check':
        return <AlertCircle size={18} color="#8A1C1C" />;
      case 'replay':
        return <Lock size={18} color="var(--primary)" />;
      case 'no-service':
        return <Database size={18} color="#4A566E" />;
      case 'schema-check':
        return <FileCheck size={18} color="#B26A00" />;
      default:
        return <ShieldCheck size={18} color="var(--primary)" />;
    }
  };

  return (
    <section id="safety" className="card">
      <div className="eyebrow">3 · Payment safety</div>
      <h2 className="h2">Five guards on every paid call</h2>
      <p className="sub">
        Each guard shows what it checked on the last run. Cryptographically verified before and after each on-chain transfer.
      </p>

      <div id="guards" style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginTop: '18px' }}>
        {guards.map(g => (
          <div 
            key={g.id} 
            style={{ 
              flex: '1 1 230px', 
              border: '1px solid var(--border-color)', 
              borderRadius: '12px', 
              padding: '18px', 
              display: 'flex', 
              flexDirection: 'column', 
              gap: '8px',
              background: 'var(--bg-card)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', alignItems: 'center' }}>
              <div style={{ fontWeight: 700, fontSize: '16px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                {getGuardIcon(g.id)}
                <span>{g.name}</span>
              </div>
              <span className={`badge ${g.cls}`}>
                {g.state}
              </span>
            </div>

            <div style={{ fontSize: '14px', color: 'var(--text-label)', flex: 1 }}>
              {g.rule}
            </div>

            <div className="mono" style={{ fontSize: '12px', color: 'var(--text-sub)', borderTop: '1px dashed var(--border-color)', paddingTop: '8px' }}>
              {g.last}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
