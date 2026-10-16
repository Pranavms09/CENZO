/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_USE_MOCKS?: string;
  readonly VITE_NETWORK?: string;
  readonly VITE_CHAIN_ID?: string;
  readonly VITE_USDC_ADDRESS?: string;
  readonly VITE_RPC_URL?: string;
  readonly VITE_EXPLORER_TX?: string;
  readonly VITE_BUYER_API_URL?: string;
  readonly VITE_REGISTRY_URL?: string;
  readonly VITE_DATA_SELLER_URL?: string;
  readonly VITE_SCRAPING_SELLER_URL?: string;
  readonly VITE_INFERENCE_SELLER_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
