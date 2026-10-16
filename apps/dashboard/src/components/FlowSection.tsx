import React, { useState } from 'react';
import { FlowStep, ServiceItem } from '../types';
import { formatUsdc, shortAddress, formatUsdcClean } from '../utils/format';
import { Zap, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';

interface FlowSectionProps {
  flowSteps: FlowStep[];
  services: ServiceItem[];
  onTriggerTest?: (service: ServiceItem) => void;
}

export const FlowSection: React.FC<FlowSectionProps> = ({
  flowSteps,
  services,
  onTriggerTest
}) => {
  const [selectedServiceId, setSelectedServiceId] = useState<string>(services[0]?.id || 'shelf-scraper');
  const [simulatedStatus, setSimulatedStatus] = useState<string | null>(null);

  const selectedService = services.find(s => s.id === selectedServiceId) || services[0];
  const isCheapScraper = selectedService?.id === 'cheap-scraper';

  // Base64 sample header
  const sampleHeaderBase64 = 'eyJ4NDAyVmVyc2lvbiI6MiwiZXhhY3QiOnsic2NoZW1lIjoiZXhhY3QiLCJuZXR3b3JrIjoiZWlwMTU1Ojg0NTMyIn19';

  const handleSimulate = () => {
    setSimulatedStatus('Verifying EIP-712 exact scheme and authorization nonce...');
    setTimeout(() => {
      setSimulatedStatus('Handshake 200 OK — Authorized & Validated on Base Sepolia!');
      setTimeout(() => setSimulatedStatus(null), 3500);
    }, 1000);
  };

  return (
    <section id="flow" className="row">
      {/* Left Card: How a paid call works */}
      <div className="card" style={{ flex: '1 1 440px', minWidth: 0 }}>
        <div className="eyebrow">How a paid call works</div>
        <h2 className="h2">x402 v2 flow</h2>

        <ol id="flowList" className="flexcol" style={{ margin: '16px 0 0', padding: 0, listStyle: 'none', gap: '10px' }}>
          {flowSteps.map(f => (
            <li key={f.n} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <div 
                style={{ 
                  flex: 'none', 
                  width: '28px', 
                  height: '28px', 
                  borderRadius: '8px', 
                  background: 'var(--accent-blue-bg)', 
                  color: 'var(--accent-blue)', 
                  fontWeight: 700, 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  fontSize: '13px' 
                }}
              >
                {f.n}
              </div>
              <div>
                <div style={{ fontWeight: 700 }}>{f.who}</div>
                <div style={{ fontSize: '14px', color: 'var(--text-sub)' }}>{f.what}</div>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* Right Card: Seller side decoded 402 */}
      <div className="card" style={{ flex: '1 1 440px', minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
          <div>
            <div className="eyebrow">Seller side</div>
            <h3 className="h3">Decoded 402 inspection</h3>
          </div>

          {/* Service Selector */}
          <select 
            className="field"
            style={{ width: 'auto', minHeight: '36px', padding: '4px 10px', fontSize: '13px', fontWeight: 600 }}
            value={selectedServiceId}
            onChange={e => setSelectedServiceId(e.target.value)}
          >
            {services.map(s => (
              <option key={s.id} value={s.id}>
                {s.name} ({formatUsdcClean(s.price_units)} USDC)
              </option>
            ))}
          </select>
        </div>

        {/* Code block */}
        <pre className="code mono">
{`HTTP/1.1 402 Payment Required
PAYMENT-REQUIRED: ${sampleHeaderBase64.slice(0, 32)}...

scheme    exact
network   ${selectedService?.network || 'eip155:84532'}
amount    ${isCheapScraper ? '20000  (0.020 USDC)  [MISMATCH]' : `${selectedService?.price_units || '5000'}   (${formatUsdcClean(selectedService?.price_units || '5000')} USDC)`}
asset     ${selectedService?.asset || '0x036CbD53842c5426634e7929541eC2318f3dCF7e'}
payTo     ${shortAddress(selectedService?.pay_to || '0x1111111111111111111111111111111111111111')}
timeout   60 s`}
        </pre>

        {/* Verification Check Badges */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '14px' }}>
          {isCheapScraper ? (
            <span className="badge b-ref" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <AlertTriangle size={12} />
              Amount mismatch: 402 asked 0.020 vs 0.002
            </span>
          ) : (
            <span className="badge b-paid" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <CheckCircle2 size={12} />
              Amount matches listing
            </span>
          )}

          <span className="badge b-paid" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <CheckCircle2 size={12} />
            payTo matches
          </span>

          <span className="badge b-paid" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <CheckCircle2 size={12} />
            Token and network match
          </span>
        </div>

        {/* Interactive Simulation Button */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', gap: '10px' }}>
          <button className="btn" type="button" onClick={handleSimulate}>
            <Zap size={15} />
            Simulate 402 Handshake
          </button>

          {onTriggerTest && selectedService && (
            <button 
              className="btn2" 
              type="button" 
              onClick={() => onTriggerTest(selectedService)}
              title="Open full interactive testbench"
            >
              Open in Testbench
            </button>
          )}
        </div>

        {simulatedStatus && (
          <div style={{ marginTop: '12px', padding: '10px 14px', borderRadius: '8px', background: 'var(--badge-paid-bg)', color: 'var(--badge-paid-text)', fontSize: '13px', fontWeight: 600 }}>
            {simulatedStatus}
          </div>
        )}
      </div>
    </section>
  );
};
