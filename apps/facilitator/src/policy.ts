// Request policy and the settle queue (pure, unit-testable).
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";

export type Policy = { allow: Set<string>; maxUnits: bigint; asset: string; network: string };

/** Reason to refuse, or null. Runs before the SDK's own signature and balance checks. */
export function checkRequest(p: PaymentPayload | undefined, r: PaymentRequirements | undefined, pol: Policy): string | null {
  if (!p || !r || typeof r !== "object" || typeof p !== "object") return "missing paymentPayload or paymentRequirements";
  if (r.network !== pol.network || p.accepted?.network !== pol.network) return `network ${r.network} not allowed`;
  if (r.scheme !== "exact" || p.accepted?.scheme !== "exact") return `scheme ${r.scheme} not allowed`;
  if (typeof r.asset !== "string" || r.asset.toLowerCase() !== pol.asset.toLowerCase()) return `asset ${r.asset} not allowed`;
  if (typeof r.payTo !== "string" || !pol.allow.has(r.payTo.toLowerCase())) return `payTo ${r.payTo} not on allowlist`;
  if (typeof r.amount !== "string" || !/^\d+$/.test(r.amount) || BigInt(r.amount) <= 0n || BigInt(r.amount) > pol.maxUnits)
    return `amount ${r.amount} outside 1..${pol.maxUnits}`;
  const auth = (p.payload as { authorization?: { to?: string; value?: string } })?.authorization;
  if (!auth || auth.to?.toLowerCase() !== r.payTo.toLowerCase() || auth.value !== r.amount) return "authorization does not match requirements";
  return null;
}

/** Runs async jobs strictly one at a time, in arrival order. */
export class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve();
  size = 0;
  run<T>(job: () => Promise<T>): Promise<T> {
    this.size++;
    const p = this.tail.then(job, job);
    this.tail = p.catch(() => {}).finally(() => this.size--);
    return p;
  }
}
