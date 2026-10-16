import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Header } from './components/Header';
import { WelcomeView } from './components/WelcomeView';
import { LedgerView } from './components/LedgerView';
import { RegistryView } from './components/RegistryView';
import { ReputationView } from './components/ReputationView';
import { TaskView } from './components/TaskView';
import { LiveTesterView } from './components/LiveTesterView';

import { 
  INITIAL_LEDGER, 
  INITIAL_SERVICES, 
  INITIAL_REPUTATION, 
  INITIAL_TASKS 
} from './mockData';
import { LedgerRow, ServiceItem } from './types';
import { formatUsdc } from './utils/format';
import { Layers, Database, Shield, Bot, Play } from 'lucide-react';

type AppRoute = 'welcome' | 'dashboard';
type TabType = 'ledger' | 'registry' | 'reputation' | 'tasks' | 'tester';

export const App: React.FC = () => {
  // Theme state: defaults to 'light' to match the DYP reference aesthetic
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('theme') as 'dark' | 'light') || 'light';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Route & Tab sync with window location hash
  const parseHash = (): { route: AppRoute; tab: TabType } => {
    const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
    if (hash === 'welcome' || hash === '') {
      return { route: 'welcome', tab: 'ledger' };
    }
    if (['ledger', 'registry', 'reputation', 'tasks', 'tester'].includes(hash)) {
      return { route: 'dashboard', tab: hash as TabType };
    }
    if (hash.startsWith('dashboard')) {
      const parts = hash.split('/');
      const subTab = parts[1] as TabType;
      if (['ledger', 'registry', 'reputation', 'tasks', 'tester'].includes(subTab)) {
        return { route: 'dashboard', tab: subTab };
      }
      return { route: 'dashboard', tab: 'ledger' };
    }
    return { route: 'welcome', tab: 'ledger' };
  };

  const [currentRoute, setCurrentRoute] = useState<AppRoute>(() => parseHash().route);
  const [activeTab, setActiveTab] = useState<TabType>(() => parseHash().tab);

  // Sync hash changes from browser history (Back/Forward)
  useEffect(() => {
    const handleHashChange = () => {
      const parsed = parseHash();
      setCurrentRoute(parsed.route);
      setActiveTab(parsed.tab);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Navigation handlers
  const navigateToDashboard = useCallback((targetTab: TabType = 'ledger') => {
    setCurrentRoute('dashboard');
    setActiveTab(targetTab);
    window.location.hash = `#/dashboard/${targetTab}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateToWelcome = useCallback(() => {
    setCurrentRoute('welcome');
    window.location.hash = '#/welcome';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleTabSelect = (tab: TabType) => {
    setActiveTab(tab);
    window.location.hash = `#/dashboard/${tab}`;
  };

  // Application Data States
  const [ledger, setLedger] = useState<LedgerRow[]>(INITIAL_LEDGER);
  const [services] = useState<ServiceItem[]>(INITIAL_SERVICES);
  const [reputations] = useState(INITIAL_REPUTATION);
  const [tasks] = useState(INITIAL_TASKS);
  const [isPolling, setIsPolling] = useState(true);

  // Buyer address from env or default generated address
  const buyerAddress = "0x938D48ab044F3Ad16e52d5E1970CDDf741e91f34";

  // Real-time backend ledger polling check if VITE_API_BASE_URL exists
  useEffect(() => {
    const apiBase = import.meta.env.VITE_API_BASE_URL;
    if (!apiBase) return;

    const fetchLedger = async () => {
      try {
        const res = await fetch(`${apiBase}/ledger`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0) {
            setLedger(data);
          }
        }
      } catch (err) {
        // Fall back quietly to local state
      }
    };

    fetchLedger();
    const interval = setInterval(fetchLedger, 3000);
    return () => clearInterval(interval);
  }, []);

  // Handler for adding new rows from Live Tester or Buyer pings
  const handleNewLedgerRow = (newRow: LedgerRow) => {
    setLedger(prev => [newRow, ...prev]);
  };

  // Metrics calculation
  const totalSettledUsdcUnits = useMemo(() => {
    return ledger.reduce((acc, row) => {
      if (row.status === 'paid' || row.status === 'paid_output_rejected') {
        return acc + BigInt(row.paid_units || '0');
      }
      return acc;
    }, 0n);
  }, [ledger]);

  const successCount = useMemo(() => ledger.filter(r => r.status === 'paid').length, [ledger]);

  // Stage A: Welcome Dashboard
  if (currentRoute === 'welcome') {
    return (
      <WelcomeView
        onStartProject={() => navigateToDashboard('ledger')}
        onNavigateTab={(tab) => navigateToDashboard(tab)}
      />
    );
  }

  // Stage B: Main Cenzo Application Dashboard
  return (
    <div className="app-container">
      <div className="ambient-glow" />

      {/* Header */}
      <Header 
        theme={theme} 
        onToggleTheme={toggleTheme} 
        buyerAddress={buyerAddress} 
        onGoToWelcome={navigateToWelcome}
      />

      {/* Nav Tabs Bar */}
      <nav className="nav-tabs-wrapper" aria-label="Application Sections">
        <button
          id="tab-btn-ledger"
          className={`nav-tab-btn ${activeTab === 'ledger' ? 'active' : ''}`}
          onClick={() => handleTabSelect('ledger')}
          aria-selected={activeTab === 'ledger'}
        >
          <Layers size={16} />
          Payment Ledger
          <span className="tab-badge">{ledger.length}</span>
        </button>

        <button
          id="tab-btn-registry"
          className={`nav-tab-btn ${activeTab === 'registry' ? 'active' : ''}`}
          onClick={() => handleTabSelect('registry')}
          aria-selected={activeTab === 'registry'}
        >
          <Database size={16} />
          Service Registry
          <span className="tab-badge">{services.length}</span>
        </button>

        <button
          id="tab-btn-reputation"
          className={`nav-tab-btn ${activeTab === 'reputation' ? 'active' : ''}`}
          onClick={() => handleTabSelect('reputation')}
          aria-selected={activeTab === 'reputation'}
        >
          <Shield size={16} />
          Reputation Matrix
          <span className="tab-badge">{reputations.length}</span>
        </button>

        <button
          id="tab-btn-tasks"
          className={`nav-tab-btn ${activeTab === 'tasks' ? 'active' : ''}`}
          onClick={() => handleTabSelect('tasks')}
          aria-selected={activeTab === 'tasks'}
        >
          <Bot size={16} />
          Task Inspector
          <span className="tab-badge">{tasks.length}</span>
        </button>

        <button
          id="tab-btn-tester"
          className={`nav-tab-btn ${activeTab === 'tester' ? 'active' : ''}`}
          onClick={() => handleTabSelect('tester')}
          aria-selected={activeTab === 'tester'}
        >
          <Play size={16} />
          Live 402 Testbench
        </button>
      </nav>

      {/* Main Content Area */}
      <main className="main-content">
        {/* Top Telemetry / Key Metric Cards */}
        <section className="stats-grid" aria-label="Key Performance Metrics">
          <div className="stat-card">
            <div className="stat-label">
              <span>Settled Volume (USDC)</span>
              <span className="stat-accent-badge">Base Sepolia</span>
            </div>
            <div className="stat-value stat-val-emerald">
              ${formatUsdc(totalSettledUsdcUnits)}
            </div>
            <div className="stat-sub">
              {totalSettledUsdcUnits.toString()} base units (6 decimals)
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-label">
              <span>Settled Micro-Calls</span>
              <span className="stat-sub-badge">200 OK</span>
            </div>
            <div className="stat-value">
              {successCount} <span style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>/ {ledger.length}</span>
            </div>
            <div className="stat-sub">
              Overall Success: {ledger.length > 0 ? ((successCount / ledger.length) * 100).toFixed(1) : 0}%
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-label">
              <span>Registered Sellers</span>
              <span className="stat-sub-badge">Nodes</span>
            </div>
            <div className="stat-value stat-val-cyan">
              {reputations.length} Sellers
            </div>
            <div className="stat-sub">
              {services.length} Endpoints Active
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-label">
              <span>Security Invariant</span>
              <span className="stat-sub-badge">EIP-3009</span>
            </div>
            <div className="stat-value stat-val-purple">
              Replay Protected
            </div>
            <div className="stat-sub">
              SHA256 Sig Hash + Auth Key Lock
            </div>
          </div>
        </section>

        {/* Tab View Render */}
        {activeTab === 'ledger' && (
          <LedgerView 
            ledger={ledger} 
            onRefresh={() => {
              setIsPolling(true);
            }}
            isPolling={isPolling}
          />
        )}

        {activeTab === 'registry' && (
          <RegistryView 
            services={services}
            onTriggerTest={() => {
              handleTabSelect('tester');
            }}
          />
        )}

        {activeTab === 'reputation' && (
          <ReputationView reputations={reputations} />
        )}

        {activeTab === 'tasks' && (
          <TaskView tasks={tasks} ledger={ledger} />
        )}

        {activeTab === 'tester' && (
          <LiveTesterView 
            services={services} 
            buyerAddress={buyerAddress} 
            onNewLedgerRow={handleNewLedgerRow} 
          />
        )}
      </main>
    </div>
  );
};

export default App;
