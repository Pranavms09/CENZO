// Fixed chain config. Base Sepolia only; anything else is a hard failure.
export const NETWORK = "eip155:84532" as const;
export const CHAIN_ID = 84532;
export const USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e" as const;
export const USDC_DECIMALS = 6;
// EIP-712 domain of Base Sepolia USDC; required in AssetAmount.extra for EIP-3009 signing.
export const USDC_EIP712 = { name: "USDC", version: "2" } as const;
export const DEFAULT_FACILITATOR_URL = "https://x402.org/facilitator";
// Sellers settle through FACILITATOR_URL (env), e.g. our own apps/facilitator. Read at import time:
// entry points import "dotenv/config" first.
export const FACILITATOR_URL = process.env.FACILITATOR_URL || DEFAULT_FACILITATOR_URL;
export const RPC_URL = "https://sepolia.base.org";
export const EXPLORER_TX = "https://sepolia.basescan.org/tx/";

export type Address = `0x${string}`;
export type Hex = `0x${string}`;

/** Exit if any env var that names a network/chain points anywhere but Base Sepolia. */
export function assertTestnetEnv(env: NodeJS.ProcessEnv = process.env): void {
  for (const key of ["NETWORK", "X402_NETWORK"]) {
    if (env[key] && env[key] !== NETWORK) fail(`${key}=${env[key]} but only ${NETWORK} is allowed`);
  }
  if (env.CHAIN_ID && Number(env.CHAIN_ID) !== CHAIN_ID) fail(`CHAIN_ID=${env.CHAIN_ID} but only ${CHAIN_ID} is allowed`);
  if (env.RPC_URL && env.RPC_URL !== RPC_URL) fail(`RPC_URL must be ${RPC_URL}`);
  if (env.FACILITATOR_URL) {
    // Any facilitator is fine (it only relays signed testnet payments), but plain http only to localhost.
    let u: URL | undefined;
    try { u = new URL(env.FACILITATOR_URL); } catch { /* invalid */ }
    if (!u || !(u.protocol === "https:" || (u.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(u.hostname))))
      fail("FACILITATOR_URL must be https, or http on localhost");
  }
}

export function requireEnv(name: string): string {
  let v = process.env[name]?.trim();
  if (!v) fail(`missing env ${name}`);
  if (v.startsWith(`${name}=`)) {
    v = v.slice(name.length + 1).trim();
  }
  return v;
}

export function requireAddress(name: string): Address {
  let v = requireEnv(name).trim().replace(/^["']|["']$/g, "").trim();
  if (v.startsWith(`${name}=`)) {
    v = v.slice(name.length + 1).trim().replace(/^["']|["']$/g, "").trim();
  }
  if (!/^0x[0-9a-fA-F]{40}$/.test(v)) fail(`${name} is not an address (got: "${v}")`);
  return v as Address;
}

/** Format integer base units (6 decimals) without floats. */
export function formatUsdc(units: bigint): string {
  const neg = units < 0n;
  const abs = neg ? -units : units;
  const whole = abs / 10n ** BigInt(USDC_DECIMALS);
  const frac = (abs % 10n ** BigInt(USDC_DECIMALS)).toString().padStart(USDC_DECIMALS, "0");
  return `${neg ? "-" : ""}${whole}.${frac}`;
}

function fail(msg: string): never {
  console.error(`FATAL: ${msg}`);
  process.exit(1);
}
