import "dotenv/config";
import express, { type Request, type Response, type NextFunction } from "express";
import crypto from "node:crypto";
import { 
  NETWORK, 
  USDC, 
  EXPLORER_TX, 
  assertTestnetEnv, 
  requireEnv 
} from "@agent/shared";
import { db, migrate } from "@agent/shared/db";
import { compile, type JsonSchema } from "@agent/shared/schema";

assertTestnetEnv();

const app = express();
const port = Number(process.env.REGISTRY_PORT ?? (process.env.RENDER ? process.env.PORT : 4020));

// Limit body size to 64 KB strictly
app.use(express.json({ limit: "64kb" }));

// 1. Configurable CORS middleware
const corsOrigins = (process.env.CORS_ORIGINS ?? "*")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  if (corsOrigins.includes("*")) {
    res.setHeader("Access-Control-Allow-Origin", "*");
  } else if (origin && corsOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

// 2. Simple in-memory sliding window rate limiter
const rateLimits = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 10_000;
const RATE_LIMIT_MAX = 120; // 120 requests per 10s per IP

app.use((req: Request, res: Response, next: NextFunction) => {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const entry = rateLimits.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.count++;
    if (entry.count > RATE_LIMIT_MAX) {
      res.status(429).json({ error: "rate_limited", details: "Too many requests. Please retry shortly." });
      return;
    }
  }
  next();
});

// 3. Health check
app.get("/health", (_req: Request, res: Response) => {
  res.json({ ok: true, service: "registry", network: NETWORK });
});

// Helper: Calculate reputation for a service ID or service name
async function getServiceReputation(serviceId: string, serviceName?: string): Promise<{ calls: number; success_rate: number | null; median_latency_ms: number | null }> {
  // Evaluated calls: paid, paid_output_rejected, failed_not_charged
  const { rows } = await db().query<{
    total_calls: string;
    paid_calls: string;
    latencies: number[];
  }>(
    `SELECT 
       COUNT(*) FILTER (WHERE status IN ('paid', 'paid_output_rejected', 'failed_not_charged')) AS total_calls,
       COUNT(*) FILTER (WHERE status = 'paid') AS paid_calls,
       ARRAY_AGG(latency_ms ORDER BY latency_ms) FILTER (WHERE status IN ('paid', 'paid_output_rejected', 'failed_not_charged')) AS latencies
     FROM ledger_entries
     WHERE service_id = $1 OR ($2::text IS NOT NULL AND (service_id = $2 OR service_name = $2))`,
    [serviceId, serviceName ?? null]
  );

  const total = Number(rows[0]?.total_calls ?? 0);
  if (total === 0) {
    return { calls: 0, success_rate: null, median_latency_ms: null };
  }

  const paid = Number(rows[0]?.paid_calls ?? 0);
  const success_rate = Number((paid / total).toFixed(4));

  const latencies = rows[0]?.latencies ?? [];
  let median_latency_ms: number | null = null;
  if (latencies.length > 0) {
    const mid = Math.floor(latencies.length / 2);
    median_latency_ms = latencies.length % 2 === 0
      ? Math.round((latencies[mid - 1] + latencies[mid]) / 2)
      : latencies[mid];
  }

  return { calls: total, success_rate, median_latency_ms };
}

