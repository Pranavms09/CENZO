// Judged Test 9: Key Hygiene
// Verifies no private keys, API keys, or database credentials exist in:
// 1. Working tree (tracked and untracked unignored files)
// 2. Git commit history
// 3. logs/ directory (if exists)
// 4. Built frontend bundle (apps/dashboard/dist/ if exists)

import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { check, done } from "./lib.js";

console.log("=== Judged Test 9: Key Hygiene ===\n");

let scannedFiles = 0;
// Same rule as .gitleaks.toml: 64-hex only when assigned to a key-like name. Bare 64-hex is a tx hash, nonce or
// signed tx (public). Exact key values in logs/ are already checked by npm run scan (scripts/scan-secrets.ts).
const SECRET_REGEX = /((private[_-]?key|priv[_-]?key|\bpk|secret)["']?\s*[:=]\s*["']?(0x)?[0-9a-fA-F]{64}\b|AIzaSy[0-9A-Za-z_-]{33}|postgres:\/\/[^:]+:[^@]+@)/i;

// 1. Run official scan script (gitleaks on staged/working tree + commit history + exact-value scan)
let scanScriptPassed = false;
try {
  const out = execSync("npm run scan", { encoding: "utf8", stdio: "pipe" });
  console.log(out.split("\n").filter((l) => l.includes("INF") || l.includes("scan-secrets") || l.includes("leak")).join("\n"));
  scanScriptPassed = true;
} catch (e: any) {
  console.error("npm run scan failed:", e.stdout || e.message);
  scanScriptPassed = false;
}
check(scanScriptPassed, "Repository secret scan (gitleaks + exact-value match) clean");

// 2. Scan logs/ if present
let logsClean = true;
if (existsSync("logs")) {
  const scanDir = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const full = `${dir}/${f}`;
      if (statSync(full).isDirectory()) scanDir(full);
      else {
        scannedFiles++;
        const content = readFileSync(full, "utf8");
        if (SECRET_REGEX.test(content)) {
          console.error(`LEAK DETECTED in log file: ${full}`);
          logsClean = false;
        }
      }
    }
  };
  scanDir("logs");
}
check(logsClean, "logs/ directory contains zero raw private keys or credentials");

// 3. Scan apps/dashboard/dist if built
let distClean = true;
if (existsSync("apps/dashboard/dist")) {
  const scanDir = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const full = `${dir}/${f}`;
      if (statSync(full).isDirectory()) scanDir(full);
      else {
        scannedFiles++;
        const content = readFileSync(full, "utf8");
        if (SECRET_REGEX.test(content)) {
          console.error(`LEAK DETECTED in build artifact: ${full}`);
          distClean = false;
        }
      }
    }
  };
  scanDir("apps/dashboard/dist");
}
check(distClean, "Dashboard build output (dist/) contains zero private keys or secrets");

done("key_hygiene", "Full repository, commit history, and runtime logs scanned with 0 secrets found", []);
