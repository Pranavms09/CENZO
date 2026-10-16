import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Header } from './components/Header';
import { TopTiles } from './components/TopTiles';
import { RegistrySection } from './components/RegistrySection';
import { BuyerSection } from './components/BuyerSection';
import { SafetySection } from './components/SafetySection';
import { LedgerSection } from './components/LedgerSection';
import { ReputationSection } from './components/ReputationSection';
import { FlowSection } from './components/FlowSection';
import { StretchSection } from './components/StretchSection';
import { LiveTesterView } from './components/LiveTesterView';
import { WelcomePage } from './components/WelcomePage';

// Modals
import { SchemaModal } from './components/modals/SchemaModal';
import { AgentChainModal } from './components/modals/AgentChainModal';
import { SpendingPoliciesModal } from './components/modals/SpendingPoliciesModal';
import { DisputeModal } from './components/modals/DisputeModal';
import { MultiNetworkModal } from './components/modals/MultiNetworkModal';

// Initial data
import {
  INITIAL_SERVICES,
  INITIAL_STEPS,
  INITIAL_GUARDS,
  INITIAL_LEDGER,
  INITIAL_REPUTATION,
  INITIAL_FLOW,
  INITIAL_STRETCH
} from './mockData';

import {
  ServiceItem,
  LedgerRow,
  StepItem,
  GuardItem,
  PolicySettings,
  DisputeItem
} from './types';

import { formatUsdc } from './utils/format';
import { X, CheckCircle, AlertCircle, Info, Zap } from 'lucide-react';

interface Toast {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

// Route detection helper
const getInitialView = (): 'welcome' | 'app' => {
  if (typeof window === 'undefined') return 'welcome';
  const path = window.location.pathname.toLowerCase();
  const search = window.location.search.toLowerCase();
  const hash = window.location.hash.toLowerCase();

  // If path is /app, /dashboard, or contains query or hash for app
  if (
    path.startsWith('/app') ||
    path.startsWith('/dashboard') ||
    search.includes('view=app') ||
    hash.startsWith('#/app') ||
    hash.startsWith('#/dashboard')
  ) {
    return 'app';
  }
  return 'welcome';
};

export const App: React.FC = () => {
  // Navigation / View State: 'welcome' (Stage A) or 'app' (Stage B)
  const [view, setView] = useState<'welcome' | 'app'>(getInitialView);

  // Sync browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      setView(getInitialView());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Theme state: defaults to pure white light theme
  const [theme, setTheme] = useState<'dark' | 'light'>('light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Buyer wallet address
  const buyerAddress = "0x938D48ab044F3Ad16e52d5E1970CDDf741e91f34";

  // Core Data States
  const [services, setServices] = useState<(ServiceItem & { success_pct?: number })[]>(INITIAL_SERVICES);
  const [ledger, setLedger] = useState<LedgerRow[]>(INITIAL_LEDGER);
  const [steps, setSteps] = useState<StepItem[]>(INITIAL_STEPS);
  const [guards, setGuards] = useState<GuardItem[]>(INITIAL_GUARDS);
  const [reputations, setReputations] = useState(INITIAL_REPUTATION);
  const [flowSteps] = useState(INITIAL_FLOW);
  const [stretchFeatures] = useState(INITIAL_STRETCH);

  // Policy Settings
  const [policies, setPolicies] = useState<PolicySettings>({
    maxPerCallUsdc: 0.020,
    dailyCapUsdc: 1.000,
    requireApprovalAboveUsdc: 0.020,
    allowedNetworks: ['eip155:84532', 'solana:devnet', 'eip155:421614']
  });

  // Active Network
  const [activeNetwork, setActiveNetwork] = useState('Base Sepolia · testnet');

  // Disputes state
  const [disputes, setDisputes] = useState<DisputeItem[]>([
    {
      id: 'disp_init_1',
      rowId: 3,
      seller: 'quick-fx',
      service: '/rate GBP→INR',
      amountUnits: '1000',
      reason: 'Output broken schema: returned string "106.42" instead of IEEE float number.',
      status: 'investigating',
      createdAt: '16:05:22'
    }
  ]);

  // Task execution state
  const [isRunning, setIsRunning] = useState(false);
  const [budgetTotalUsdc, setBudgetTotalUsdc] = useState(0.050);
  const stopRequestedRef = useRef(false);

  // Modals state
  const [schemaModalService, setSchemaModalService] = useState<ServiceItem | null>(null);
  const [isChainModalOpen, setIsChainModalOpen] = useState(false);
  const [isPoliciesModalOpen, setIsPoliciesModalOpen] = useState(false);
  const [isDisputesModalOpen, setIsDisputesModalOpen] = useState(false);
  const [isNetworksModalOpen, setIsNetworksModalOpen] = useState(false);
  const [isTesterModalOpen, setIsTesterModalOpen] = useState(false);

  // Toast notifications
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `${Date.now()}_${Math.random()}`;
    setToasts(prev => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };

  // Transition handler: Welcome -> Main App
  const handleStartProject = () => {
    setView('app');
    window.history.pushState({ view: 'app' }, '', '/app');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    addToast('Welcome to Cenzo Autonomous Agent Economy!', 'info');
  };

  // Transition handler: Main App -> Welcome
  const handleBackToWelcome = () => {
    setView('welcome');
    window.history.pushState({ view: 'welcome' }, '', '/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Real-time backend ledger polling if backend exists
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
        // Graceful fallback to local simulated ledger
      }
    };

    fetchLedger();
    const interval = setInterval(fetchLedger, 3000);
    return () => clearInterval(interval);
  }, []);

