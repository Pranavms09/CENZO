import React, { useState } from 'react';
import { Copy, Check, X, Code2 } from 'lucide-react';
import { ServiceItem } from '../../types';

interface SchemaModalProps {
  service: ServiceItem | null;
  onClose: () => void;
}

export const SchemaModal: React.FC<SchemaModalProps> = ({ service, onClose }) => {
  const [copiedType, setCopiedType] = useState<'input' | 'output' | null>(null);

  if (!service) return null;

  const inputJson = JSON.stringify(service.input_schema ?? { type: 'object', properties: {} }, null, 2);
  const outputJson = JSON.stringify(service.output_schema ?? { type: 'object', properties: {} }, null, 2);

  const handleCopy = (text: string, type: 'input' | 'output') => {
    navigator.clipboard.writeText(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2000);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '720px' }}>
        <div className="modal-header">
          <div>
            <div className="eyebrow">JSON Schema Specification</div>
            <h3 className="h3" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Code2 size={20} color="var(--primary)" />
              {service.name}
            </h3>
            <div className="mono" style={{ fontSize: '13px', color: 'var(--text-sub)', marginTop: '2px' }}>
              {service.method} {service.endpoint}
            </div>
          </div>
          <button className="close-btn" onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        <div className="flexcol" style={{ gap: '16px' }}>
          {/* Input Schema */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label style={{ margin: 0 }}>Input Schema (Request payload / query)</label>
              <button 
                className="btn2" 
                style={{ minHeight: '30px', padding: '4px 10px', fontSize: '12px' }}
                onClick={() => handleCopy(inputJson, 'input')}
              >
                {copiedType === 'input' ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
                {copiedType === 'input' ? 'Copied' : 'Copy Input'}
              </button>
            </div>
            <pre className="code mono" style={{ maxHeight: '160px', overflowY: 'auto' }}>
              {inputJson}
            </pre>
          </div>

          {/* Output Schema */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label style={{ margin: 0 }}>Output Schema (Buyer validation contract)</label>
              <button 
                className="btn2" 
                style={{ minHeight: '30px', padding: '4px 10px', fontSize: '12px' }}
                onClick={() => handleCopy(outputJson, 'output')}
              >
                {copiedType === 'output' ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
                {copiedType === 'output' ? 'Copied' : 'Copy Output'}
              </button>
            </div>
            <pre className="code mono" style={{ maxHeight: '180px', overflowY: 'auto' }}>
              {outputJson}
            </pre>
          </div>

          <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-subtle)', border: '1px solid var(--border-color)', fontSize: '13px', color: 'var(--text-sub)' }}>
            <strong>Safety Invariant:</strong> The buyer agent enforces output schema validation before marking a transaction as successful. If the response violates the schema (as with <code>quick-fx</code>), the seller is flagged in the reputation matrix.
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>
          <button className="btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
};
