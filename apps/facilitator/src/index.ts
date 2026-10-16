// Self-hosted x402 facilitator for Base Sepolia (exact / EIP-3009 only), built on the SDK's x402Facilitator.
// Settles strictly one at a time: explicit nonces, wait for each receipt before the next send.
import "dotenv/config";
import express from "express";
import { createWalletClient, http, publicActions, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";
import { x402Facilitator } from "@x402/core/facilitator";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { toFacilitatorEvmSigner } from "@x402/evm";
import { ExactEvmScheme } from "@x402/evm/exact/facilitator";
import { NETWORK, RPC_URL, USDC, assertTestnetEnv, requireEnv } from "@agent/shared";
import { SerialQueue, checkRequest } from "./policy.js";

assertTestnetEnv();
const PORT = Number(process.env.PORT ?? 4040);
const MAX_UNITS = 100_000n;
const RATE_PER_MIN = Number(process.env.FACILITATOR_RATE_PER_MIN ?? 300);

const allow = new Set(requireEnv("FACILITATOR_PAYTO_ALLOWLIST").split(",").map((a) => a.trim().toLowerCase()).filter(Boolean));
for (const a of allow) if (!/^0x[0-9a-f]{40}$/.test(a)) { console.error(`FATAL: bad address in FACILITATOR_PAYTO_ALLOWLIST: ${a}`); process.exit(1); }
if (!allow.size) { console.error("FATAL: FACILITATOR_PAYTO_ALLOWLIST is empty"); process.exit(1); }

const account = privateKeyToAccount(requireEnv("FACILITATOR_PRIVATE_KEY") as Hex);
const client = createWalletClient({ account, chain: baseSepolia, transport: http(RPC_URL) }).extend(publicActions);

// Explicit nonce: read once ('pending'), then +1 per broadcast; re-read after any send error.
let nonce: number | null = null;
const nextNonce = async () => (nonce ??= await client.getTransactionCount({ address: account.address, blockTag: "pending" }));
async function send<T extends Hex>(fn: (n: number) => Promise<T>): Promise<T> {
  const n = await nextNonce();
  try {
    const h = await fn(n);
    nonce = n + 1;
    return h;
  } catch (e) {
    nonce = null; // resync from chain on the next send
    throw e;
  }
}

const signer = toFacilitatorEvmSigner({
  address: account.address,
  getCode: (a) => client.getCode(a),
  readContract: (a) => client.readContract({ ...a, args: a.args ?? [] } as never),
  verifyTypedData: (a) => client.verifyTypedData(a as never),
  writeContract: (a) => send((n) => client.writeContract({ ...a, args: a.args ?? [], nonce: n } as never)),
  sendTransaction: (a) => send((n) => client.sendTransaction({ ...a, nonce: n })),
  waitForTransactionReceipt: (a) => client.waitForTransactionReceipt(a),
}, { confirmationTimeoutMs: 60_000 });

const facilitator = new x402Facilitator().register(NETWORK, new ExactEvmScheme(signer, { eip6492AllowedFactories: [] }));
const queue = new SerialQueue();

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "32kb" }));

const hits = new Map<string, number[]>();
app.use((req, res, next) => {
  if (req.path === "/health") return next();
  const now = Date.now();
  const recent = (hits.get(req.ip ?? "?") ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= RATE_PER_MIN) return res.status(429).json({ error: "rate_limited" });
  recent.push(now);
  hits.set(req.ip ?? "?", recent);
  next();
});

app.get("/health", (_q, res) => res.json({ ok: true, network: NETWORK, signer: account.address, queued: queue.size }));
app.get("/supported", (_q, res) => res.json(facilitator.getSupported()));

const body = (req: express.Request) => req.body as { paymentPayload?: PaymentPayload; paymentRequirements?: PaymentRequirements };

app.post("/verify", async (req, res) => {
  const { paymentPayload, paymentRequirements } = body(req);
  const bad = checkRequest(paymentPayload, paymentRequirements, { allow, maxUnits: MAX_UNITS, asset: USDC, network: NETWORK });
  if (bad) return res.json({ isValid: false, invalidReason: "policy_rejected", invalidMessage: bad });
  try {
    res.json(await facilitator.verify(paymentPayload!, paymentRequirements!));
  } catch (e) {
    console.error(`verify error: ${(e as Error).message}`);
    res.status(500).json({ error: "verify_failed" });
  }
});

app.post("/settle", async (req, res) => {
  const { paymentPayload, paymentRequirements } = body(req);
  const bad = checkRequest(paymentPayload, paymentRequirements, { allow, maxUnits: MAX_UNITS, asset: USDC, network: NETWORK });
  if (bad) return res.json({ success: false, errorReason: "policy_rejected", errorMessage: bad, transaction: "", network: NETWORK });
  const t0 = Date.now();
  try {
    const r = await queue.run(() => facilitator.settle(paymentPayload!, paymentRequirements!));
    console.log(`settle ${r.success ? "ok" : "FAILED"} tx=${r.transaction || "-"} payer=${r.payer ?? "?"} payTo=${paymentRequirements!.payTo} amount=${paymentRequirements!.amount} ${Date.now() - t0}ms${r.errorReason ? ` reason=${r.errorReason}` : ""}`);
    res.json(r);
  } catch (e) {
    console.error(`settle error: ${(e as Error).message}`);
    res.json({ success: false, errorReason: "settle_error", errorMessage: (e as Error).message.slice(0, 200), transaction: "", network: NETWORK });
  }
});

app.listen(PORT, () => console.log(`facilitator on :${PORT}, signer ${account.address}, ${allow.size} payTo allowed, network ${NETWORK}`));
