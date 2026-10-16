import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { Landing } from './components/Landing';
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

  return hash.startsWith('#/dashboard') ? <App key={hash} /> : <Landing />;
};

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