// 4. POST /services (Register new seller service)
app.post("/services", async (req: Request, res: Response) => {
  const b = req.body;
  if (!b || typeof b !== "object") {
    res.status(400).json({ error: "bad_request", details: "Body must be a JSON object" });
    return;
  }

  // Network check
  if (b.network !== NETWORK) {
    res.status(400).json({ 
      error: "invalid_network", 
      details: `Network must be ${NETWORK}, got ${b.network}` 
    });
    return;
  }

  // Asset check
  if (typeof b.asset !== "string" || b.asset.toLowerCase() !== USDC.toLowerCase()) {
    res.status(400).json({ 
      error: "invalid_asset", 
      details: `Asset must be USDC (${USDC}), got ${b.asset}` 
    });
    return;
  }

  // Price units check: integer string, 1..100000 (0.10 USDC max cap)
  if (
    typeof b.price_units !== "string" || 
    !/^\d+$/.test(b.price_units) || 
    BigInt(b.price_units) <= 0n || 
    BigInt(b.price_units) > 100_000n
  ) {
    res.status(400).json({ 
      error: "invalid_price_units", 
      details: "price_units must be an integer string between 1 and 100000 base units (0.10 USDC max)" 
    });
    return;
  }

  // Category check
  const VALID_CATEGORIES = ["data", "inference", "scraping", "product-search"];
  if (!VALID_CATEGORIES.includes(b.category)) {
    res.status(400).json({ 
      error: "invalid_category", 
      details: `Category must be one of: ${VALID_CATEGORIES.join(", ")}` 
    });
    return;
  }

  // Method check
  if (b.method !== "GET" && b.method !== "POST") {
    res.status(400).json({ 
      error: "invalid_method", 
      details: "Method must be GET or POST" 
    });
    return;
  }

  // PayTo check (0x 40-hex address)
  if (typeof b.pay_to !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(b.pay_to)) {
    res.status(400).json({ 
      error: "invalid_pay_to", 
      details: "pay_to must be a valid 20-byte EVM address (0x...)" 
    });
    return;
  }

  // Endpoint URL check - NOTE: Never fetch the URL during registration (SSRF defense)
  try {
    const parsedUrl = new URL(b.endpoint_url);
    if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
      throw new Error("Protocol must be http or https");
    }
    if (!parsedUrl.hostname) {
      throw new Error("Missing hostname");
    }
  } catch {
    res.status(400).json({ 
      error: "invalid_endpoint_url", 
      details: "endpoint_url must be a valid HTTP or HTTPS URL" 
    });
    return;
  }

  // Name check
  if (typeof b.name !== "string" || b.name.trim().length === 0 || b.name.length > 100) {
    res.status(400).json({ 
      error: "invalid_name", 
      details: "name must be a non-empty string under 100 characters" 
    });
    return;
  }

  // Validate input_schema as valid JSON Schema (must be an object, not array or primitive)
  if (!b.input_schema || typeof b.input_schema !== "object" || Array.isArray(b.input_schema)) {
    res.status(400).json({ 
      error: "invalid_input_schema", 
      details: "input_schema must be a valid JSON Schema object" 
    });
    return;
  }
  try {
    compile(b.input_schema as JsonSchema);
  } catch (err: any) {
    res.status(400).json({ 
      error: "invalid_input_schema", 
      details: `input_schema is not valid JSON Schema: ${err.message}` 
    });
    return;
  }

  // Validate output_schema as valid JSON Schema (must be an object, not array or primitive)
  if (!b.output_schema || typeof b.output_schema !== "object" || Array.isArray(b.output_schema)) {
    res.status(400).json({ 
      error: "invalid_output_schema", 
      details: "output_schema must be a valid JSON Schema object" 
    });
    return;
  }
  try {
    compile(b.output_schema as JsonSchema);
  } catch (err: any) {
    res.status(400).json({ 
      error: "invalid_output_schema", 
      details: `output_schema is not valid JSON Schema: ${err.message}` 
    });
    return;
  }

  // Server always generates its own ID and timestamp; client overrides are ignored
  const id = crypto.randomUUID();
  const description = typeof b.description === "string" ? b.description.slice(0, 2000) : "";

  try {
    const { rows } = await db().query(
      `INSERT INTO services (
         id, name, category, endpoint_url, method, price_units,
         asset, network, pay_to, input_schema, output_schema, description
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (endpoint_url) DO UPDATE SET
         name = EXCLUDED.name,
         category = EXCLUDED.category,
         method = EXCLUDED.method,
         price_units = EXCLUDED.price_units,
         asset = EXCLUDED.asset,
         network = EXCLUDED.network,
         pay_to = EXCLUDED.pay_to,
         input_schema = EXCLUDED.input_schema,
         output_schema = EXCLUDED.output_schema,
         description = EXCLUDED.description
       RETURNING *`,
      [
        id,
        b.name,
        b.category,
        b.endpoint_url,
        b.method,
        b.price_units,
        USDC,
        NETWORK,
        b.pay_to,
        JSON.stringify(b.input_schema),
        JSON.stringify(b.output_schema),
        description,
      ]
    );

    const s = rows[0];
    const rep = await getServiceReputation(s.id, s.name);

    res.status(201).json({
      id: s.id,
      name: s.name,
      category: s.category,
      endpoint_url: s.endpoint_url,
      method: s.method,
      price_units: s.price_units.toString(),
      asset: s.asset,
      network: s.network,
      pay_to: s.pay_to,
      input_schema: s.input_schema,
      output_schema: s.output_schema,
      description: s.description,
      created_at: s.created_at.toISOString(),
      reputation: rep,
    });
  } catch (err: any) {
    res.status(500).json({ error: "database_error", details: err.message });
  }
});