  // Compute total spent units across ledger
  const totalSpentUnits = useMemo(() => {
    return ledger.reduce((acc, row) => {
      if (row.status === 'paid' || row.status === 'paid_output_rejected') {
        return acc + BigInt(row.paid_units || '0');
      }
      return acc;
    }, 0n);
  }, [ledger]);

  // Handler for registering new service
  const handleRegisterService = (newService: ServiceItem & { success_pct?: number }) => {
    setServices(prev => [newService, ...prev]);
    addToast(`Service "${newService.name}" registered successfully at ${formatUsdc(newService.price_units)} USDC!`);
  };

  // Handler for running the 5-step interactive pipeline
  const handleRunTask = async (
    query: string,
    budgetVal: number,
    concurrency: number,
    approveAbove: number
  ) => {
    if (isRunning) return;
    setIsRunning(true);
    setBudgetTotalUsdc(budgetVal);
    stopRequestedRef.current = false;

    addToast(`Buyer task started with ${budgetVal.toFixed(3)} USDC budget...`, 'info');

    // Reset steps state to running indicators
    const currentSteps = [...INITIAL_STEPS];
    setSteps(currentSteps.map(s => ({ ...s, status: 'pending' })));

    const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

    try {
      // Step 1: Query cheap-scraper
      if (stopRequestedRef.current) return;
      setSteps(prev => prev.map((s, i) => i === 0 ? { ...s, status: 'running' } : s));
      await sleep(1000);
      if (stopRequestedRef.current) return;

      // Price Guard triggers: cheap-scraper asked 20,000 for 2,000 listing
      const row1: LedgerRow = {
        id: Date.now() + 1,
        created_at: new Date().toISOString(),
        task_id: 'task_books_live_01',
        buyer: 'scout-01',
        seller_id: 'cheap-scraper',
        service_id: '/scrape?page=1',
        listed_units: '2000',
        paid_units: '0',
        tx_hash: null,
        status: 'refused',
        reason: 'Price check guard: 402 offer asked 20,000 units vs 2,000 listing. Call refused without signature.',
        latency_ms: 42
      };
      setLedger(prev => [row1, ...prev]);
      setSteps(prev => prev.map((s, i) => i === 0 ? { ...s, status: 'refused' } : s));
      setGuards(prev => prev.map(g => g.id === 'price-check' ? { ...g, last: 'cheap-scraper asked 20000, listed 2000 (Blocked)' } : g));
      addToast('Price check guard held: cheap-scraper asked 20000, refused without payment.', 'info');

      // Step 2: Query shelf-scraper (4 calls in parallel)
      if (stopRequestedRef.current) return;
      setSteps(prev => prev.map((s, i) => i === 1 ? { ...s, status: 'running' } : s));
      await sleep(1400);
      if (stopRequestedRef.current) return;

      const shelfRows: LedgerRow[] = [1, 2, 3, 4].map(p => ({
        id: Date.now() + 10 + p,
        created_at: new Date().toISOString(),
        task_id: 'task_books_live_01',
        buyer: 'scout-01',
        seller_id: 'shelf-scraper',
        service_id: `/scrape?page=${p}`,
        listed_units: '5000',
        paid_units: '5000',
        tx_hash: `0x7c1a84218f0923e31bcde4023190ab778432e90${p}`,
        status: 'paid',
        latency_ms: 780 + Math.floor(Math.random() * 80)
      }));
      setLedger(prev => [...shelfRows, ...prev]);
      setSteps(prev => prev.map((s, i) => i === 1 ? { ...s, status: 'success' } : s));
      setGuards(prev => prev.map(g => g.id === 'budget' ? { ...g, last: 'reserved 20000, committed 20000 to shelf-scraper' } : g));
      addToast('Bought pages 1–4 from shelf-scraper (20,000 units paid on Base Sepolia)', 'success');

      // Step 3: Query quick-fx (schema failure)
      if (stopRequestedRef.current) return;
      setSteps(prev => prev.map((s, i) => i === 2 ? { ...s, status: 'running' } : s));
      await sleep(1100);
      if (stopRequestedRef.current) return;

      const row3: LedgerRow = {
        id: Date.now() + 20,
        created_at: new Date().toISOString(),
        task_id: 'task_books_live_01',
        buyer: 'scout-01',
        seller_id: 'quick-fx',
        service_id: '/rate GBP→INR',
        listed_units: '1000',
        paid_units: '1000',
        tx_hash: '0xf1b209e25d4389cb10f92415ccb5921ad1043c88',
        status: 'paid_output_rejected',
        reason: 'Schema check guard: response returned string "106.42" instead of required number. Penalised.',
        latency_ms: 540
      };
      setLedger(prev => [row3, ...prev]);
      setSteps(prev => prev.map((s, i) => i === 2 ? { ...s, status: 'rejected' } : s));
      setGuards(prev => prev.map(g => g.id === 'schema-check' ? { ...g, last: 'quick-fx returned string, expected number (Flagged)' } : g));
      addToast('quick-fx output broke schema: seller flagged in reputation matrix', 'error');

      // Step 4: Query fx-rates (valid rate)
      if (stopRequestedRef.current) return;
      setSteps(prev => prev.map((s, i) => i === 3 ? { ...s, status: 'running' } : s));
      await sleep(900);
      if (stopRequestedRef.current) return;

      const row4: LedgerRow = {
        id: Date.now() + 30,
        created_at: new Date().toISOString(),
        task_id: 'task_books_live_01',
        buyer: 'scout-01',
        seller_id: 'fx-rates',
        service_id: '/rate GBP→INR',
        listed_units: '1000',
        paid_units: '1000',
        tx_hash: '0xa43d928491bb402138ebfa2718cd993510e219f0',
        status: 'paid',
        latency_ms: 210
      };
      setLedger(prev => [row4, ...prev]);
      setSteps(prev => prev.map((s, i) => i === 3 ? { ...s, status: 'success' } : s));
      addToast('Bought GBP→INR rate from fx-rates (1,000 units paid)', 'success');

      // Step 5: Query hindi-summary (Gemini inference)
      if (stopRequestedRef.current) return;
      setSteps(prev => prev.map((s, i) => i === 4 ? { ...s, status: 'running' } : s));
      await sleep(1500);
      if (stopRequestedRef.current) return;

      const row5a: LedgerRow = {
        id: Date.now() + 40,
        created_at: new Date().toISOString(),
        task_id: 'task_books_live_01',
        buyer: 'scout-01',
        seller_id: 'hindi-summary',
        service_id: '/summarise (2 texts)',
        listed_units: '10000',
        paid_units: '10000',
        tx_hash: '0x38c7f21a8b94018274d812308ef134a781fbb5d1',
        status: 'paid',
        latency_ms: 2280
      };
      const row5b: LedgerRow = {
        id: Date.now() + 41,
        created_at: new Date().toISOString(),
        task_id: 'task_books_live_01',
        buyer: 'scout-01',
        seller_id: 'hindi-summary',
        service_id: '/summarise (1 text)',
        listed_units: '10000',
        paid_units: '10000',
        tx_hash: '0xd60e8194a2b8470912cb84912ef0912a77c54a77',
        status: 'paid',
        latency_ms: 2410
      };
      setLedger(prev => [row5b, row5a, ...prev]);
      setSteps(prev => prev.map((s, i) => i === 4 ? { ...s, status: 'success' } : s));

      addToast('Task completed successfully! 0.042 USDC spent, 0.008 remaining.', 'success');
    } finally {
      setIsRunning(false);
    }
  };

