import { useEffect, useState } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut as fbSignOut, type Auth, type User } from 'firebase/auth';

// Firebase web config is public by design; it still lives in .env so each deploy picks its own project.
const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};

export const FIREBASE_CONFIGURED = Boolean(config.apiKey && config.authDomain && config.projectId);
const auth: Auth | null = FIREBASE_CONFIGURED ? getAuth(initializeApp(config)) : null;

const DEMO_KEY = 'demo-session';
const readDemo = () => { try { return localStorage.getItem(DEMO_KEY) === '1'; } catch { return false; } };
const writeDemo = (on: boolean) => { try { on ? localStorage.setItem(DEMO_KEY, '1') : localStorage.removeItem(DEMO_KEY); } catch { /* storage blocked: demo lasts this page only */ } };

export type Session = { kind: 'google'; user: User } | { kind: 'demo' } | null;

let demo = readDemo();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** Current session; `loading` is true until Firebase reports the persisted user (or immediately false without Firebase). */
export function useSession(): { session: Session; loading: boolean } {
  const [user, setUser] = useState<User | null>(auth?.currentUser ?? null);
  const [loading, setLoading] = useState(Boolean(auth));
  const [, rerender] = useState(0);

  useEffect(() => {
    const l = () => rerender((n) => n + 1);
    listeners.add(l);
    const off = auth ? onAuthStateChanged(auth, (u) => { setUser(u); setLoading(false); }) : undefined;
    return () => { listeners.delete(l); off?.(); };
  }, []);

  const session: Session = user ? { kind: 'google', user } : demo ? { kind: 'demo' } : null;
  return { session, loading };
}

export async function signInWithGoogle(): Promise<void> {
  if (!auth) throw new Error('Google sign-in is not configured (set VITE_FIREBASE_* in apps/dashboard/.env).');
  await signInWithPopup(auth, new GoogleAuthProvider());
  demo = false; writeDemo(false); notify();
}

export function startDemo(): void {
  demo = true; writeDemo(true); notify();
}

export async function signOut(): Promise<void> {
  demo = false; writeDemo(false);
  if (auth) await fbSignOut(auth);
  notify();
}
