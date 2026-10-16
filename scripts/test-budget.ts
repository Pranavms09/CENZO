// Judged Test 3: Budget (12000 units at max_concurrency 1 and 5). Runs the real buyer agent (apps/buyer/src/test/live.ts budget); see docs/BUYER.md.
import { runBuyerLive } from "./lib.js";

runBuyerLive("budget");
