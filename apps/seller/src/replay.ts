// Runs BEFORE the x402 middleware. One payment authorisation unlocks at most one handler run.
import { createHash } from "node:crypto";
import type { RequestHandler } from "express";
import { decodePaymentSignatureHeader } from "@x402/core/http";
import { claimPayment } from "@agent/shared/db";

export function replayGuard(sellerId: string): RequestHandler {
  return async (req, res, next) => {
    const header = req.header("payment-signature");
    if (!header) return next(); // unpaid: x402 middleware answers 402

    const sigHash = createHash("sha256").update(header).digest("hex");
    // Also key on the EIP-3009 nonce, so re-encoding the same signed authorisation can't dodge the hash.
    let authKey: string | null = null;
    try {
      const p = decodePaymentSignatureHeader(header);
      const auth = (p.payload as { authorization?: { from?: string; nonce?: string } }).authorization;
      if (auth?.from && auth?.nonce) authKey = `${p.accepted.network}:${auth.from.toLowerCase()}:${auth.nonce.toLowerCase()}`;
    } catch {
      // Undecodable: the x402 middleware will reject it; the hash claim still blocks repeats.
    }

    try {
      // Claim stays consumed whatever happens next: a retry needs a fresh authorisation.
      const won = await claimPayment({ sigHash, authKey, sellerId, route: `${req.method} ${req.path}` });
      if (!won) {
        console.log(`replay rejected ${req.method} ${req.path} sig=${sigHash.slice(0, 12)}`);
        return res.status(409).json({ error: "payment_already_used", detail: "This payment authorisation was already presented. Sign a new one." });
      }
    } catch (e) {
      console.error(`claim db error: ${(e as Error).message}`);
      return res.status(503).json({ error: "claim_store_unavailable" }); // fail closed: no claim, no service, no charge
    }
    next();
  };
}
