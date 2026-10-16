// Facilitator policy and queue unit tests (no network).
import { SerialQueue, checkRequest } from "../policy.js";

let failures = 0;
const check = (ok: boolean, l: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${l}`); if (!ok) failures++; };
const NET = "eip155:84532", USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e", A = "0x" + "a1".repeat(20), B = "0x" + "b2".repeat(20);
const pol = { allow: new Set([A]), maxUnits: 100_000n, asset: USDC, network: NET };
const req = (o: Record<string, unknown> = {}) => ({ scheme: "exact", network: NET, asset: USDC, amount: "1000", payTo: A, maxTimeoutSeconds: 60, extra: {}, ...o });
const pay = (r: ReturnType<typeof req>, auth: Record<string, unknown> = {}) =>
  ({ x402Version: 2, accepted: r, payload: { authorization: { to: r.payTo, value: r.amount, ...auth } } }) as never;

check(checkRequest(pay(req()), req() as never, pol) === null, "valid request passes");
for (const [name, r] of [["other network", req({ network: "eip155:8453" })], ["other scheme", req({ scheme: "upto" })], ["other asset", req({ asset: B })],
  ["payTo not allowlisted", req({ payTo: B })], ["amount over cap", req({ amount: "100001" })], ["zero amount", req({ amount: "0" })], ["float amount", req({ amount: "1.5" })]] as const)
  check(checkRequest(pay(r as never), r as never, pol) !== null, `refuses ${name}`);
check(checkRequest(pay(req(), { to: B }), req() as never, pol) !== null, "refuses authorization to another address");
check(checkRequest(pay(req(), { value: "999" }), req() as never, pol) !== null, "refuses authorization value mismatch");
check(checkRequest(undefined, undefined, pol) !== null, "refuses missing body");

const q = new SerialQueue();
let active = 0, peak = 0;
const order: number[] = [];
await Promise.all(Array.from({ length: 10 }, (_, i) => q.run(async () => {
  peak = Math.max(peak, ++active);
  await new Promise((r) => setTimeout(r, Math.random() * 10));
  order.push(i);
  active--;
  if (i === 3) throw new Error("job failure must not stall the queue");
}).catch(() => {})));
check(peak === 1 && order.join() === "0,1,2,3,4,5,6,7,8,9" && q.size === 0, `queue strictly serial, FIFO, survives a failed job (peak ${peak})`);

console.log(failures ? `\n${failures} check(s) FAILED` : "\nALL CHECKS PASSED");
process.exit(failures ? 1 : 0);