// 5. GET /services (Search, filter by category/max_price, sort, and reputation)
app.get("/services", async (req: Request, res: Response) => {
  const { category, max_price, sort } = req.query;

  const conditions: string[] = [];
  const params: any[] = [];

  if (typeof category === "string" && category.trim()) {
    params.push(category.trim());
    conditions.push(`category = $${params.length}`);
  }

  if (typeof max_price === "string" && /^\d+$/.test(max_price.trim())) {
    params.push(max_price.trim());
    conditions.push(`price_units <= $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  try {
    const { rows } = await db().query(`SELECT * FROM services ${whereClause} ORDER BY created_at DESC`, params);

    // Compute reputation for each service
    const services = await Promise.all(
      rows.map(async (s) => {
        const rep = await getServiceReputation(s.id, s.name);
        return {
          id: s.id,
          name: s.name,
          category: s.category,
          endpoint_url: s.endpoint_url,
          method: s.method,
          price_units: s.price_units.toString(),
          asset: s.asset,
          network: s.network,
          pay_to: s.pay_to,
          input_schema: s.input_schema,
          output_schema: s.output_schema,
          description: s.description,
          created_at: s.created_at.toISOString(),
          reputation: rep,
        };
      })
    );

    // Sort in memory if requested
    if (sort === "price") {
      services.sort((a, b) => (BigInt(a.price_units) < BigInt(b.price_units) ? -1 : 1));
    } else if (sort === "reputation") {
      services.sort((a, b) => {
        const repA = a.reputation.success_rate ?? -1;
        const repB = b.reputation.success_rate ?? -1;
        return repB - repA;
      });
    } else if (sort === "latency") {
      services.sort((a, b) => {
        const latA = a.reputation.median_latency_ms ?? 999999;
        const latB = b.reputation.median_latency_ms ?? 999999;
        return latA - latB;
      });
    }

    res.json({ services });
  } catch (err: any) {
    res.status(500).json({ error: "database_error", details: err.message });
  }
});

// 6. GET /services/:id (Single listing)
app.get("/services/:id", async (req: Request, res: Response) => {
  try {
    const { rows } = await db().query(`SELECT * FROM services WHERE id = $1`, [req.params.id]);
    if (rows.length === 0) {
      res.status(404).json({ error: "not_found", details: "Service not found" });
      return;
    }
    const s = rows[0];
    const rep = await getServiceReputation(s.id, s.name);

    res.json({
      id: s.id,
      name: s.name,
      category: s.category,
      endpoint_url: s.endpoint_url,
      method: s.method,
      price_units: s.price_units.toString(),
      asset: s.asset,
      network: s.network,
      pay_to: s.pay_to,
      input_schema: s.input_schema,
      output_schema: s.output_schema,
      description: s.description,
      created_at: s.created_at.toISOString(),
      reputation: rep,
    });
  } catch (err: any) {
    res.status(500).json({ error: "database_error", details: err.message });
  }
});

// 7. GET /ledger (Newest first, limitable)
app.get("/ledger", async (req: Request, res: Response) => {
  const limit = Math.min(Math.max(Number(req.query.limit ?? 100), 1), 1000);

  try {
    const { rows } = await db().query(
      `SELECT id, created_at, buyer, service_id, service_name,
              listed_price, asked_price, amount_paid, tx_hash,
              explorer_url, status, latency_ms, reason
       FROM ledger_entries
       ORDER BY created_at DESC, id DESC
       LIMIT $1`,
      [limit]
    );

    const entries = rows.map((r) => ({
      id: String(r.id),
      created_at: r.created_at.toISOString(),
      buyer: r.buyer,
      service_id: r.service_id,
      service_name: r.service_name,
      listed_price: r.listed_price.toString(),
      asked_price: r.asked_price != null ? r.asked_price.toString() : null,
      amount_paid: r.amount_paid.toString(),
      tx_hash: r.tx_hash ?? null,
      explorer_url: r.explorer_url ?? (r.tx_hash ? `${EXPLORER_TX}${r.tx_hash}` : null),
      status: r.status,
      latency_ms: Number(r.latency_ms ?? 0),
      reason: r.reason ?? null,
    }));

    res.json({ entries });
  } catch (err: any) {
    res.status(500).json({ error: "database_error", details: err.message });
  }
});

// 8. GET /ledger/summary
app.get("/ledger/summary", async (_req: Request, res: Response) => {
  try {
    const { rows } = await db().query(`
      SELECT 
        status,
        COUNT(*)::text AS status_count,
        COALESCE(SUM(amount_paid::numeric) FILTER (WHERE status IN ('paid', 'paid_output_rejected')), 0)::text AS status_units
      FROM ledger_entries
      GROUP BY status
    `);

    const by_status: Record<string, { count: number; units: string }> = {
      paid: { count: 0, units: "0" },
      paid_output_rejected: { count: 0, units: "0" },
      refused: { count: 0, units: "0" },
      failed_not_charged: { count: 0, units: "0" },
    };

    let total_calls = 0;
    let total_paid_units = 0n;

    for (const r of rows) {
      const c = Number(r.status_count);
      const u = BigInt(r.status_units);
      total_calls += c;
      if (r.status === "paid" || r.status === "paid_output_rejected") {
        total_paid_units += u;
        by_status[r.status] = { count: c, units: u.toString() };
      } else {
        by_status[r.status] = { count: c, units: "0" };
      }
    }

    res.json({
      total_calls,
      total_paid_units: total_paid_units.toString(),
      by_status,
    });
  } catch (err: any) {
    res.status(500).json({ error: "database_error", details: err.message });
  }
});

// 9. Buyer Mock API (per API_CONTRACT.md, until full buyer agent is deployed)
const mockTasks = new Map<string, any>();

app.post("/tasks", (req: Request, res: Response) => {
  const { task, budget_units, max_concurrency } = req.body ?? {};
  if (!task || !budget_units) {
    res.status(400).json({ error: "bad_request", details: "task and budget_units required" });
    return;
  }
  const run_id = crypto.randomUUID();
  mockTasks.set(run_id, {
    run_id,
    status: "running",
    budget_units: budget_units.toString(),
    reserved_units: "0",
    spent_units: "0",
    steps: [],
    explanation: null,
    stop_reason: null,
  });
  res.status(202).json({ run_id });
});

app.get("/tasks/:run_id", (req: Request, res: Response) => {
  const runId = Array.isArray(req.params.run_id) ? req.params.run_id[0] : req.params.run_id;
  const task = mockTasks.get(runId);
  if (!task) {
    res.status(404).json({ error: "not_found", details: "Task run not found" });
    return;
  }
  res.json(task);
});

// Run migrations on startup and start server
await migrate();

app.listen(port, () => {
  console.log(`registry listening on :${port}, network ${NETWORK}, asset ${USDC}`);
});
