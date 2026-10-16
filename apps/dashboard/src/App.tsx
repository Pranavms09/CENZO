import React, { useState, useEffect, useMemo } from 'react';
import { 
  Header 
} from './components/Header';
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
import { BookOpen, Database, Shield, Bot, Play, Layers } from 'lucide-react';

export const App: React.FC = () => {
  // Theme state
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('theme') as 'dark' | 'light') || 'dark';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Active Tab: 'ledger' | 'registry' | 'reputation' | 'tasks' | 'tester'
  const [activeTab, setActiveTab] = useState<'ledger' | 'registry' | 'reputation' | 'tasks' | 'tester'>('ledger');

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

  return (
    <div className="app-container">
      <div className="ambient-glow" />

      {/* Header */}
      <Header 
        theme={theme} 
        onToggleTheme={toggleTheme} 
        buyerAddress={buyerAddress} 
      />

      {/* Nav Tabs Bar */}
      <div className="nav-tabs-wrapper">
        <button
          id="tab-btn-ledger"
          className={`nav-tab-btn ${activeTab === 'ledger' ? 'active' : ''}`}
          onClick={() => setActiveTab('ledger')}
        >
          <Layers size={16} />
          Payment Ledger
          <span className="tab-badge">{ledger.length}</span>
        </button>

        <button
          id="tab-btn-registry"
          className={`nav-tab-btn ${activeTab === 'registry' ? 'active' : ''}`}
          onClick={() => setActiveTab('registry')}
        >
          <Database size={16} />
          Service Registry
          <span className="tab-badge">{services.length}</span>
        </button>

        <button
          id="tab-btn-reputation"
          className={`nav-tab-btn ${activeTab === 'reputation' ? 'active' : ''}`}
          onClick={() => setActiveTab('reputation')}
        >
          <Shield size={16} />
          Reputation Matrix
          <span className="tab-badge">{reputations.length}</span>
        </button>

        <button
          id="tab-btn-tasks"
          className={`nav-tab-btn ${activeTab === 'tasks' ? 'active' : ''}`}
          onClick={() => setActiveTab('tasks')}
        >
          <Bot size={16} />
          Task Inspector
          <span className="tab-badge">{tasks.length}</span>
        </button>

        <button
          id="tab-btn-tester"
          className={`nav-tab-btn ${activeTab === 'tester' ? 'active' : ''}`}
          onClick={() => setActiveTab('tester')}
        >
          <Play size={16} />
          Live 402 Testbench
        </button>
      </div>

      {/* Main Content Area */}
      <main className="main-content">
        {/* Top Telemetry / Key Metric Cards */}
        <section className="stats-grid" aria-label="Key Performance Metrics">
          <div className="stat-card">
            <div className="stat-label">
              <span>Settled Volume (USDC)</span>
              <span style={{ color: '#10b981' }}>Base Sepolia</span>
            </div>
            <div className="stat-value" style={{ color: '#10b981' }}>
              ${formatUsdc(totalSettledUsdcUnits)}
            </div>
            <div className="stat-sub">
              {totalSettledUsdcUnits.toString()} base units (6 decimals)
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-label">
              <span>Settled Micro-Calls</span>
              <span>200 OK</span>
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
              <span>Nodes</span>
            </div>
            <div className="stat-value" style={{ color: '#38bdf8' }}>
              {reputations.length} Sellers
            </div>
            <div className="stat-sub">
              {services.length} Endpoints Active
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-label">
              <span>Security Invariant</span>
              <span>EIP-3009</span>
            </div>
            <div className="stat-value" style={{ fontSize: '1.25rem', color: '#a855f7', marginTop: '4px' }}>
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
              // Simulated fresh poll
              setIsPolling(true);
            }}
            isPolling={isPolling}
          />
        )}

        {activeTab === 'registry' && (
          <RegistryView 
            services={services}
            onTriggerTest={(service) => {
              setActiveTab('tester');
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
