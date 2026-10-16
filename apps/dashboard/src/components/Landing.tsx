import React from 'react';
import { ArrowRight, Github, Search, Receipt, PenLine, CheckCircle2, Wallet, ShieldCheck, Repeat, Ban, FileWarning, ExternalLink } from 'lucide-react';
import { INITIAL_LEDGER } from '../mockData';
import { formatUsdc, EXPLORER_TX_BASE } from '../utils/format';

const REPO_URL = 'https://github.com/Pranavms09/Kurukshetra---The-Arena';

const STEPS = [
  { icon: Search, title: 'Discover', body: 'Agent queries the registry for a service, its price and payTo.', code: 'GET /registry' },
  { icon: Receipt, title: 'Quote', body: 'Seller answers 402. Buyer checks price, asset and payTo against its limits.', code: '402 · amount 1000' },
  { icon: PenLine, title: 'Pay', body: 'Buyer signs an EIP-3009 USDC transfer and retries the request.', code: 'PAYMENT-SIGNATURE' },
  { icon: CheckCircle2, title: 'Settle on 2xx', body: 'Only a 2xx response settles. 4xx or 5xx costs nothing.', code: '200 OK · settled' },
];

const GUARANTEES = [
  { icon: Ban, title: 'No charge on seller failure', body: 'Payment settles only after the seller returns 2xx. Errors and timeouts are logged as failed, not charged.', large: true },
  { icon: Wallet, title: 'Hard budget cap', body: 'Budget is reserved synchronously before every payment, so parallel calls can never overspend.', large: true },
  { icon: ShieldCheck, title: 'Price check', body: 'Refuses overpriced quotes, wrong payTo and wrong asset.' },
  { icon: Repeat, title: 'Replay locked', body: 'Signature hash and nonce are claimed before settle.' },
  { icon: FileWarning, title: 'Junk output caught', body: 'Schema mismatch is recorded as paid_output_rejected.' },
];

const SELLER_SNIPPET = `export const ping = (sellerId: string): Service => ({
  id: "ping",
  method: "GET",
  path: "/ping",
  priceUnits: "1000", // 0.001000 USDC
  outputSchema: { /* validated before settle */ },
  handler: async () => ({ pong: true, seller: sellerId }),
});`;

