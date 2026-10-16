import React, { useCallback, useEffect, useRef, useState } from "react";
import { apiClient } from "../api/client";
import { ErrorBanner } from "../components/ErrorBanner";
import type { ServiceCategory, ServiceListing, ServiceSort } from "../types/contracts";
import { formatUsdc, USDC_DECIMALS } from "../utils/format";

const CATEGORY_META: Record<ServiceCategory, { label: string; bg: string; fg: string }> = {
  data: { label: "Data", bg: "rgba(56, 189, 248, 0.15)", fg: "var(--blue)" },
  inference: { label: "Inference", bg: "rgba(129, 140, 248, 0.15)", fg: "var(--violet)" },
  scraping: { label: "Scraping", bg: "rgba(16, 185, 129, 0.15)", fg: "var(--green)" },
};

const ALL_CATEGORIES: ServiceCategory[] = ["data", "inference", "scraping"];

const selectStyle: React.CSSProperties = {
  padding: "6px 12px",
  borderRadius: "6px",
  backgroundColor: "var(--ov-06)",
  border: "1px solid var(--ov-12)",
  color: "var(--text)",
  fontSize: "12px",
};

/** Integer-safe parse of a decimal USDC string (e.g. "0.01") into base units. No floats. */
function parseUsdcToUnits(input: string): bigint | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const [whole, frac = ""] = trimmed.split(".");
  if (frac.length > USDC_DECIMALS) return null;
  const paddedFrac = frac.padEnd(USDC_DECIMALS, "0");
  try {
    return BigInt(whole) * 10n ** BigInt(USDC_DECIMALS) + BigInt(paddedFrac || "0");
  } catch {
    return null;
  }
}

function CategoryBadge({ category }: { category: ServiceCategory }) {
  const meta = CATEGORY_META[category];
  return (
    <span
      style={{
        display: "inline-block",
        padding: "3px 8px",
        borderRadius: "9999px",
        fontSize: "11px",
        fontWeight: 600,
        whiteSpace: "nowrap",
        backgroundColor: meta.bg,
        color: meta.fg,
      }}
    >
      {meta.label}
    </span>
  );
}

function ReputationStats({ service }: { service: ServiceListing }) {
  const { reputation } = service;
  if (reputation.calls === 0 || reputation.success_rate === null) {
    return (
      <div
        style={{
          padding: "8px 12px",
          borderRadius: "8px",
          backgroundColor: "var(--ov-03)",
          border: "1px dashed var(--ov-12)",
          fontSize: "12px",
          color: "var(--faint)",
          fontStyle: "italic",
        }}
      >
        No reputation history
      </div>
    );
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}>
      <div>
        <span style={{ fontSize: "10px", color: "var(--faint)", textTransform: "uppercase" }}>Calls</span>
        <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--text)" }}>{reputation.calls}</div>
      </div>
      <div>
        <span style={{ fontSize: "10px", color: "var(--faint)", textTransform: "uppercase" }}>Success Rate</span>
        <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--green)" }}>
          {(reputation.success_rate * 100).toFixed(1)}%
        </div>
      </div>
      <div>
        <span style={{ fontSize: "10px", color: "var(--faint)", textTransform: "uppercase" }}>Median Latency</span>
        <div style={{ fontSize: "14px", fontWeight: 600, color: "var(--text)" }}>
          {reputation.median_latency_ms === null ? "—" : `${reputation.median_latency_ms} ms`}
        </div>
      </div>
    </div>
  );
}

function sortServices(services: ServiceListing[], sort: ServiceSort): ServiceListing[] {
  const copy = [...services];
  switch (sort) {
    case "price":
      return copy.sort((a, b) => {
        const diff = BigInt(a.price_units) - BigInt(b.price_units);
        return diff < 0n ? -1 : diff > 0n ? 1 : 0;
      });
    case "reputation":
      return copy.sort((a, b) => {
        const ra = a.reputation.success_rate;
        const rb = b.reputation.success_rate;
        if (ra === null && rb === null) return 0;
        if (ra === null) return 1; // nulls last
        if (rb === null) return -1;
        return rb - ra; // best reputation first
      });
    case "latency":
      return copy.sort((a, b) => {
        const la = a.reputation.median_latency_ms;
        const lb = b.reputation.median_latency_ms;
        if (la === null && lb === null) return 0;
        if (la === null) return 1; // nulls last
        if (lb === null) return -1;
        return la - lb; // fastest first
      });
    default:
      return copy;
  }
}

function SchemaBlock({ title, schema }: { title: string; schema: Record<string, unknown> }) {
  return (
    <details>
      <summary style={{ cursor: "pointer", fontSize: "12px", fontWeight: 600, color: "var(--muted)" }}>{title}</summary>
      <pre
        style={{
          marginTop: "8px",
          padding: "12px",
          borderRadius: "8px",
          backgroundColor: "var(--surface)",
          border: "1px solid var(--ov-08)",
          fontSize: "12px",
          color: "var(--text)",
          maxHeight: "200px",
          overflow: "auto",
        }}
      >
        {JSON.stringify(schema, null, 2)}
      </pre>
    </details>
  );
}

