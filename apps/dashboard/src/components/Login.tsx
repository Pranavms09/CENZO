import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { FIREBASE_CONFIGURED, signInWithGoogle, startDemo } from '../auth';

// After sign-in, go where the visitor was headed (a guarded #/dashboard/... link), else the dashboard.
const target = () => (window.location.hash.startsWith('#/dashboard') ? window.location.hash : '#/dashboard');
const go = () => { window.location.hash = target(); };

const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

export const Login: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const google = async () => {
    setBusy(true); setError(null);
    try { await signInWithGoogle(); go(); }
    catch (e) {
      const code = (e as { code?: string }).code;
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') setError((e as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <div className="lp login">
      <a href="#/" className="lp-brand login-brand"><span className="lp-brand-dot" aria-hidden="true" />Cenzo</a>
      <main className="login-card">
        <span className="lp-eyebrow">Base Sepolia · testnet</span>
        <h1 className="login-title">Sign in</h1>
        <p className="login-sub">Open the dashboard to browse sellers, run paid tasks and audit the ledger.</p>

        <button type="button" className="login-google" onClick={google} disabled={busy || !FIREBASE_CONFIGURED}>
          <GoogleMark />{busy ? 'Signing in…' : 'Continue with Google'}
        </button>
        {!FIREBASE_CONFIGURED && <p className="login-note">Google sign-in is off: set <code>VITE_FIREBASE_*</code> in <code>apps/dashboard/.env</code>.</p>}
        {error && <p className="login-error" role="alert">{error}</p>}

        <div className="login-divider"><span>or</span></div>

        <button type="button" className="lp-btn-outline login-demo" onClick={() => { startDemo(); go(); }}>
          Continue in demo mode <ArrowRight size={16} />
        </button>
        <p className="login-note">Demo mode skips sign-in. Same testnet dashboard, no account needed.</p>
      </main>
    </div>
  );
};
