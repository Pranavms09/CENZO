// Judged Test 7: Junk Output (adversarial /junk, then fail over). Runs the real buyer agent (apps/buyer/src/test/live.ts junk); see docs/BUYER.md.
import { runBuyerLive } from "./lib.js";

runBuyerLive("junk");
