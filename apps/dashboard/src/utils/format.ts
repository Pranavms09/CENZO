export const USDC_DECIMALS = 6;
export const EXPLORER_TX_BASE = "https://sepolia.basescan.org/tx/";
export const EXPLORER_ADDR_BASE = "https://sepolia.basescan.org/address/";

/**
 * Format integer base units (6 decimals) into exact USDC string without floating point inaccuracies.
 * E.g. "1000" -> "0.001000", "2000000" -> "2.000000"
 */
export function formatUsdc(units: string | bigint | number): string {
  try {
    const big = BigInt(units.toString());
    const neg = big < 0n;
    const abs = neg ? -big : big;
    const divisor = 10n ** BigInt(USDC_DECIMALS);
    const whole = abs / divisor;
    const frac = (abs % divisor).toString().padStart(USDC_DECIMALS, "0");
    return `${neg ? "-" : ""}${whole}.${frac}`;
  } catch {
    return "0.000000";
  }
}

/**
 * Format USDC with clean 3 decimals (e.g. 0.042 instead of 0.042000)
 */
export function formatUsdcClean(units: string | bigint | number): string {
  try {
    const raw = formatUsdc(units);
    const [whole, frac] = raw.split('.');
    if (!frac) return `${whole}.000`;
    // keep at least 3 decimals, strip trailing zeroes beyond that
    const trimmedFrac = frac.replace(/(0+)$/, '');
    const finalFrac = trimmedFrac.length < 3 ? frac.slice(0, 3) : trimmedFrac;
    return `${whole}.${finalFrac}`;
  } catch {
    return "0.000";
  }
}

/**
 * Truncate Ethereum / EVM address (e.g. 0x1234...abcd)
 */
export function shortAddress(addr?: string | null): string {
  if (!addr) return "—";
  if (addr.length < 10) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

/**
 * Truncate Tx Hash (e.g. 0x1234...5678)
 */
export function shortHash(hash?: string | null): string {
  if (!hash) return "—";
  if (hash.length < 12) return hash;
  return `${hash.slice(0, 8)}…${hash.slice(-6)}`;
}

/**
 * Format timestamp to user-friendly local date & time
 */
export function formatTime(iso: string): { local: string; iso: string } {
  try {
    const d = new Date(iso);
    return {
      local: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      iso: d.toISOString(),
    };
  } catch {
    return { local: iso, iso };
  }
}
