// Dev console. All data goes into the DOM via textContent / createElement (never innerHTML).
"use strict";
const $ = (id) => document.getElementById(id);

// ---- money: BigInt only ----------------------------------------------------
function fmt(units) {
  if (units === null || units === undefined || !/^-?\d+$/.test(String(units))) return "–";
  let u = BigInt(units); const neg = u < 0n; if (neg) u = -u;
  const s = `${u / 1000000n}.${(u % 1000000n).toString().padStart(6, "0")}`;
  return `${neg ? "-" : ""}${s} USDC`;
}
function toUnits(usdc) {
  const m = String(usdc).trim().match(/^(\d+)(?:\.(\d{0,6}))?$/);
  if (!m) throw new Error("budget must be a USDC amount with at most 6 decimals, e.g. 0.05");
  return (BigInt(m[1]) * 1000000n + BigInt((m[2] || "").padEnd(6, "0"))).toString();
}

// ---- DOM helpers -----------------------------------------------------------
function el(tag, opts = {}, ...kids) {
  const e = document.createElement(tag);
  if (opts.text !== undefined) e.textContent = String(opts.text);
  if (opts.cls) e.className = opts.cls;
  if (opts.title) e.title = String(opts.title);
  for (const k of kids) if (k) e.append(k);
  return e;
}
const money = (units, cls = "num") => el("td", { text: fmt(units), title: units === null ? "" : `${units} units`, cls });
const badge = (status) => el("span", { text: status, cls: `badge ${/^[a-z_]+$/.test(status) ? status : ""}` });
function txLink(hash, url) {
  if (!hash) return document.createTextNode("–");
  const a = el("a", { text: `${hash.slice(0, 10)}…${hash.slice(-6)}`, title: hash });
  a.href = url || `https://sepolia.basescan.org/tx/${encodeURIComponent(hash)}`;
  a.target = "_blank"; a.rel = "noopener noreferrer";
  return a;
}
function fill(tbody, rows) { tbody.replaceChildren(...rows); }

