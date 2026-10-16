// Dev console smoke test: starts the buyer on a spare port, checks /console and every /dev/* shape,
// and that no secret value from .env appears in any response. Needs Postgres; sellers not required.
import "dotenv/config";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const PORT = 4039;
const base = `http://127.0.0.1:${PORT}`;
const root = fileURLToPath(new URL("../../../../", import.meta.url));
let failures = 0;
const check = (ok: boolean, l: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${l}`); if (!ok) failures++; };

// Every secret-looking env value, with and without 0x.
const secrets = Object.entries(process.env)
  .filter(([k, v]) => /(PRIVATE_KEY|API_KEY|SECRET)$/.test(k) && v && v.length >= 16)
  .flatMap(([k, v]) => [[k, v!], [k, v!.replace(/^0x/i, "")]] as [string, string][]);

// A leftover server on the port would be tested instead of this code.
if (await fetch(`${base}/health`).then(() => true, () => false)) { console.error(`port ${PORT} busy; stop the old server first`); process.exit(1); }
const child = spawn("npx", ["tsx", "apps/buyer/src/server.ts"], {
  detached: true, // own process group, so kill(-pid) also stops the tsx grandchild
  cwd: root, env: { ...process.env, PORT: String(PORT), REGISTRY_FIXTURE: "1", ENABLE_DEV_CONSOLE: "1" }, stdio: ["ignore", "pipe", "pipe"],
});
let out = "";
child.stdout.on("data", (d) => (out += d));
child.stderr.on("data", (d) => (out += d));
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${base}/health`)).ok) break; } catch { /* starting */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  const bodies: string[] = [];
  const get = async (path: string) => {
    const r = await fetch(base + path);
    const text = await r.text();
    bodies.push(text);
    return { r, text, json: () => JSON.parse(text) };
  };
  const isUnits = (x: unknown) => typeof x === "string" && /^-?\d+$/.test(x);

  const c = await get("/console");
  check(c.r.status === 200 && /Agent Economy console/.test(c.text) && /default-src 'self'/.test(c.r.headers.get("content-security-policy") ?? ""), "GET /console 200 with CSP");
  for (const f of ["/console/app.js", "/console/style.css"]) check((await get(f)).r.status === 200, `GET ${f} 200`);

  const w = (await get("/dev/wallet")).json();
  check(/^0x[0-9a-fA-F]{40}$/.test(w.address) && isUnits(w.usdc_units) && isUnits(w.eth_wei) && w.network === "eip155:84532" && w.network_name === "Base Sepolia", "/dev/wallet shape");
  const l = (await get("/dev/ledger?limit=5")).json();
  check(Array.isArray(l.rows) && l.rows.length <= 5 && l.rows.every((r: Record<string, unknown>) =>
    typeof r.status === "string" && isUnits(r.amount_paid) && isUnits(r.listed_price) &&
    (r.tx_hash ? r.explorer_url === `https://sepolia.basescan.org/tx/${r.tx_hash}` : r.explorer_url === null)), `/dev/ledger shape (${l.rows.length} rows)`);
  const s = (await get("/dev/summary")).json();
  check(Number.isInteger(s.total_calls) && isUnits(s.total_paid_units) && typeof s.by_status === "object", "/dev/summary shape");
  const sv = (await get("/dev/services")).json();
  check(sv.source === "fixture" && Array.isArray(sv.services) && sv.services.length > 0 && sv.services.every((x: Record<string, unknown>) => isUnits(x.price_units) && typeof x.category === "string"), `/dev/services shape (${sv.services.length})`);
  const rc = (await get("/dev/reconcile")).json();
  check(isUnits(rc.ledger_total_units) && isUnits(rc.chain_total_units) && isUnits(rc.difference_units) && typeof rc.match === "boolean" &&
    Array.isArray(rc.on_chain_not_in_ledger) && Array.isArray(rc.in_ledger_not_on_chain), `/dev/reconcile shape (match=${rc.match}, diff ${rc.difference_units}${rc.detail ? `, error ${String(rc.detail).replace(/\n+/g, " ").slice(0, 400)}` : ""})`);
  check((await get("/dev/reconcile?since_block=1")).r.status === 400, "/dev/reconcile rejects a huge range");

  const leaks = secrets.filter(([, v]) => bodies.some((b) => b.toLowerCase().includes(v.toLowerCase()))).map(([k]) => k);
  check(secrets.length > 0 && leaks.length === 0, `no secret value in any response (${secrets.length / 2} secrets checked)${leaks.length ? `: LEAKED ${[...new Set(leaks)].join(",")}` : ""}`);
  check(!secrets.some(([, v]) => out.toLowerCase().includes(v.toLowerCase())), "no secret value in server logs");
} finally {
  try { process.kill(-child.pid!, "SIGTERM"); } catch { child.kill(); }
}
console.log(failures ? `\n${failures} check(s) FAILED` : "\nALL CHECKS PASSED");
process.exit(failures ? 1 : 0);