export const RegistryPage: React.FC = () => {
  const [services, setServices] = useState<ServiceListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<"all" | ServiceCategory>("all");
  const [maxPriceInput, setMaxPriceInput] = useState("");
  const [sort, setSort] = useState<ServiceSort>("price");
  const mountedRef = useRef(true);

  const load = useCallback(async () => {
    try {
      const data = await apiClient.getServices();
      if (!mountedRef.current) return;
      setServices(data);
      setError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to load service registry.");
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    load();
    return () => {
      mountedRef.current = false;
    };
  }, [load]);

  const maxPriceUnits = parseUsdcToUnits(maxPriceInput);
  const maxPriceInvalid = maxPriceInput.trim() !== "" && maxPriceUnits === null;

  const filtered = services.filter((s) => {
    const matchesCategory = categoryFilter === "all" || s.category === categoryFilter;
    const matchesPrice = maxPriceUnits === null || BigInt(s.price_units) <= maxPriceUnits;
    return matchesCategory && matchesPrice;
  });

  const sorted = sortServices(filtered, sort);

  if (loading) {
    return <div style={{ textAlign: "center", padding: "64px 0", color: "var(--muted)" }}>Loading service registry…</div>;
  }

  if (error && services.length === 0) {
    return (
      <ErrorBanner title="Could not load the service registry" message={error} onRetry={() => { setLoading(true); load(); }} />
    );
  }

  return (
    <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "100%" }}>
      <div>
        <h2 style={{ fontSize: "22px", fontWeight: 700, color: "var(--text)" }}>Service Registry</h2>
        <p style={{ fontSize: "14px", color: "var(--muted)", marginTop: "4px" }}>
          Every priced service offered by seller agents, with live reputation and schema contracts.
        </p>
      </div>

      {error && services.length > 0 && (
        <ErrorBanner title="Refresh failed, showing last known data" message={error} onRetry={() => load()} />
      )}

      {/* Filters & Sort */}
      <div className="bezel-card" style={{ padding: "16px 20px", display: "flex", gap: "16px", alignItems: "flex-start", flexWrap: "wrap" }}>
        <label style={{ fontSize: "12px", color: "var(--faint)" }}>
          Category{" "}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as "all" | ServiceCategory)}
            style={{ ...selectStyle, marginLeft: "6px" }}
          >
            <option value="all">All Categories</option>
            {ALL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_META[c].label}
              </option>
            ))}
          </select>
        </label>

        <label style={{ fontSize: "12px", color: "var(--faint)" }}>
          Max Price (USDC){" "}
          <input
            type="text"
            inputMode="decimal"
            placeholder="e.g. 0.01"
            value={maxPriceInput}
            onChange={(e) => setMaxPriceInput(e.target.value)}
            aria-invalid={maxPriceInvalid}
            style={{ ...selectStyle, marginLeft: "6px", width: "110px" }}
          />
          {maxPriceInvalid && (
            <div style={{ color: "var(--red)", fontSize: "11px", marginTop: "4px" }}>Enter a valid decimal amount.</div>
          )}
        </label>

        <label style={{ fontSize: "12px", color: "var(--faint)" }}>
          Sort By{" "}
          <select value={sort} onChange={(e) => setSort(e.target.value as ServiceSort)} style={{ ...selectStyle, marginLeft: "6px" }}>
            <option value="price">Price (lowest first)</option>
            <option value="reputation">Reputation (best first)</option>
            <option value="latency">Latency (fastest first)</option>
          </select>
        </label>
      </div>

      {/* Service Cards */}
      {sorted.length === 0 ? (
        <div className="bezel-card" style={{ textAlign: "center", padding: "48px 0", color: "var(--faint)", fontSize: "13px" }}>
          No services match the current filters.
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "20px" }}>
          {sorted.map((service) => (
            <div key={service.id} className="bezel-card" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                <div>
                  <h3 style={{ fontSize: "15px", fontWeight: 600, color: "var(--text)" }}>{service.name}</h3>
                  <div style={{ marginTop: "6px" }}>
                    <CategoryBadge category={service.category} />
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "15px", fontWeight: 700, color: "var(--blue)" }}>
                    {formatUsdc(service.price_units)} USDC
                  </div>
                  <div style={{ fontSize: "10px", color: "var(--faint)" }}>{service.price_units} units</div>
                </div>
              </div>

              <p style={{ fontSize: "13px", color: "var(--muted)" }}>{service.description}</p>

              <div
                style={{
                  fontSize: "11px",
                  color: "var(--faint)",
                  fontFamily: "JetBrains Mono, monospace",
                  display: "flex",
                  gap: "8px",
                  alignItems: "center",
                }}
              >
                <span
                  style={{
                    padding: "2px 6px",
                    borderRadius: "4px",
                    backgroundColor: service.method === "GET" ? "rgba(16, 185, 129, 0.2)" : "rgba(129, 140, 248, 0.2)",
                    color: service.method === "GET" ? "var(--green)" : "var(--violet)",
                    fontWeight: 700,
                  }}
                >
                  {service.method}
                </span>
                <span>{service.endpoint_url}</span>
              </div>

              <ReputationStats service={service} />

              <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <SchemaBlock title="Input Schema" schema={service.input_schema} />
                <SchemaBlock title="Output Schema" schema={service.output_schema} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
