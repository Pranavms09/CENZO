// Frontend-only config. Public endpoints and addresses only: the dashboard never holds a key.
export const SHOW_SIMULATOR = false; // 402 Simulator is illustrative only; hidden for judging
export const BUYER_URL: string = import.meta.env.VITE_BUYER_API_URL || import.meta.env.VITE_BUYER_URL || 'http://localhost:4030'; // VITE_BUYER_URL: older name
export const BUYER_ADDRESS_FALLBACK: string | undefined = import.meta.env.VITE_BUYER_ADDRESS || undefined;
export const RPC_URL = 'https://sepolia.base.org'; // same public RPC as packages/shared
export const USDC_ADDRESS = '0x036CbD53842c5426634e7929541eC2318f3dCF7e';
// Fired by the Run Task page when a run ends; the ledger poll and wallet balance listen.
export const RUN_FINISHED_EVENT = 'cenzo:run-finished';
