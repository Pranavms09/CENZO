// Strict integer-based currency formatting (6 decimal places for Base Sepolia USDC).
// Never uses floating-point arithmetic to prevent rounding errors or monetary corruption.

export const USDC_DECIMALS = 6;

/** Formats integer base units (6 decimals) into a fixed decimal string without floats. */
export function formatUsdc(units: string | bigint | number): string {
  const b = typeof units === "bigint" ? units : BigInt(String(units || "0"));
  const neg = b < 0n;
  const abs = neg ? -b : b;
  const divisor = 10n ** BigInt(USDC_DECIMALS);
  const whole = abs / divisor;
  const frac = (abs % divisor).toString().padStart(USDC_DECIMALS, "0");
  return `${neg ? "-" : ""}${whole}.${frac}`;
}

/** Formats an EVM address for compact display (e.g., 0x1234...abcd). */
export function formatAddress(address: string, chars = 4): string {
  if (!address || address.length <= chars * 2 + 2) return address;
  return `${address.slice(0, chars + 2)}…${address.slice(-chars)}`;
}

/** Formats a transaction hash for compact display. */
export function formatTx(txHash: string): string {
  if (!txHash) return "";
  if (txHash.length <= 14) return txHash;
  return `${txHash.slice(0, 8)}…${txHash.slice(-6)}`;
}

/** Returns the Base Sepolia Basescan URL for a transaction. */
export function getExplorerTxUrl(txHash: string): string {
  const cleanHash = txHash.startsWith("0x") ? txHash : `0x${txHash}`;
  return `https://sepolia.basescan.org/tx/${cleanHash}`;
}

/** Formats a relative or localized timestamp. */
export function formatTimestamp(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return isoString;
  }
}

/** Integer-safe parse of a decimal USDC string (e.g. "0.01") into base units. No floats. */
export function parseUsdcToUnits(input: string): bigint | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const [whole, frac = ""] = trimmed.split(".");
  if (frac.length > USDC_DECIMALS) return null;
  return BigInt(whole) * 10n ** BigInt(USDC_DECIMALS) + BigInt(frac.padEnd(USDC_DECIMALS, "0"));
}