  const handleStopTask = () => {
    stopRequestedRef.current = true;
    setIsRunning(false);
    addToast('Task execution halted by user.', 'info');
  };

  // Handler for approving over-limit threshold call
  const handleApproveOverLimit = () => {
    const row: LedgerRow = {
      id: Date.now(),
      created_at: new Date().toISOString(),
      task_id: 'task_approved_01',
      buyer: 'scout-01',
      seller_id: 'hindi-summary',
      service_id: '/summarise (high-context)',
      listed_units: '25000',
      paid_units: '25000',
      tx_hash: '0x88c919248ef01924b10293847a19283749281928',
      status: 'paid',
      reason: 'Human operator approved over-threshold call (0.025 USDC > 0.020 USDC limit).',
      latency_ms: 2950
    };
    setLedger(prev => [row, ...prev]);
    addToast('Approved 0.025 USDC payment to hindi-summary! Signed and settled on Base Sepolia.');
  };

  // Handler for denying over-limit threshold call
  const handleDenyOverLimit = () => {
    const row: LedgerRow = {
      id: Date.now(),
      created_at: new Date().toISOString(),
      task_id: 'task_denied_01',
      buyer: 'scout-01',
      seller_id: 'hindi-summary',
      service_id: '/summarise (high-context)',
      listed_units: '25000',
      paid_units: '0',
      tx_hash: null,
      status: 'refused',
      reason: 'Human operator denied over-threshold call (0.025 USDC > 0.020 USDC limit). Zero funds deducted.',
      latency_ms: 50
    };
    setLedger(prev => [row, ...prev]);
    addToast('Refused 0.025 USDC payment. Policy limit held, 0 funds deducted.', 'info');
  };

