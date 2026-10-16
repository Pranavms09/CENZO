// Dashboard environment configuration with strict Base Sepolia constants
export const ENV = {
  // Use mocks by default or when VITE_USE_MOCKS is explicitly true
  USE_MOCKS: import.meta.env.VITE_USE_MOCKS === "true" || import.meta.env.VITE_USE_MOCKS === undefined,
  NETWORK: import.meta.env.VITE_NETWORK || "eip155:84532",
  CHAIN_ID: Number(import.meta.env.VITE_CHAIN_ID || 84532),
  USDC_ADDRESS: import.meta.env.VITE_USDC_ADDRESS || "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  RPC_URL: import.meta.env.VITE_RPC_URL || "https://sepolia.base.org",
  EXPLORER_TX: import.meta.env.VITE_EXPLORER_TX || "https://sepolia.basescan.org/tx/",
  BUYER_URL: import.meta.env.VITE_BUYER_API_URL || "http://localhost:4030",
  REGISTRY_URL: import.meta.env.VITE_REGISTRY_URL || "http://localhost:4020",
  SELLER_URLS: {
    data: import.meta.env.VITE_DATA_SELLER_URL || "http://localhost:4021",
    scraping: import.meta.env.VITE_SCRAPING_SELLER_URL || "http://localhost:4022",
    inference: import.meta.env.VITE_INFERENCE_SELLER_URL || "http://localhost:4023",
  },
} as const;

// Hard check for Base Sepolia security invariant
if (ENV.NETWORK !== "eip155:84532" || ENV.CHAIN_ID !== 84532) {
  console.warn(`[SECURITY WARNING] Non-testnet network configured: ${ENV.NETWORK} (${ENV.CHAIN_ID}). Only Base Sepolia (84532) is supported.`);
}
