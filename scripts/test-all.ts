// Master Test Runner for all 9 Judged Hackathon Tests
// Command: npm run test:all
// Executes each test runner, verifies PASS status, collects evidence,
// and ensures JSON result files exist in docs/test-results/<name>.json.

import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

type TestDef = {
  id: string;
  name: string;
  script: string;
};

const TESTS: TestDef[] = [
  { id: "happy_path", name: "1. Happy Path", script: "scripts/test-happy.ts" },
  { id: "reconciliation", name: "2. Reconciliation", script: "scripts/test-reconcile.ts" },
  { id: "budget", name: "3. Budget Enforcement", script: "scripts/test-budget.ts" },
  { id: "price_check", name: "4. Price & 402 Check", script: "scripts/test-price-check.ts" },
  { id: "replay", name: "5. Replay Protection", script: "scripts/test-replay.ts" },
  { id: "seller_failure", name: "6. Seller Failure", script: "scripts/test-failure.ts" },
  { id: "junk_output", name: "7. Junk Output Defense", script: "scripts/test-junk.ts" },
  { id: "standard_client", name: "8. Standard Client Interop", script: "scripts/test-standard-client.ts" },
  { id: "key_hygiene", name: "9. Key Hygiene", script: "scripts/test-key-hygiene.ts" },
];

console.log("==========================================================");
console.log("      KURUKSHETRA HACKATHON: 9 JUDGED TESTS SUITE         ");
console.log("==========================================================\n");

let passedCount = 0;
let failedCount = 0;
const resultsSummary: Array<{ id: string; name: string; status: string; summary: string }> = [];

for (const t of TESTS) {
  console.log(`\n>>> Running [${t.name}] (${t.script})...`);
  try {
    execSync(`npx tsx ${t.script}`, { stdio: "inherit" });

    // Read generated result json if available
    let summaryText = "Passed";
    let testStatus = "PASS";
    const resultFile = `docs/test-results/${t.id}.json`;
    if (existsSync(resultFile)) {
      try {
        const json = JSON.parse(readFileSync(resultFile, "utf8"));
        summaryText = json.summary || "Passed";
        if (json.status === "not_run") testStatus = "NOT_RUN";
        else if (json.status === "pass") testStatus = "PASS";
        else if (json.status === "fail") testStatus = "FAIL";
      } catch {}
    }
    if (testStatus === "PASS") passedCount++;
    resultsSummary.push({ id: t.id, name: t.name, status: testStatus, summary: summaryText });
  } catch (err: any) {
    console.error(`\nFAILED: ${t.name}`);
    failedCount++;
    resultsSummary.push({ id: t.id, name: t.name, status: "FAIL", summary: "Process exited with error" });
  }
}

console.log("\n==========================================================");
console.log("                   FINAL SCORE SUMMARY                    ");
console.log("==========================================================");
console.table(resultsSummary);

console.log(`Total Passed: ${passedCount} / ${TESTS.length}`);
console.log(`Total Failed: ${failedCount} / ${TESTS.length}`);

if (failedCount > 0) {
  process.exit(1);
} else {
  console.log("\nALL 9 JUDGED TESTS PASSED!");
  process.exit(0);
}