  // Handler for opening a dispute
  const handleOpenDispute = (newDispute: DisputeItem) => {
    setDisputes(prev => [newDispute, ...prev]);
    addToast(`Dispute opened on #${newDispute.rowId} (${newDispute.seller}). Escrow arbitration notified.`);
  };

  // Handler for saving policies
  const handleSavePolicies = (newPolicies: PolicySettings) => {
    setPolicies(newPolicies);
    addToast('Spending & security governance policies updated!');
  };

  // Handler for selecting network
  const handleSelectNetwork = (netId: string) => {
    const nameMap: Record<string, string> = {
      'eip155:84532': 'Base Sepolia · testnet',
      'solana:devnet': 'Solana Devnet',
      'eip155:421614': 'Arbitrum Sepolia'
    };
    setActiveNetwork(nameMap[netId] || netId);
    setIsNetworksModalOpen(false);
    addToast(`Switched active settlement network to ${nameMap[netId] || netId}`);
  };

  // Handler for testbench trigger
  const handleTriggerTest = (service: ServiceItem) => {
    setIsTesterModalOpen(true);
  };

  // Stage A: Render 3D Welcome Dashboard
  if (view === 'welcome') {
    return (
      <div className="welcome-root">
        <WelcomePage
          onStartProject={handleStartProject}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
        {/* Toast Notifications */}
        <div className="toast-container">
          {toasts.map(t => (
            <div key={t.id} className="toast">
              {t.type === 'success' && <CheckCircle size={16} color="#00BFD6" />}
              {t.type === 'error' && <AlertCircle size={16} color="#F87171" />}
              {t.type === 'info' && <Info size={16} color="#38BDF8" />}
              <span>{t.message}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Stage B: Render Main Cenzo Application Dashboard
  return (
    <div className="app-root">
      <Header
        theme={theme}
        onToggleTheme={toggleTheme}
        buyerAddress={buyerAddress}
        onOpenTester={() => setIsTesterModalOpen(true)}
        activeNetwork={activeNetwork}
        onOpenNetworks={() => setIsNetworksModalOpen(true)}
        onBackToWelcome={handleBackToWelcome}
      />

      <main className="wrap">
        {/* Top Telemetry Tiles */}
        <TopTiles 
          ledger={ledger} 
          totalBudgetUsdc={budgetTotalUsdc} 
        />

        {/* Section 1: Registry Marketplace & Seller Console */}
        <RegistrySection
          services={services}
          onRegisterService={handleRegisterService}
          onOpenSchema={s => setSchemaModalService(s)}
          onTriggerTest={handleTriggerTest}
        />

        {/* Section 2: Buyer Agent & Explanation */}
        <BuyerSection
          steps={steps}
          budgetTotalUsdc={budgetTotalUsdc}
          budgetSpentUnits={totalSpentUnits}
          isRunning={isRunning}
          onRunTask={handleRunTask}
          onStopTask={handleStopTask}
        />

        {/* Section 3: Payment Safety Guards */}
        <SafetySection guards={guards} />

        {/* Section 4: Payment Ledger */}
        <LedgerSection ledger={ledger} />

        {/* Section 5: Seller Reputation Matrix */}
        <ReputationSection reputations={reputations} />

        {/* Section 6: x402 Flow & Decoded Inspector */}
        <FlowSection
          flowSteps={flowSteps}
          services={services}
          onTriggerTest={handleTriggerTest}
        />

        {/* Section 7: Stretch Features & Human Approval Bar */}
        <StretchSection
          stretchFeatures={stretchFeatures}
          onOpenChain={() => setIsChainModalOpen(true)}
          onOpenPolicies={() => setIsPoliciesModalOpen(true)}
          onOpenDisputes={() => setIsDisputesModalOpen(true)}
          onOpenNetworks={() => setIsNetworksModalOpen(true)}
          onApproveOverLimit={handleApproveOverLimit}
          onDenyOverLimit={handleDenyOverLimit}
        />

        {/* Footer */}
        <footer style={{ 
          fontSize: '13px', 
          color: 'var(--text-secondary)', 
          textAlign: 'center', 
          marginTop: '20px', 
          paddingBottom: '36px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '8px'
        }}>
          <div>
            CENZO Autonomous Agent Economy · Base Sepolia (Chain 84532) · x402 Settled
          </div>
          <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
            Built with modern 3D robotics integration &amp; cryptographically verified EIP-3009 micro-settlements
          </div>
        </footer>
      </main>

      {/* Modals */}
      <SchemaModal
        service={schemaModalService}
        onClose={() => setSchemaModalService(null)}
      />

      <AgentChainModal
        isOpen={isChainModalOpen}
        onClose={() => setIsChainModalOpen(false)}
      />

      <SpendingPoliciesModal
        isOpen={isPoliciesModalOpen}
        onClose={() => setIsPoliciesModalOpen(false)}
        policies={policies}
        onSave={handleSavePolicies}
      />

      <DisputeModal
        isOpen={isDisputesModalOpen}
        onClose={() => setIsDisputesModalOpen(false)}
        ledger={ledger}
        disputes={disputes}
        onOpenDispute={handleOpenDispute}
      />

      <MultiNetworkModal
        isOpen={isNetworksModalOpen}
        onClose={() => setIsNetworksModalOpen(false)}
        currentNetwork={activeNetwork.includes('Solana') ? 'solana:devnet' : activeNetwork.includes('Arbitrum') ? 'eip155:421614' : 'eip155:84532'}
        onSelectNetwork={handleSelectNetwork}
      />

      {/* Live 402 Testbench Modal */}
      {isTesterModalOpen && (
        <div className="modal-overlay" onClick={() => setIsTesterModalOpen(false)}>
          <div 
            className="modal-content" 
            onClick={e => e.stopPropagation()} 
            style={{ maxWidth: '840px', padding: '26px' }}
          >
            <div className="modal-header">
              <div>
                <div className="eyebrow">Interactive Sandbox</div>
                <h3 className="h3" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Zap size={20} color="var(--accent-cyan)" />
                  Live 402 Protocol Testbench
                </h3>
                <div className="sub">
                  Execute manual EIP-3009 payment handshakes against registered endpoints.
                </div>
              </div>
              <button className="close-btn" onClick={() => setIsTesterModalOpen(false)} aria-label="Close modal">
                <X size={20} />
              </button>
            </div>

            <div style={{ marginTop: '12px' }}>
              <LiveTesterView
                services={services}
                buyerAddress={buyerAddress}
                onNewLedgerRow={newRow => {
                  setLedger(prev => [newRow, ...prev]);
                  addToast(`Live test call settled! Hash: ${newRow.tx_hash?.slice(0, 10)}...`);
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Toast Notifications */}
      <div className="toast-container">
        {toasts.map(t => (
          <div key={t.id} className="toast">
            {t.type === 'success' && <CheckCircle size={16} color="#00BFD6" />}
            {t.type === 'error' && <AlertCircle size={16} color="#F87171" />}
            {t.type === 'info' && <Info size={16} color="#38BDF8" />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default App;
