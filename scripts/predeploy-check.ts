// Pre-deploy gate: secret scan, unit tests, .env.example coverage, VITE_ names, render.yaml free of secret values.
// Prints names and file locations only, never values. Run: npm run predeploy
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const SECRET_NAME = /(PRIVATE_KEY|API_KEY|_SECRET|_TOKEN|PASSWORD|DATABASE_URL)$/;
// Firebase web config is public by design (identifies the project; access is enforced by Firebase rules).
const PUBLIC_VITE = new Set(["VITE_FIREBASE_API_KEY"]);
const PLATFORM = new Set(["RENDER", "NODE_ENV"]); // set by the host, not by us

const rows: [string, boolean, string][] = [];
const run = (label: string, cmd: string, args: string[]) => {
  const r = spawnSync(cmd, args, { stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
  const tail = `${r.stdout}${r.stderr}`.trim().split("\n").slice(-1)[0] ?? "";
  rows.push([label, r.status === 0, tail.replace(/\x1b\[[0-9;]*m/g, "").slice(0, 100)]);
};

run("npm run scan", "npm", ["run", "-s", "scan"]);
run("seller unit tests", "npx", ["tsx", "scripts/test-service.ts"]);
run("buyer unit tests", "npx", ["tsx", "apps/buyer/src/test/unit.ts"]);
run("facilitator unit tests", "npx", ["tsx", "apps/facilitator/src/test/policy.ts"]);

// Every env var a deployed service reads (non-test sources) must be named in .env.example.
const walk = (d: string, out: string[] = []): string[] => {
  for (const e of readdirSync(d)) {
    const p = join(d, e);
    if (statSync(p).isDirectory()) { if (e !== "test" && e !== "node_modules") walk(p, out); }
    else if (p.endsWith(".ts")) out.push(p);
  }
  return out;
};
const sources = ["apps/registry/src", "apps/seller/src", "apps/buyer/src", "apps/facilitator/src", "packages/shared/src"].flatMap((d) => walk(d));
const read = new Map<string, string>(); // name -> first file
for (const f of sources) {
  const s = readFileSync(f, "utf8");
  for (const m of s.matchAll(/\benv\.([A-Z][A-Z0-9_]+)|(?:requireEnv|requireAddress|intEnv)\("([A-Z][A-Z0-9_]+)"/g)) {
    const n = m[1] ?? m[2];
    if (!PLATFORM.has(n) && !read.has(n)) read.set(n, f);
  }
}
const example = readFileSync(".env.example", "utf8");
const listed = (n: string) => new RegExp(`^#?\\s*${n}=`, "m").test(example);
const missing = [...read].filter(([n]) => !listed(n));
rows.push([".env.example lists every var read", !missing.length, missing.map(([n, f]) => `${n} (${f})`).join(", ") || `${read.size} vars`]);
const sellerUrls = ["SELLER_DATA_URL", "SELLER_SCRAPING_URL", "SELLER_INFERENCE_URL"].filter((n) => !listed(n));
rows.push([".env.example lists seller public URLs", !sellerUrls.length, sellerUrls.join(", ") || "ok"]);

// No VITE_ variable may carry a secret-looking name: VITE_ values are baked into the public bundle.
const viteFiles = [...walk("apps/dashboard/src"), ...["apps/dashboard/.env.example"].filter(existsSync)];
const vite = new Set<string>();
for (const f of viteFiles) for (const m of readFileSync(f, "utf8").matchAll(/\b(VITE_[A-Z0-9_]+)/g)) vite.add(m[1]);
const badVite = [...vite].filter((n) => SECRET_NAME.test(n) && !PUBLIC_VITE.has(n));
rows.push(["no secret-named VITE_ var", !badVite.length, badVite.join(", ") || [...vite].sort().join(" ")]);

// render.yaml: secret-named keys must be sync:false or fromDatabase; no literal key/token material anywhere.
const yaml = readFileSync("render.yaml", "utf8").split("\n");
const yamlBad: string[] = [];
yaml.forEach((l, i) => {
  const k = l.match(/-\s*key:\s*([A-Z0-9_]+)/)?.[1];
  if (k && SECRET_NAME.test(k) && /^\s*value:/.test(yaml[i + 1] ?? "")) yamlBad.push(`${k} has a value (line ${i + 2})`);
  if (/0x[0-9a-fA-F]{64}|AIza[0-9A-Za-z_-]{20,}|postgres(ql)?:\/\/|sk-[A-Za-z0-9]{20,}/.test(l)) yamlBad.push(`secret-like literal on line ${i + 1}`);
});
rows.push(["render.yaml has no secret value", !yamlBad.length, yamlBad.join("; ") || "all secrets sync:false"]);

const w = Math.max(...rows.map((r) => r[0].length));
console.log("\n== predeploy ==");
for (const [label, ok, detail] of rows) console.log(`${ok ? "PASS" : "FAIL"}  ${label.padEnd(w)}  ${detail}`);
const failed = rows.filter((r) => !r[1]).length;
console.log(failed ? `${failed} FAILED` : "ALL PASS");
process.exitCode = failed ? 1 : 0;
