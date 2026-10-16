// Registry access: live API (REGISTRY_URL) or a local fixture (REGISTRY_FIXTURE=1). Same Listing shape either way.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { Category, Listing } from "./listing.js";

export type Registry = { list(category: Category): Promise<Listing[]> };

export const FIXTURE_PATH = fileURLToPath(new URL("../fixtures/services.json", import.meta.url));

const asArray = (j: unknown): Listing[] =>
  Array.isArray(j) ? j : Array.isArray((j as { services?: unknown })?.services) ? (j as { services: Listing[] }).services : [];

export function fixtureRegistry(path = FIXTURE_PATH): Registry {
  return { list: async (c) => asArray(JSON.parse(await readFile(path, "utf8"))).filter((l) => l.category === c) };
}

export function httpRegistry(base: string): Registry {
  return {
    async list(c) {
      const r = await fetch(`${base.replace(/\/$/, "")}/services?category=${encodeURIComponent(c)}`, { signal: AbortSignal.timeout(10_000), redirect: "error" });
      if (!r.ok) throw new Error(`registry HTTP ${r.status}`);
      return asArray(await r.json()).filter((l) => l?.category === c);
    },
  };
}

export function registryFromEnv(env = process.env): Registry {
  if (env.REGISTRY_FIXTURE === "1") return fixtureRegistry(env.REGISTRY_FIXTURE_PATH || FIXTURE_PATH);
  if (!env.REGISTRY_URL) throw new Error("set REGISTRY_URL, or REGISTRY_FIXTURE=1");
  return httpRegistry(env.REGISTRY_URL);
}
