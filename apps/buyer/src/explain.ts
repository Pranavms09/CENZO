// Deterministic explanation built only from ledger facts. No LLM writes numbers.
import { formatUsdc } from "@agent/shared";
import type { Run } from "./executor.js";
import type { TaskSpec } from "./spec.js";

const usd = (u: bigint | string) => `${formatUsdc(BigInt(u))} USDC`;

export function explain(run: Run, spec: TaskSpec, facts: { scrape: string[]; rate?: string; summarize?: string }): string {
  const s = run.steps.filter((x) => x.status !== "estimate");
  const est = run.steps.find((x) => x.status === "estimate");
  const lines: string[] = [];
  lines.push(`Task: ${spec.limit} ${spec.sort === "price_asc" ? "cheapest" : "most expensive"} book(s)${spec.rating ? ` rated ${spec.rating}/5` : ""} from page(s) ${spec.pages.join(", ")}, prices in ${spec.currency.quote}, Hindi summary per ${spec.summarize.per}.`);
  if (est) lines.push(`Estimated cost ${usd(est.units)} against a budget of ${usd(run.budget.budget)}.`);
  const paid = s.filter((x) => x.status === "paid");
  if (paid.length) {
    lines.push("Bought:");
    for (const p of paid) lines.push(`- ${p.service_name}: ${usd(p.units)}, tx ${p.tx_hash ?? "unknown"}. Chosen for ${p.why ?? "listing order"}.`);
  } else lines.push("Bought nothing.");
  const bad = s.filter((x) => x.status !== "paid");
  if (bad.length) {
    lines.push("Not used:");
    for (const b of bad) lines.push(`- ${b.service_name}: ${b.status}${Number(b.units) > 0 ? ` (paid ${usd(b.units)}, tx ${b.tx_hash ?? "unknown"})` : ""}${b.reason ? `: ${b.reason}` : ""}.`);
  }
  lines.push(`Spent ${usd(run.budget.spent)} of ${usd(run.budget.budget)}; ${usd(run.budget.available)} left${run.budget.reserved ? `, ${usd(run.budget.reserved)} still held for unresolved settlements` : ""}.`);
  if (run.stop_reason) lines.push(run.stop_reason);
  return lines.join("\n");
}