// ---- errors ----------------------------------------------------------------
const errs = new Map();
function setError(key, msg) {
  if (msg) errs.set(key, msg); else errs.delete(key);
  $("errors").replaceChildren(...[...errs.values()].map((m) => el("div", { text: m })));
}
async function api(path, init) {
  const r = await fetch(path, init);
  let body; try { body = await r.json(); } catch { body = null; }
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}${body && (body.detail || body.error) ? ` ${body.detail || body.error}` : ""}`);
  return body;
}
async function guarded(key, fn) {
  try { await fn(); setError(key, null); } catch (e) { setError(key, e.message); }
}

// ---- header ----------------------------------------------------------------
let fullAddr = "";
async function loadWallet() {
  const w = await api("/dev/wallet");
  fullAddr = w.address;
  $("addr").textContent = `${w.address.slice(0, 6)}…${w.address.slice(-4)}`;
  $("addr").title = w.address;
  $("bal").textContent = fmt(w.usdc_units);
  $("bal").title = `${w.usdc_units} units`;
  $("eth").textContent = `(${w.network_name}, ${w.eth_wei} wei ETH)`;
}
$("copy").onclick = () => navigator.clipboard?.writeText(fullAddr);

// ---- ledger + summary ------------------------------------------------------
async function loadLedger() {
  const [{ rows }, s] = await Promise.all([api("/dev/ledger?limit=100"), api("/dev/summary")]);
  fill($("ledger"), rows.map((r) => el("tr", { title: r.reason || "" },
    el("td", { text: new Date(r.created_at).toLocaleTimeString(), title: r.created_at }),
    el("td", { text: r.service_name, title: r.service_id }),
    money(r.listed_price), money(r.asked_price), money(r.amount_paid),
    el("td", {}, txLink(r.tx_hash, r.explorer_url)),
    el("td", {}, badge(r.status)),
    el("td", { text: r.latency_ms === null ? "–" : `${r.latency_ms} ms`, cls: "num" }))));
  const parts = [el("span", { text: `${s.total_calls} calls` }), el("span", { text: `paid total ${fmt(s.total_paid_units)}`, title: `${s.total_paid_units} units` })];
  for (const [k, v] of Object.entries(s.by_status)) {
    const b = badge(k); b.textContent = `${k}: ${v.count} (${fmt(v.units)})`; b.title = `${v.units} units`; parts.push(b);
  }
  $("summary").replaceChildren(...parts);
}

// ---- reconcile -------------------------------------------------------------
async function loadReconcile() {
  $("recompute").disabled = true;
  try {
    const r = await api("/dev/reconcile");
    $("rl").textContent = fmt(r.ledger_total_units); $("rl").title = `${r.ledger_total_units} units`;
    $("rc").textContent = fmt(r.chain_total_units); $("rc").title = `${r.chain_total_units} units`;
    $("rd").textContent = fmt(r.difference_units); $("rd").title = `${r.difference_units} units`;
    $("rbadge").textContent = r.match ? "match" : "MISMATCH";
    $("rbadge").className = `badge ${r.match ? "match" : "mismatch"}`;
    $("rrange").textContent = `blocks ${r.since_block}–${r.latest_block} (since ${new Date(r.since_time).toLocaleString()})`;
    const items = [
      ...r.on_chain_not_in_ledger.map((t) => el("li", { text: "on chain, not in ledger: " }, txLink(t))),
      ...r.in_ledger_not_on_chain.map((t) => el("li", { text: "in ledger, not on chain: " }, txLink(t))),
    ];
    if (r.ledger_paid_rows_without_tx) items.push(el("li", { text: `${r.ledger_paid_rows_without_tx} paid ledger row(s) without a tx hash` }));
    $("unmatched").replaceChildren(...(items.length ? items : [el("li", { text: "no unmatched transactions", cls: "muted" })]));
  } finally { $("recompute").disabled = false; }
}
$("recompute").onclick = () => guarded("reconcile", loadReconcile);

// ---- services --------------------------------------------------------------
async function loadServices() {
  const { services, source } = await api("/dev/services");
  fill($("services"), services.map((s) => el("tr", { title: s.description || "" },
    el("td", { text: s.name, title: s.id }), el("td", { text: s.category }), money(s.price_units),
    el("td", { text: s.calls && s.success_rate !== null ? `${(s.success_rate * 100).toFixed(1)}% of ${s.calls}` : "no history" }),
    el("td", { text: s.median_latency_ms === null ? "–" : `${s.median_latency_ms} ms`, cls: "num" }),
    el("td", { text: `${s.method} ${s.endpoint_url}`, cls: "mono" }))));
  $("ssource").textContent = `source: ${source}`;
}

// ---- run a task ------------------------------------------------------------
let poll = null;
$("run").onclick = () => guarded("run", async () => {
  const body = { task: $("task").value, budget_units: toUnits($("budget").value), max_concurrency: Number($("conc").value) };
  const specText = $("spec").value.trim();
  if (specText) { try { body.spec = JSON.parse(specText); } catch { throw new Error("spec override is not valid JSON"); } }
  $("run").disabled = true;
  try {
    const { run_id } = await api("/tasks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    $("runid").textContent = `run ${run_id}`;
    $("runview").hidden = false;
    clearInterval(poll);
    poll = setInterval(() => guarded("poll", () => pollRun(run_id)), 1000);
    await pollRun(run_id);
  } finally { $("run").disabled = false; }
});
async function pollRun(id) {
  const r = await api(`/tasks/${encodeURIComponent(id)}`);
  $("rstatus").textContent = r.status; $("rstatus").className = `badge ${r.status}`;
  const b = BigInt(r.budget_units), sp = BigInt(r.spent_units), rs = BigInt(r.reserved_units);
  const pct = (x) => (b > 0n ? Number((x * 10000n) / b) / 100 : 0);
  $("bar").children[0].style.width = `${pct(sp)}%`;
  $("bar").children[1].style.width = `${pct(rs)}%`;
  $("barlabel").textContent = `spent ${fmt(r.spent_units)} · reserved ${fmt(r.reserved_units)} · remaining ${fmt((b - sp - rs).toString())} of ${fmt(r.budget_units)}`;
  fill($("steps"), r.steps.map((s) => el("tr", {},
    el("td", { text: s.service_name }), el("td", {}, badge(s.status)), money(s.units),
    el("td", {}, txLink(s.tx_hash)), el("td", { text: s.reason || "", cls: "muted" }))));
  $("explain").textContent = r.explanation || "";
  $("stop").textContent = r.stop_reason ? `Stop reason: ${r.stop_reason}` : "";
  if (r.status !== "running") { clearInterval(poll); poll = null; }
}

// ---- refresh loops ---------------------------------------------------------
const every = (ms, key, fn) => { guarded(key, fn); setInterval(() => guarded(key, fn), ms); };
every(5000, "wallet", loadWallet);
every(3000, "ledger", loadLedger);
every(30000, "services", loadServices);
guarded("reconcile", loadReconcile);
