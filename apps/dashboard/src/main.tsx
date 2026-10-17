import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { Landing } from './components/Landing';
import { Login } from './components/Login';
import { useSession } from './auth';
import './index.css';

// Hash routes keep static hosting (Cloudflare Pages) free of rewrite rules.
const Root: React.FC = () => {
  const [hash, setHash] = React.useState(window.location.hash);

  React.useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const { session, loading } = useSession();

  if (hash.startsWith('#/login')) return <Login />;
  // shortcut: client-side gate only; the registry/buyer APIs stay open. Add Firebase ID-token checks server-side if data becomes private.
  if (hash.startsWith('#/dashboard')) {
    if (loading) return null;
    return session ? <App key={hash} /> : <Login />;
  }
  return <Landing />;
};

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
