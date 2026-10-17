import React from 'react';
import { ArrowRight, Github, Wallet, ShieldCheck, Repeat, Ban, FileWarning, ExternalLink } from 'lucide-react';
import { INITIAL_LEDGER } from '../mockData';
import { formatUsdc, EXPLORER_TX_BASE } from '../utils/format';
import { SpecularButton } from './SpecularButton';

const REPO_URL = 'https://github.com/Pranavms09/Kurukshetra---The-Arena';

const STEPS = [
  { title: 'Discover', tag: 'Registry', body: 'Agent queries the registry.', code: 'GET /registry' },
  { title: 'Quote', tag: 'Challenge', body: 'Seller answers 402 with a price; buyer checks it against its max.', code: '402 · amount 1000' },
  { title: 'Pay', tag: 'EIP-3009', body: 'Buyer signs a USDC transfer authorization and retries.', code: 'PAYMENT-SIGNATURE' },
  { title: 'Settle', tag: 'Finalized', body: 'Only a 2xx response settles.', highlight: 'Failures cost nothing.', code: '200 OK · settled' },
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

const NavLinks = () => (
  <>
    <a href="#/dashboard/registry">Registry</a>
    <a href="#/dashboard/ledger">Ledger</a>
    <a href="#/dashboard/tester">Testbench</a>
  </>
);

// Decorative loop; the poster doubles as the still for reduced-motion users (see CSS).
const BgVideo = ({ className, src, poster }: { className: string; src: string; poster?: string }) => (
  <>
    {poster && <img className={`${className} lp-bg-still`} src={poster} alt="" aria-hidden="true" />}
    <video className={`${className} lp-bg-video`} src={src} poster={poster} autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
  </>
);

const Brand = () => (
  <a href="#/" className="lp-brand">
    <span className="lp-brand-dot" aria-hidden="true" />
    Cenzo
  </a>
);

export const Landing: React.FC = () => {
  const preview = INITIAL_LEDGER.slice(0, 5);

  return (
    <div className="lp">
      {/* §01 Hero: centered-low text over the receipt photograph */}
      <section className="lp-hero">
        <BgVideo className="lp-hero-img" src="/landing/hero.mp4" poster="/landing/hero-receipt.jpg" />
        <div className="lp-hero-shade" aria-hidden="true" />
        <span className="lp-hero-numeral" aria-hidden="true">402</span>

        <nav className="lp-nav">
          <Brand />
          <div className="lp-nav-links"><NavLinks /></div>
          <div className="lp-nav-right">
            <span className="network-chip"><span className="pulse-dot" />Base Sepolia · testnet</span>
            <SpecularButton href="#/dashboard" size="sm" radius={16} tint="#10b981" tintOpacity={0.08} lineColor="#34d399" baseColor="#181c22">
              Open dashboard
            </SpecularButton>
          </div>
        </nav>

        <div className="lp-hero-copy">
          <span className="lp-eyebrow lp-eyebrow-spaced">x402 v2 · USDC · EIP-3009</span>
          <h1 className="lp-h1">Agents pay per call.<br />Never for failures.</h1>
          <p className="lp-hero-sub">Price checked, signed, settled only on 2xx.</p>
          <div className="lp-cta-row">
            <SpecularButton href="#/dashboard" size="lg" radius={24} tint="#ffffff" tintOpacity={0.06} lineColor="#ffffff" baseColor="#334155" glow={1.2}>
              Open dashboard
            </SpecularButton>
            <a href="#/dashboard/tester" className="lp-link">Run the 402 testbench <ArrowRight size={16} /></a>
          </div>
        </div>

        <div className="lp-hero-meta">
          <span>HTTP 402 // RFC 9110</span>
          <span>Base Sepolia · eip155:84532</span>
        </div>
      </section>

      {/* §02 Settlement: offset vertical timeline on a dotted grid */}
      <section className="lp-section lp-dots">
        <div className="lp-wrap lp-settle">
          <div className="lp-settle-copy">
            <span className="lp-tag">§02 — Settlement</span>
            <h2 className="lp-h2">Four steps.<br />One receipt.</h2>
            <p className="lp-body">
              A deterministic sequence built on HTTP 402. The buyer commits funds only after the
              seller delivers a 2xx response.
            </p>
            <div className="lp-failsafe">
              <div><span>Fail-safe guarantee</span><span className="lp-accent">Zero cost on failure</span></div>
              <p>4xx and 5xx responses never settle. Unsettled authorizations expire at validBefore.</p>
            </div>
          </div>

          <ol className="lp-timeline">
            {STEPS.map((s, i) => {
              const last = i === STEPS.length - 1;
              return (
                <li key={s.title} className={last ? 'is-final' : ''}>
                  <span className="lp-node">0{i + 1}</span>
                  <div className="lp-step">
                    <div className="lp-step-text">
                      <h3>{s.title} <span className="lp-step-tag">{s.tag}</span></h3>
                      <p>{s.body} {s.highlight && <span className="lp-accent">{s.highlight}</span>}</p>
                    </div>
                    <code className="lp-chip">{s.code}</code>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* §03 Guarantees: gapless bento */}
      <section className="lp-section lp-surface">
        <div className="lp-wrap">
          <div className="lp-center-head">
            <span className="lp-tag">§03 — Guarantees</span>
            <h2 className="lp-h2">What the buyer refuses to do.</h2>
          </div>
          <div className="lp-bento">
            {GUARANTEES.map(({ icon: Icon, title, body, large }) => (
              <div key={title} className={`lp-tile ${large ? 'is-large' : ''}`}>
                <Icon size={20} strokeWidth={1.5} />
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* §04 Ledger: table left, caption right */}
      <section className="lp-section lp-gradient">
        <div className="lp-wrap lp-ledger">
          <div className="table-container lp-ledger-table">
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
                      ) : <span className="mono-text lp-dim">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="lp-ledger-copy">
            <span className="lp-tag">§04 — Ledger</span>
            <h2 className="lp-h2">Every call leaves a receipt.</h2>
            <p className="lp-body">Each payment links to BaseScan. Refusals and failures are logged with the reason.</p>
            <SpecularButton href="#/dashboard/ledger" size="md" radius={16} tint="#10b981" tintOpacity={0.08} lineColor="#34d399" baseColor="#181c22">
              View live ledger
            </SpecularButton>
            <span className="lp-live"><span className="pulse-dot" />Sample data · Base Sepolia</span>
          </div>
        </div>
      </section>

      {/* §05 Sellers: server-rack photo canvas, text bottom-left, code top-right */}
      <section className="lp-sellers">
        <BgVideo className="lp-sellers-img" src="/landing/sellers.mp4" poster="/landing/sellers-rack.jpg" />
        <div className="lp-sellers-shade" aria-hidden="true" />
        <div className="lp-wrap lp-sellers-inner">
          <div className="lp-code-panel">
            <div className="lp-code-bar"><span /><span /><span /><em>apps/seller/src/services/ping.ts</em></div>
            <pre>{SELLER_SNIPPET}</pre>
          </div>
          <div className="lp-sellers-copy">
            <span className="lp-tag lp-tag-pill"><span className="pulse-dot" />§05 — Sellers</span>
            <h2 className="lp-h2 lp-h2-lg">Wrap an endpoint.<br />Get paid per request.</h2>
            <p className="lp-body">Declare a price in USDC base units and an output schema. Settles only when you return 2xx.</p>
            <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className="lp-link lp-link-accent">Read the seller source <ArrowRight size={16} /></a>
          </div>
        </div>
      </section>

      {/* §06 Closing CTA + footer */}
      <section className="lp-closing lp-dots">
        <BgVideo className="lp-closing-video" src="/landing/closing.mp4" />
        <div className="lp-closing-glow" aria-hidden="true" />
        <span className="lp-tag lp-tag-pill"><span className="pulse-dot" />§06</span>
        <h2 className="lp-h2 lp-h2-xl">Send your agent its first 402.</h2>
        <p className="lp-body">USDC micropayments on Base Sepolia. No charge on failure, a receipt for every call.</p>
        <div className="lp-cta-row">
          <SpecularButton href="#/dashboard" size="lg" radius={24} tint="#ffffff" tintOpacity={0.08} lineColor="#34d399" baseColor="#1e293b" glow={1.2}>
            Open dashboard <ArrowRight size={18} />
          </SpecularButton>
          <SpecularButton href={REPO_URL} target="_blank" rel="noopener noreferrer" size="lg" radius={24} tint="#ffffff" tintOpacity={0.04} lineColor="#ffffff" baseColor="#12151a">
            <Github size={18} /> View on GitHub
          </SpecularButton>
        </div>
      </section>

      <footer className="lp-footer">
        <Brand />
        <div className="lp-nav-links"><NavLinks /></div>
        <span className="lp-footer-note"><span className="pulse-dot" />Testnet only · Base Sepolia 84532 · No real funds.</span>
      </footer>
    </div>
  );
};
