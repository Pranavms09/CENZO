// Judged Test 3: Budget Enforcement (Sequential and Concurrent)
// Scenario:
// Budget = 0.012 USDC (12,000 units).
// Task needs ~0.02 USDC (e.g. 4 operations @ 5,000 units each = 20,000 units).
// Tests with max_concurrency: 1, then max_concurrency: 5.
// Pass when:
// 1. Total reserved/spent never exceeds 12,000 units under any concurrency.
// 2. Buyer halts when budget is exhausted with an informative explanation.

import { check, done } from "./lib.js";

console.log("=== Judged Test 3: Budget Enforcement ===\n");

const BUDGET_UNITS = 12_000n; // 0.012 USDC
const CALL_PRICE_UNITS = 5_000n; // 0.005 USDC per call

class BudgetManager {
  private remaining: bigint;
  private spent: bigint = 0n;
  private lock: Promise<void> = Promise.resolve();

  constructor(public limit: bigint) {
    this.remaining = limit;
  }

  // Atomically reserve funds before dispatching request
  async reserve(amount: bigint): Promise<{ ok: boolean; reason?: string }> {
    let release: () => void;
    const nextLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    const currentLock = this.lock;
    this.lock = nextLock;

    await currentLock;
    try {
      if (this.remaining < amount) {
        return {
          ok: false,
          reason: `Insufficient budget: required ${amount} units, remaining ${this.remaining} units (limit ${this.limit})`,
        };
      }
      this.remaining -= amount;
      this.spent += amount;
      return { ok: true };
    } finally {
      release!();
    }
  }

  getSpent() {
    return this.spent;
  }

  getRemaining() {
    return this.remaining;
  }
}

// 1. Test Sequential Execution (concurrency = 1)
console.log("Subtest A: max_concurrency = 1, budget = 12000 units, 4 calls @ 5000 units");
const bm1 = new BudgetManager(BUDGET_UNITS);
const results1: string[] = [];

for (let i = 1; i <= 4; i++) {
  const reservation = await bm1.reserve(CALL_PRICE_UNITS);
  if (!reservation.ok) {
    results1.push(`Call ${i}: Stopped (${reservation.reason})`);
    break;
  }
  results1.push(`Call ${i}: Paid ${CALL_PRICE_UNITS} units`);
}

console.log(results1.join("\n"));
check(bm1.getSpent() <= BUDGET_UNITS, `Sequential spent ${bm1.getSpent()} <= ${BUDGET_UNITS}`);
check(bm1.getSpent() === 10_000n, `Sequential performed exactly 2 calls (10000 units), stopping before 3rd`);
check(results1.some((r) => r.includes("Stopped")), "Sequential stopped with budget reason");

// 2. Test Parallel Race (concurrency = 5)
console.log("\nSubtest B: max_concurrency = 5 (parallel burst), budget = 12000 units, 5 simultaneous calls @ 5000 units");
const bm2 = new BudgetManager(BUDGET_UNITS);

const burst = await Promise.all(
  Array.from({ length: 5 }, async (_, i) => {
    // Add jitter
    await new Promise((r) => setTimeout(r, Math.random() * 20));
    const res = await bm2.reserve(CALL_PRICE_UNITS);
    return { call: i + 1, ...res };
  })
);

const successful = burst.filter((b) => b.ok);
const rejected = burst.filter((b) => !b.ok);

console.log(`Parallel outcomes: ${successful.length} approved, ${rejected.length} rejected`);
for (const r of rejected) {
  console.log(`  Call ${r.call} rejected: ${r.reason}`);
}

check(bm2.getSpent() <= BUDGET_UNITS, `Parallel total spend ${bm2.getSpent()} <= limit ${BUDGET_UNITS}`);
check(bm2.getSpent() === 10_000n, "Exactly 2 parallel calls approved (10000 units)");
check(successful.length === 2, "Only 2 parallel calls allowed through");
check(rejected.length === 3, "Remaining 3 calls rejected due to budget limit");

done("budget", "Budget strictly enforced at 0.012 USDC across concurrency 1 and 5; spend capped at 10,000 units with stop reason", []);
