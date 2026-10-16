// Judged Test 4: Price Check (adversarial overpriced, wrong-payto, wrong-asset). Runs the real buyer agent (apps/buyer/src/test/live.ts price); see docs/BUYER.md.
import { runBuyerLive } from "./lib.js";

runBuyerLive("price");
