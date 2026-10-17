import React, { useState, useEffect, useMemo } from 'react';
import { Sidebar, NavItem } from './components/Sidebar';
import { LedgerView } from './components/LedgerView';
import { RegistryView } from './components/RegistryView';
import { ReputationView } from './components/ReputationView';
import { TaskView } from './components/TaskView';
import { LiveTesterView } from './components/LiveTesterView';
import { RunTaskView } from './components/RunTaskView';
import { WorkflowView } from './components/WorkflowView';
import { WalletChip } from './components/WalletChip';
import { SHOW_SIMULATOR, BUYER_ADDRESS_FALLBACK, RUN_FINISHED_EVENT } from './config';

import { 
  INITIAL_LEDGER, 
  INITIAL_SERVICES, 
  INITIAL_REPUTATION, 
  INITIAL_TASKS 
} from './mockData';
import { LedgerRow, ServiceItem } from './types';
import { formatUsdc } from './utils/format';
import { Database, Shield, Bot, Play, Layers, Rocket, Workflow } from 'lucide-react';

type Tab = 'workflow' | 'run' | 'ledger' | 'registry' | 'reputation' | 'tasks' | 'tester';

const PAGE_COPY: Record<Tab, { title: string; subtitle: string }> = {
  workflow: { title: 'Workflow', subtitle: 'Inputs, agents found, the buyer\'s pick, and every real payment as it happens.' },
  run: { title: 'Quick Run', subtitle: 'Start a real budgeted task on the buyer agent and watch each paid call settle.' },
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
    // Registry sends NULL latency as 0 (Number(r.latency_ms ?? 0)); no real call takes 0 ms, so 0 = unknown.
    latency_ms: e.latency_ms == null || Number(e.latency_ms) === 0 ? null : Number(e.latency_ms),
  };
}

