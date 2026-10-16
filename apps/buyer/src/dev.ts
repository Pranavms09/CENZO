// Read-only dev endpoints and the static dev console. Never returns keys. Enabled by ENABLE_DEV_CONSOLE
// (default on, except on Render where RENDER is set). Replaced later by the React dashboard.
import express, { type Express } from "express";
import { fileURLToPath } from "node:url";
import { createPublicClient, http, type Address, type PublicClient } from "viem";
import { baseSepolia } from "viem/chains";
import { EXPLORER_TX, NETWORK, RPC_URL } from "@agent/shared";
import { db } from "@agent/shared/db";
import { reconcile } from "@agent/shared/reconcile";
import { usdcBalanceOf } from "./chain.js";
import type { Category } from "./listing.js";
import type { Registry } from "./registry.js";

export const devConsoleEnabled = (env = process.env) => (env.ENABLE_DEV_CONSOLE ?? (env.RENDER ? "0" : "1")) === "1";

const CONSOLE_DIR = fileURLToPath(new URL("../console/", import.meta.url));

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
    const q = String(req.query.since_block ?? "");
    if (q && !/^\d+$/.test(q)) return res.status(400).json({ error: "since_block must be a block number" });
    try {
      res.json(await reconcile(pub as PublicClient, buyer, q ? BigInt(q) : undefined));
    } catch (e) {
      const m = (e as Error).message;
      res.status(/too far back|after latest/.test(m) ? 400 : 502).json({ error: "reconcile_failed", detail: m });
    }
  });
}
