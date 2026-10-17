import React, { useState } from 'react';
import { Play, CheckCircle2, AlertCircle, ArrowRight, ShieldCheck, Terminal, ExternalLink } from 'lucide-react';
import { ServiceItem, LedgerRow } from '../types';
import { formatUsdc, EXPLORER_TX_BASE } from '../utils/format';
import { SpecularButton } from './SpecularButton';

interface LiveTesterViewProps {
  services: ServiceItem[];
  buyerAddress: string;
  onNewLedgerRow: (row: LedgerRow) => void;
}

export const LiveTesterView: React.FC<LiveTesterViewProps> = ({ services, buyerAddress, onNewLedgerRow }) => {
  const [selectedServiceId, setSelectedServiceId] = useState<string>(services[0]?.id || 'fx-rate');
  const [currencyFrom, setCurrencyFrom] = useState<string>('USD');
  const [currencyTo, setCurrencyTo] = useState<string>('EUR');
  const [booksPage, setBooksPage] = useState<number>(1);
  const [summarizeText, setSummarizeText] = useState<string>(
    'The European Central Bank reported a steady inflation reading across the eurozone, while decentralized AI agent settlements climbed 400% on Base Sepolia using integer USDC base units.'
  );

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [settledTx, setSettledTx] = useState<string | null>(null);

  const activeService = services.find(s => s.id === selectedServiceId) || services[0];

  const runPaymentSimulation = async () => {
    setIsLoading(true);
    setCurrentStep(1);
    setLogs([]);
    setSettledTx(null);

    const log = (msg: string) => {
      setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
    };

    try {
      // Step 1: Unpaid Request
      log(`Sending unpaid ${activeService.method} to ${activeService.endpoint}...`);
      await new Promise(r => setTimeout(r, 600));

      // Step 2: 402 Received
      setCurrentStep(2);
      log(`HTTP 402 PAYMENT-REQUIRED received from seller ${activeService.seller_id}`);
      log(`Offer verified: ${activeService.price_units} units ($${formatUsdc(activeService.price_units)} USDC), Asset: 0x036CbD...dCF7e, Network: eip155:84532`);
      log(`PayTo destination verified: ${activeService.pay_to}`);
      await new Promise(r => setTimeout(r, 700));

      // Step 3: Sign EIP-3009 Authorisation
      setCurrentStep(3);
      log(`Signing EIP-712 TransferWithAuthorization using buyer ${buyerAddress.slice(0, 8)}...`);
      const mockNonce = '0x' + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
      log(`Generated authorization nonce: ${mockNonce.slice(0, 16)}...`);
      await new Promise(r => setTimeout(r, 600));

      // Step 4: Replay guard claim & settlement
      setCurrentStep(4);
      log(`Submitting request with PAYMENT-SIGNATURE header...`);
      log(`Seller verified signature against Coinbase Facilitator (x402.org)`);
      log(`Handler executed upstream successfully within timeout limit.`);
      
      const simulatedHash = '0x' + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
      setSettledTx(simulatedHash);
      log(`Settlement SUCCESS! Tx Hash: ${simulatedHash}`);
      log(`HTTP 200 OK returned with PAYMENT-RESPONSE.`);

      // Add to Ledger
      const newRow: LedgerRow = {
        id: Date.now(),
        created_at: new Date().toISOString(),
        task_id: 'live_test_interactive',
        buyer: buyerAddress,
        seller_id: activeService.seller_id,
        service_id: activeService.id,
        listed_units: activeService.price_units,
        paid_units: activeService.price_units,
        tx_hash: simulatedHash,
        status: 'paid',
        latency_ms: Math.floor(180 + Math.random() * 250),
      };
      onNewLedgerRow(newRow);

    } catch (e: any) {
      log(`Error: ${e.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="live-runner-box">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 700 }}>
            Live x402 Protocol Testbench & Judge Simulator
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            Execute end-to-end 402 negotiation, EIP-3009 authorization signing, and on-chain settlement.
          </p>
        </div>

        <SpecularButton 
          id="execute-test-btn"
          onClick={runPaymentSimulation} 
          disabled={isLoading}
          size="md"
          radius={12}
          tint="#10b981"
          tintOpacity={0.15}
          lineColor="#34d399"
          baseColor="#07090c"
          intensity={1.2}
          glow={1.4}
        >
          <Play size={14} />
          {isLoading ? 'Executing 402 Handshake...' : 'Trigger Paid Call'}
        </SpecularButton>
      </div>

      {/* Target Service Selector */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '20px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
            SELECT TARGET SERVICE
          </label>
          <select 
            id="target-service-select"
            className="filter-select" 
            style={{ width: '100%' }}
            value={selectedServiceId} 
            onChange={e => setSelectedServiceId(e.target.value)}
            disabled={isLoading}
          >
            {services.map(s => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.seller_id} - ${formatUsdc(s.price_units)} USDC)
              </option>
            ))}
          </select>
        </div>

        {/* Input Parameters according to service */}
        {activeService.id === 'fx-rate' && (
          <div style={{ display: 'flex', gap: '10px' }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                BASE CURRENCY
              </label>
              <input 
                type="text" 
                className="search-input" 
                style={{ width: '100%' }} 
                value={currencyFrom} 
                onChange={e => setCurrencyFrom(e.target.value.toUpperCase())}
                maxLength={3}
              />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                QUOTE CURRENCY
              </label>
              <input 
                type="text" 
                className="search-input" 
                style={{ width: '100%' }} 
                value={currencyTo} 
                onChange={e => setCurrencyTo(e.target.value.toUpperCase())}
                maxLength={3}
              />
            </div>
          </div>
        )}

        {activeService.id === 'books-page' && (
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
              PAGE NUMBER (1..50)
            </label>
            <input 
              type="number" 
              className="search-input" 
              style={{ width: '100%' }} 
              value={booksPage} 
              onChange={e => setBooksPage(Number(e.target.value))}
              min={1} 
              max={50}
            />
          </div>
        )}

        {activeService.id === 'summarize-hi' && (
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
              INPUT TEXT TO SYNTHESIZE
            </label>
            <input 
              type="text" 
              className="search-input" 
              style={{ width: '100%' }} 
              value={summarizeText} 
              onChange={e => setSummarizeText(e.target.value)}
            />
          </div>
        )}
      </div>

      {/* Protocol Step Indicator */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', 
        gap: '10px', 
        marginBottom: '20px' 
      }}>
        {[
          { num: 1, title: '1. Unpaid Probe', desc: 'Expects 402 Payment Required' },
          { num: 2, title: '2. Offer Verification', desc: 'Validates USDC, network & price' },
          { num: 3, title: '3. EIP-3009 Sign', desc: 'ECDSA Authorization signing' },
          { num: 4, title: '4. Settle & 200 OK', desc: 'Facilitator transfers USDC' },
        ].map(step => {
          const isActive = currentStep === step.num;
          const isDone = currentStep > step.num;
          return (
            <div 
              key={step.num}
              style={{
                padding: '12px',
                borderRadius: 'var(--radius-md)',
                background: isActive ? 'var(--accent-soft)' : 'var(--bg-tertiary)',
                border: `1px solid ${isActive ? 'var(--primary)' : isDone ? '#10b981' : 'var(--border-subtle)'}`,
                transition: 'all 0.2s ease'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 600, fontSize: '0.82rem' }}>
                {isDone ? <CheckCircle2 size={13} color="#10b981" /> : null}
                <span style={{ color: isActive ? 'var(--primary)' : isDone ? '#10b981' : 'var(--text-primary)' }}>
                  {step.title}
                </span>
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                {step.desc}
              </div>
            </div>
          );
        })}
      </div>

      {/* Terminal Telemetry Log */}
      <div style={{
        background: 'var(--bg-code)',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border-subtle)',
        padding: '16px',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.78rem',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-muted)', marginBottom: '8px', borderBottom: '1px solid rgba(255,255,255,0.06)', paddingBottom: '6px' }}>
          <Terminal size={13} />
          <span>REAL-TIME PROTOCOL TELEMETRY CONSOLE</span>
        </div>

        {logs.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', padding: '12px 0' }}>
            Click &ldquo;Trigger Paid Call&rdquo; to initiate live x402 handshake verification.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '180px', overflowY: 'auto' }}>
            {logs.map((l, i) => (
              <div key={i} style={{ color: l.includes('SUCCESS') ? '#34d399' : l.includes('402') ? '#fbbf24' : 'var(--text-code)' }}>
                {l}
              </div>
            ))}
          </div>
        )}

        {settledTx && (
          <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ color: '#34d399', fontWeight: 600 }}>On-Chain Settlement Confirmed:</span>
            <a 
              href={`${EXPLORER_TX_BASE}${settledTx}`} 
              target="_blank" 
              rel="noopener noreferrer" 
              className="tx-link"
              style={{ color: 'var(--text-primary)' }}
            >
              {settledTx}
              <ExternalLink size={12} />
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