export const Landing: React.FC = () => {
  const preview = INITIAL_LEDGER.slice(0, 5);

  return (
    <div className="landing">
      <nav className="landing-nav">
        <a href="#/" className="brand-section">
          <span className="logo-badge" aria-hidden="true" />
          <span className="brand-title">Cenzo</span>
        </a>
        <div className="landing-nav-links">
          <a href="#/dashboard/registry">Registry</a>
          <a href="#/dashboard/ledger">Ledger</a>
          <a href="#/dashboard/tester">Testbench</a>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
        <div className="landing-nav-right">
          <span className="network-chip"><span className="pulse-dot" />Base Sepolia · testnet</span>
          <a href="#/dashboard" className="btn-primary">Open dashboard</a>
        </div>
      </nav>

      <header className="landing-hero">
        <div className="landing-hero-copy">
          <span className="landing-eyebrow">x402 v2 · USDC · EIP-3009</span>
          <h1 className="landing-h1">Agents that pay per call. <span>Never for failures.</span></h1>
          <p className="landing-lead">
            Cenzo lets AI agents discover paid APIs, check the price, pay in USDC over HTTP 402,
            and settle only when the seller returns a 2xx.
          </p>
          <div className="landing-cta-row">
            <a href="#/dashboard" className="btn-primary">Open dashboard <ArrowRight size={16} /></a>
            <a href="#/dashboard/tester" className="btn-ghost">Run the 402 testbench</a>
          </div>
        </div>

        <div className="landing-terminal" aria-label="Example x402 exchange">
          <div className="landing-terminal-bar"><span /><span /><span /><em>x402 handshake</em></div>
          <pre>
<span className="t-dim">$</span> GET /ping{'\n'}
<span className="t-amber">← 402 Payment Required</span>{'\n'}
<span className="t-dim">  PAYMENT-REQUIRED</span>{'\n'}
{'    '}scheme  exact{'\n'}
{'    '}network eip155:84532{'\n'}
{'    '}amount  1000 <span className="t-dim">($0.001000 USDC)</span>{'\n'}
<span className="t-ok">✓ price 1000 ≤ max 2000</span>{'\n'}
{'\n'}
<span className="t-dim">$</span> GET /ping <span className="t-dim">+ PAYMENT-SIGNATURE</span>{'\n'}
<span className="t-ok">← 200 OK · settled</span>{'\n'}
{'  '}{'{'} "pong": true {'}'}
          </pre>
        </div>
      </header>

      <section className="landing-strip" aria-label="Protocol facts">
        <div><strong>1000</strong><span>base units = $0.001 per call</span></div>
        <div><strong>0</strong><span>charged on seller failure</span></div>
        <div><strong>EIP-3009</strong><span>signed, replay-locked</span></div>
        <div><strong>84532</strong><span>Base Sepolia only</span></div>
      </section>

      <section className="landing-section">
        <span className="landing-eyebrow">How a call settles</span>
        <h2 className="landing-h2">Four steps. One receipt.</h2>
        <ol className="landing-steps">
          {STEPS.map(({ icon: Icon, title, body, code }, i) => (
            <li key={title} className={i === STEPS.length - 1 ? 'is-final' : ''}>
              <div className="landing-step-head">
                <span className="landing-step-num">0{i + 1}</span>
                <Icon size={18} strokeWidth={1.5} />
              </div>
              <h3>{title}</h3>
              <p>{body}</p>
              <code>{code}</code>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing-section">
        <span className="landing-eyebrow">Guarantees</span>
        <h2 className="landing-h2">What the buyer refuses to do.</h2>
        <div className="landing-bento">
          {GUARANTEES.map(({ icon: Icon, title, body, large }) => (
            <div key={title} className={`landing-tile ${large ? 'is-large' : ''}`}>
              <Icon size={20} strokeWidth={1.5} />
              <h3>{title}</h3>
              <p>{body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <div className="landing-section-head">
          <div>
            <span className="landing-eyebrow">Ledger</span>
            <h2 className="landing-h2">Every call leaves a receipt.</h2>
          </div>
          <a href="#/dashboard/ledger" className="btn-ghost">View full ledger <ArrowRight size={14} /></a>
        </div>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr><th>Service</th><th>Seller</th><th>Paid (USDC)</th><th>Status</th><th>Tx</th></tr>
            </thead>
            <tbody>
              {preview.map(row => (
                <tr key={row.id}>
                  <td className="mono-text">{row.service_id}</td>
                  <td className="mono-text">{row.seller_id}</td>
                  <td className="mono-text">${formatUsdc(row.paid_units)}</td>
                  <td><span className={`status-badge ${row.status}`}>{row.status.replace(/_/g, ' ')}</span></td>
                  <td>
                    {row.tx_hash ? (
                      <a className="tx-link" href={`${EXPLORER_TX_BASE}${row.tx_hash}`} target="_blank" rel="noopener noreferrer">
                        {row.tx_hash.slice(0, 8)}…{row.tx_hash.slice(-6)} <ExternalLink size={11} />
                      </a>
                    ) : <span className="mono-text t-dim">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="landing-section landing-sellers">
        <div>
          <span className="landing-eyebrow">For sellers</span>
          <h2 className="landing-h2">Wrap an endpoint. Get paid per request.</h2>
          <p className="landing-lead">
            Declare a price in USDC base units and an output schema. The seller settles only when the handler
            returns 2xx, so failures never charge the buyer.
          </p>
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="btn-ghost"><Github size={15} /> View source</a>
        </div>
        <pre className="landing-code">{SELLER_SNIPPET}</pre>
      </section>

      <footer className="landing-footer">
        <div className="brand-section">
          <span className="logo-badge" aria-hidden="true" />
          <span className="brand-title">Cenzo</span>
        </div>
        <span className="landing-footer-note">Testnet only · Base Sepolia 84532 · No real funds.</span>
      </footer>
    </div>
  );
};
