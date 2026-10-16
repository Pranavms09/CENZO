// Read-only dev endpoints and the static dev console. Never returns keys. Enabled by ENABLE_DEV_CONSOLE
// (default on, except on Render where RENDER is set). Replaced later by the React dashboard.
import express, { type Express } from "express";
import { fileURLToPath } from "node:url";
import { createPublicClient, http, parseAbiItem, type Address } from "viem";
import { baseSepolia } from "viem/chains";
import { EXPLORER_TX, NETWORK, RPC_URL, USDC } from "@agent/shared";
import { db } from "@agent/shared/db";
import { scanLogs, usdcBalanceOf } from "./chain.js";
import type { Category } from "./listing.js";
import type { Registry } from "./registry.js";

export const devConsoleEnabled = (env = process.env) => (env.ENABLE_DEV_CONSOLE ?? (env.RENDER ? "0" : "1")) === "1";

const CONSOLE_DIR = fileURLToPath(new URL("../console/", import.meta.url));
const PAID = ["paid", "paid_output_rejected"];
const transfer = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const MAX_RANGE = 20_000n; // ~11 h of blocks; 100 log requests at the RPC's 200-block cap
const BLOCK_SECONDS = 2; // Base Sepolia

export function mountDev(app: Express, buyer: Address, registry: Registry): void {
  const pub = createPublicClient({ chain: baseSepolia, transport: http(RPC_URL) });
  const fail = (res: express.Response, e: unknown) => res.status(502).json({ error: "dev_endpoint_failed", detail: (e as Error).message });

  // Static console; strict CSP: same-origin scripts and styles only.
  app.use("/console", (_req, res, next) => {
    res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    next();
  });
  app.get("/console", (_req, res) => res.sendFile("index.html", { root: CONSOLE_DIR }));
  app.use("/console", express.static(CONSOLE_DIR, { index: "index.html" }));

  app.get("/dev/wallet", async (_req, res) => {
    try {
      const [usdc, eth] = await Promise.all([usdcBalanceOf(buyer), pub.getBalance({ address: buyer })]);
      res.json({ address: buyer, network: NETWORK, network_name: "Base Sepolia", usdc_units: usdc.toString(), eth_wei: eth.toString() });
    } catch (e) { fail(res, e); }
  });

  app.get("/dev/ledger", async (req, res) => {
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
    try {
      const { rows } = await db().query(
        `SELECT id, created_at, service_id, service_name, listed_price, asked_price, amount_paid, tx_hash, status, latency_ms, reason
         FROM ledger_entries WHERE lower(buyer) = lower($1) ORDER BY created_at DESC LIMIT $2`, [buyer, limit]);
      res.json({ rows: rows.map((r) => ({ ...r, explorer_url: r.tx_hash ? EXPLORER_TX + r.tx_hash : null })) });
    } catch (e) { fail(res, e); }
  });

  app.get("/dev/summary", async (_req, res) => {
    try {
      const { rows } = await db().query<{ status: string; n: string; units: string }>(
        `SELECT status, COUNT(*)::text AS n, COALESCE(SUM(amount_paid::numeric),0)::text AS units
         FROM ledger_entries WHERE lower(buyer) = lower($1) GROUP BY status`, [buyer]);
      const by_status = Object.fromEntries(rows.map((r) => [r.status, { count: Number(r.n), units: r.units }]));
      res.json({
        total_calls: rows.reduce((s, r) => s + Number(r.n), 0),
        total_paid_units: rows.reduce((s, r) => s + BigInt(r.units), 0n).toString(),
        by_status,
      });
    } catch (e) { fail(res, e); }
  });

  app.get("/dev/services", async (_req, res) => {
    try {
      const lists = await Promise.all((["scraping", "data", "inference"] as Category[]).map((c) => registry.list(c)));
      res.json({
        source: process.env.REGISTRY_FIXTURE === "1" ? "fixture" : "registry",
        services: lists.flat().map((l) => ({
          id: l.id, name: l.name, category: l.category, endpoint_url: l.endpoint_url, method: l.method, price_units: l.price_units,
          pay_to: l.pay_to, description: l.description ?? null,
          calls: l.reputation?.calls ?? 0, success_rate: l.reputation?.success_rate ?? null, median_latency_ms: l.reputation?.median_latency_ms ?? null,
        })),
      });
    } catch (e) { fail(res, e); }
  });

  app.get("/dev/reconcile", async (req, res) => {
    try {
      const latest = await pub.getBlockNumber();
      const q = String(req.query.since_block ?? process.env.RECONCILE_SINCE_BLOCK ?? "");
      let since: bigint;
      if (/^\d+$/.test(q)) since = BigInt(q);
      else {
        // Default: block just before the buyer's first ledger row (2 s blocks, 60 s margin).
        const first = (await db().query<{ t: Date | null }>(`SELECT min(created_at) AS t FROM ledger_entries WHERE lower(buyer) = lower($1)`, [buyer])).rows[0].t;
        const back = first ? BigInt(Math.ceil((Date.now() - first.getTime()) / 1000 / BLOCK_SECONDS) + 30) : 0n;
        since = latest > back ? latest - back : 0n;
      }
      if (latest - since > MAX_RANGE) return res.status(400).json({ error: `since_block too far back (max ${MAX_RANGE} blocks); set RECONCILE_SINCE_BLOCK` });
      const sinceTime = new Date(Number((await pub.getBlock({ blockNumber: since })).timestamp) * 1000);

      const chainTx = new Map<string, bigint>();
      const logs = await scanLogs(since, latest, (s, e) => pub.getLogs({ address: USDC, event: transfer, args: { from: buyer }, fromBlock: s, toBlock: e }));
      for (const l of logs) chainTx.set(l.transactionHash.toLowerCase(), (chainTx.get(l.transactionHash.toLowerCase()) ?? 0n) + l.args.value!);
      const { rows } = await db().query<{ tx_hash: string | null; amount_paid: string }>(
        `SELECT tx_hash, amount_paid FROM ledger_entries WHERE lower(buyer) = lower($1) AND status = ANY($2) AND created_at >= $3`,
        [buyer, PAID, sinceTime]);
      const ledgerTotal = rows.reduce((s, r) => s + BigInt(r.amount_paid), 0n);
      const chainTotal = [...chainTx.values()].reduce((s, v) => s + v, 0n);
      const ledgerTx = new Set(rows.map((r) => r.tx_hash?.toLowerCase()).filter(Boolean) as string[]);
      res.json({
        since_block: since.toString(), latest_block: latest.toString(), since_time: sinceTime.toISOString(),
        ledger_total_units: ledgerTotal.toString(), chain_total_units: chainTotal.toString(),
        difference_units: (chainTotal - ledgerTotal).toString(), match: chainTotal === ledgerTotal,
        on_chain_not_in_ledger: [...chainTx.keys()].filter((t) => !ledgerTx.has(t)),
        in_ledger_not_on_chain: [...ledgerTx].filter((t) => !chainTx.has(t)),
        ledger_paid_rows_without_tx: rows.filter((r) => !r.tx_hash).length,
      });
    } catch (e) { fail(res, e); }
  });
}
