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

const units = (v: unknown) => (/^\d+$/.test(String(v)) ? String(v) : '0');

// Registry GET /ledger entry (apps/registry/src/index.ts) -> UI row. Base units stay integer strings.
// The registry has no seller or run id, so those show as '—'; service_name is the readable service label.
function toLedgerRow(e: any): LedgerRow {
  return {
    id: e.id,
    created_at: e.created_at,
    task_id: e.task_id ?? e.run_id ?? '—',
    buyer: e.buyer ?? '',
    seller_id: e.seller_id ?? '—',
    service_id: e.service_name ?? e.service_id ?? '—',
    listed_units: units(e.listed_units ?? e.listed_price),
    paid_units: units(e.paid_units ?? e.amount_paid),
    tx_hash: e.tx_hash || null,
    status: e.status,
    reason: e.reason ?? null,
    latency_ms: Number(e.latency_ms ?? 0),
  };
}

const DataChip: React.FC<{ live: boolean; empty?: boolean }> = ({ live, empty }) => (
  <span className={`status-badge ${live ? 'paid' : 'paid_output_rejected'}`}>
    {live ? (empty ? 'Live data, no payments yet' : 'Live data') : 'Sample data'}
  </span>
);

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

  // 'live' once the registry answered; on a later failed poll the last live rows stay.
  const [dataSource, setDataSource] = useState<'live' | 'sample'>('sample');

  // Real-time backend ledger polling check if VITE_API_BASE_URL exists
  useEffect(() => {
    const apiBase = import.meta.env.VITE_API_BASE_URL;
    if (!apiBase) return;

    const fetchLedger = async () => {
      try {
        const res = await fetch(`${apiBase}/ledger?limit=100`);
        if (res.ok) {
          const data = await res.json();
          const entries = Array.isArray(data) ? data : data?.entries;
          if (Array.isArray(entries)) {
            setLedger(entries.map(toLedgerRow));
            setDataSource('live');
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <h1 className="page-title">{PAGE_COPY[activeTab].title}</h1>
            {activeTab === 'ledger' && <DataChip live={dataSource === 'live'} empty={ledger.length === 0} />}
            {(activeTab === 'registry' || activeTab === 'reputation' || activeTab === 'tasks') && <DataChip live={false} />}
          </div>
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
