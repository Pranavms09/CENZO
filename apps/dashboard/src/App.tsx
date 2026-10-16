import React, { useState, useEffect, useMemo } from 'react';
import { Sidebar, NavItem } from './components/Sidebar';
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
import { Database, Shield, Bot, Play, Layers } from 'lucide-react';

type Tab = 'ledger' | 'registry' | 'reputation' | 'tasks' | 'tester';

const PAGE_COPY: Record<Tab, { title: string; subtitle: string }> = {
  ledger: { title: 'Payment Ledger', subtitle: 'Every x402 call the buyer agent made. Settled only on 2xx.' },
  registry: { title: 'Service Registry', subtitle: 'Paid endpoints agents can discover. Price, asset and payTo are verified before every payment.' },
  reputation: { title: 'Seller Reputation', subtitle: 'Computed from the ledger. Buyers route around sellers who fail, overcharge or return junk.' },
  tasks: { title: 'Task Inspector', subtitle: 'What the buyer agent was asked, what it spent, and why.' },
  tester: { title: '402 Simulator', subtitle: 'Step through the x402 handshake. Simulation only: no payment, nothing on-chain.' },
};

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

  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const tab = window.location.hash.split('/')[2];
    return tab && tab in PAGE_COPY ? (tab as Tab) : 'ledger';
  });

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

  const navItems: NavItem<Tab>[] = [
    { id: 'ledger', label: 'Payment Ledger', icon: Layers, count: ledger.length },
    { id: 'registry', label: 'Service Registry', icon: Database, count: services.length },
    { id: 'reputation', label: 'Reputation', icon: Shield, count: reputations.length },
    { id: 'tasks', label: 'Task Inspector', icon: Bot, count: tasks.length },
    { id: 'tester', label: '402 Simulator', icon: Play },
  ];

  return (
    <div className="app-container">
      <Sidebar
        items={navItems}
        active={activeTab}
        onSelect={(tab) => {
          setActiveTab(tab);
          // replaceState fires no hashchange, so App keeps its in-memory ledger.
          window.history.replaceState(null, '', `#/dashboard/${tab}`);
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
        buyerAddress={buyerAddress}
      />

      <main className="main-content">
        <header className="page-header">
          <h1 className="page-title">{PAGE_COPY[activeTab].title}</h1>
          <p className="page-subtitle">{PAGE_COPY[activeTab].subtitle}</p>
        </header>

        {activeTab === 'ledger' && (
        <section className="stats-grid" aria-label="Key Performance Metrics">
          <div className="stat-card">
            <div className="stat-label">
              <span>Settled volume</span>
              <span>USDC</span>
            </div>
            <div className="stat-value accent">
              ${formatUsdc(totalSettledUsdcUnits)}
            </div>
            <div className="stat-sub">
              {totalSettledUsdcUnits.toString()} base units
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-label">
              <span>Settled calls</span>
              <span>2xx</span>
            </div>
            <div className="stat-value">
              {successCount} <span className="stat-value-dim">/ {ledger.length}</span>
            </div>
            <div className="stat-sub">
              {ledger.length > 0 ? ((successCount / ledger.length) * 100).toFixed(1) : 0}% success
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-label">
              <span>Sellers</span>
              <span>Registry</span>
            </div>
            <div className="stat-value">
              {reputations.length} <span className="stat-value-dim">/ {services.length} endpoints</span>
            </div>
            <div className="stat-sub">
              Price + payTo verified per call
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-label">
              <span>Replay protection</span>
              <span>EIP-3009</span>
            </div>
            <div className="stat-value stat-value-sm">
              Locked
            </div>
            <div className="stat-sub">
              Sig hash + nonce claimed
            </div>
          </div>
        </section>
        )}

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