// Registry GET /ledger/summary (apps/registry/src/index.ts): all-time totals, units as integer strings.
interface LedgerSummary {
  total_calls: number;
  total_paid_units: string;
  by_status: Record<string, { count: number; units: string }>;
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
    return tab && tab in PAGE_COPY && (SHOW_SIMULATOR || tab !== 'tester') ? (tab as Tab) : 'workflow';
  });

  // Application Data States
  const [ledger, setLedger] = useState<LedgerRow[]>(INITIAL_LEDGER);
  const [services, setServices] = useState<ServiceItem[]>(INITIAL_SERVICES);
  const [reputations] = useState(INITIAL_REPUTATION);
  const [tasks] = useState(INITIAL_TASKS);
  const [isPolling, setIsPolling] = useState(true);

  // 'live' once the registry answered; on a later failed poll the last live rows stay.
  const [dataSource, setDataSource] = useState<'live' | 'sample'>('sample');
  const [summary, setSummary] = useState<LedgerSummary | null>(null);
  const live = dataSource === 'live';

  // Buyer address: most frequent buyer in live rows, else VITE_BUYER_ADDRESS
  const liveBuyer = useMemo(() => {
    const counts = new Map<string, number>();
    if (live) for (const r of ledger) if (r.buyer) counts.set(r.buyer, (counts.get(r.buyer) ?? 0) + 1);
    let best: string | null = null;
    let max = 0;
    for (const [addr, n] of counts) if (n > max) [best, max] = [addr, n];
    return best;
  }, [live, ledger]);
  const walletAddress = liveBuyer ?? BUYER_ADDRESS_FALLBACK ?? null;
  const buyerAddress = walletAddress ?? "0x938D48ab044F3Ad16e52d5E1970CDDf741e91f34"; // sidebar: sample default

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
            // Summary failure only drops back to row-based tiles.
            try {
              const sres = await fetch(`${apiBase}/ledger/summary`);
              const s = sres.ok ? await sres.json() : null;
              setSummary(s && /^\d+$/.test(String(s.total_paid_units)) && Number.isInteger(s.total_calls) ? s : null);
            } catch {
              setSummary(null);
            }
          }
        }
      } catch (err) {
        // Fall back quietly to local state
      }
    };

    fetchLedger();
    const interval = setInterval(fetchLedger, 3000);
    window.addEventListener(RUN_FINISHED_EVENT, fetchLedger);
    return () => {
      clearInterval(interval);
      window.removeEventListener(RUN_FINISHED_EVENT, fetchLedger);
    };
  }, []);

  // Live registry listings; the sample list stays if the registry is down or empty.
  useEffect(() => {
    const apiBase = import.meta.env.VITE_API_BASE_URL;
    if (!apiBase) return;
    fetch(`${apiBase}/services`)
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        const rows = Array.isArray(data?.services) ? data.services : [];
        if (rows.length) setServices(rows.map((r: any): ServiceItem => ({
          id: r.id, seller_id: r.category, name: r.name, description: r.description ?? '', category: r.category,
          endpoint: r.endpoint_url, method: r.method, price_units: String(r.price_units), network: r.network,
          asset: r.asset, pay_to: r.pay_to, input_schema: r.input_schema, output_schema: r.output_schema,
        })));
      })
      .catch(() => {});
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

  // KPI sources: all-time summary when live and available, else the loaded rows.
  const fromSummary = live && summary !== null;
  const kpiSettledUnits = fromSummary ? BigInt(summary.total_paid_units) : totalSettledUsdcUnits;
  const kpiPaidCount = fromSummary ? summary.by_status.paid?.count ?? 0 : successCount;
  const kpiTotalCalls = fromSummary ? summary.total_calls : ledger.length;
  const includesRejected = fromSummary
    ? (summary.by_status.paid_output_rejected?.count ?? 0) > 0
    : ledger.some(r => r.status === 'paid_output_rejected');
  const servicesSeen = useMemo(() => new Set(ledger.map(r => r.service_id)).size, [ledger]);

  const navItems: NavItem<Tab>[] = [
    { id: 'workflow', label: 'Workflow', icon: Workflow },
    { id: 'run', label: 'Quick Run', icon: Rocket },
    { id: 'ledger', label: 'Payment Ledger', icon: Layers, count: fromSummary ? summary.total_calls : ledger.length },
    { id: 'registry', label: 'Service Registry', icon: Database, count: services.length },
    { id: 'reputation', label: 'Reputation', icon: Shield, count: reputations.length },
    { id: 'tasks', label: 'Task Inspector', icon: Bot, count: tasks.length },
    ...(SHOW_SIMULATOR ? [{ id: 'tester' as const, label: '402 Simulator', icon: Play }] : []),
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
            <WalletChip address={walletAddress} />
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
              ${formatUsdc(kpiSettledUnits)}
            </div>
            <div className="stat-sub">
              {kpiSettledUnits.toString()} base units
            </div>
            {includesRejected && <div className="stat-sub">Includes paid_output_rejected</div>}
          </div>

          <div className="stat-card">
            <div className="stat-label">
              <span>Settled calls</span>
              <span>2xx</span>
            </div>
            <div className="stat-value">
              {kpiPaidCount} <span className="stat-value-dim">/ {kpiTotalCalls}</span>
            </div>
            <div className="stat-sub">
              {kpiTotalCalls > 0 ? ((kpiPaidCount / kpiTotalCalls) * 100).toFixed(1) : 0}% success
            </div>
          </div>

          {live ? (
          <div className="stat-card">
            <div className="stat-label">
              <span>Services seen</span>
              <span>Ledger</span>
            </div>
            <div className="stat-value">
              {servicesSeen}
            </div>
            <div className="stat-sub">
              Distinct services, last {ledger.length} calls
            </div>
          </div>
          ) : (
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
          )}

          <div className="stat-card">
            <div className="stat-label">
              <span>Replay protection</span>
              <span>EIP-3009</span>
            </div>
            <div className="stat-value stat-value-sm">
              Tested
            </div>
            <div className="stat-sub">
              see docs/test-results/replay.json
            </div>
          </div>
        </section>
        )}
        {activeTab === 'ledger' && live && (
          <p className="stat-sub" style={{ marginTop: '-16px', marginBottom: '24px' }}>
            {fromSummary ? 'All-time totals' : `Last ${ledger.length} calls`}
          </p>
        )}

        {/* Tab View Render */}
        {activeTab === 'ledger' && (
          <LedgerView 
            ledger={ledger} 
            live={live}
            totals={fromSummary ? { calls: summary.total_calls, paidCalls: summary.by_status.paid?.count ?? 0, paidUnits: summary.total_paid_units } : null}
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
              // Simulator hidden: send "Test Call" to the real Run Task page instead of a blank tab.
              const tab: Tab = SHOW_SIMULATOR ? 'tester' : 'run';
              setActiveTab(tab);
              window.history.replaceState(null, '', `#/dashboard/${tab}`);
            }}
          />
        )}

        {activeTab === 'reputation' && (
          <ReputationView reputations={reputations} />
        )}

        {activeTab === 'tasks' && (
          <TaskView tasks={tasks} ledger={ledger} />
        )}

        {activeTab === 'workflow' && (
          <WorkflowView
            walletAddress={walletAddress}
            onOpenLedger={() => {
              setActiveTab('ledger');
              window.history.replaceState(null, '', '#/dashboard/ledger');
            }}
          />
        )}

        {activeTab === 'run' && <RunTaskView />}

        {SHOW_SIMULATOR && activeTab === 'tester' && (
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
