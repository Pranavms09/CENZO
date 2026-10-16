import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "../api/client";
import { ErrorBanner } from "../components/ErrorBanner";
import type { LedgerEntry, LedgerEntryStatus, LedgerSummary } from "../types/contracts";
import { formatUsdc, formatTx, formatAddress, formatTimestamp } from "../utils/format";

const STATUS_META: Record<LedgerEntryStatus, { label: string; bg: string; fg: string }> = {
  paid: { label: "Paid", bg: "rgba(16, 185, 129, 0.15)", fg: "var(--green)" },
  paid_output_rejected: { label: "Paid / Output Rejected", bg: "rgba(245, 158, 11, 0.15)", fg: "var(--amber)" },
  refused: { label: "Refused", bg: "var(--ov-15)", fg: "var(--muted)" },
  failed_not_charged: { label: "Failed / No Charge", bg: "rgba(239, 68, 68, 0.15)", fg: "var(--red)" },
};

const ALL_STATUSES: LedgerEntryStatus[] = ["paid", "paid_output_rejected", "refused", "failed_not_charged"];

function StatusBadge({ status }: { status: LedgerEntryStatus }) {
  const meta = STATUS_META[status];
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

const selectStyle: React.CSSProperties = {
  padding: "6px 12px",
  borderRadius: "6px",
  backgroundColor: "var(--ov-06)",
  border: "1px solid var(--ov-12)",
  color: "var(--text)",
  fontSize: "12px",
};

export const LedgerPage: React.FC = () => {
  const [entries, setEntries] = useState<LedgerEntry[]>([]);
  const [summary, setSummary] = useState<LedgerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | LedgerEntryStatus>("all");
  const [serviceFilter, setServiceFilter] = useState<string>("all");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const mountedRef = useRef(true);

  const load = useCallback(async (isInitial: boolean) => {
    try {
      const [entriesData, summaryData] = await Promise.all([apiClient.getLedgerEntries(), apiClient.getLedgerSummary()]);
      if (!mountedRef.current) return;
      setEntries(entriesData);
      setSummary(summaryData);
      setLastUpdated(new Date());
      setError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to load ledger data.");
    } finally {
      if (isInitial && mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    load(true);

    let interval: ReturnType<typeof setInterval> | undefined;
    if (apiClient.isMockMode()) {
      interval = setInterval(() => load(false), 3000);
    }

    return () => {
      mountedRef.current = false;
      if (interval) clearInterval(interval);
    };
  }, [load]);

  const serviceOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const e of entries) seen.set(e.service_id, e.service_name);
    return Array.from(seen.entries());
  }, [entries]);

  const filtered = entries.filter((e) => {
    const matchesStatus = statusFilter === "all" || e.status === statusFilter;
    const matchesService = serviceFilter === "all" || e.service_id === serviceFilter;
    return matchesStatus && matchesService;
  });

  if (loading) {
    return <div style={{ textAlign: "center", padding: "64px 0", color: "var(--muted)" }}>Loading ledger…</div>;
  }

  if (error && !summary) {
    return (
      <ErrorBanner title="Could not load the ledger" message={error} onRetry={() => load(true)} />
    );
  }

  return (
    <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "24px", maxWidth: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h2 style={{ fontSize: "22px", fontWeight: 700, color: "var(--text)" }}>Ledger</h2>
          <p style={{ fontSize: "14px", color: "var(--muted)", marginTop: "4px" }}>
            Every priced call made against the marketplace, including refused offers and failures that were never charged.
          </p>
        </div>

        {apiClient.isMockMode() && (
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "4px 10px",
              borderRadius: "9999px",
              backgroundColor: "rgba(16, 185, 129, 0.12)",
              color: "var(--green)",
              fontSize: "11px",
              fontWeight: 700,
              letterSpacing: "0.05em",
              whiteSpace: "nowrap",
            }}
            role="status"
            aria-live="polite"
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                backgroundColor: "var(--green)",
                boxShadow: "0 0 6px var(--green)",
              }}
            />
            LIVE
            {lastUpdated && (
              <span style={{ color: "var(--green)", fontWeight: 500 }}>
                · updated {formatTimestamp(lastUpdated.toISOString())}
              </span>
            )}
          </span>
        )}
      </div>

      {/* Summary Stats */}
      {summary && (
        <div
          className="bezel-card ledger-stats-grid"
          style={{
            padding: "16px 20px",
            display: "grid",
            gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
            gap: "16px",
          }}
        >
          <div>
            <span style={{ fontSize: "11px", color: "var(--faint)", textTransform: "uppercase" }}>Total Calls</span>
            <div style={{ fontSize: "18px", fontWeight: 700, color: "var(--text)" }}>{summary.total_calls}</div>
          </div>
          <div>
            <span style={{ fontSize: "11px", color: "var(--faint)", textTransform: "uppercase" }}>Total Paid</span>
            <div style={{ fontSize: "18px", fontWeight: 700, color: "var(--green)", fontFamily: "JetBrains Mono, monospace" }}>
              {formatUsdc(summary.total_paid_units)} USDC
            </div>
          </div>
          {ALL_STATUSES.map((status) => (
            <div key={status}>
              <span style={{ fontSize: "11px", color: "var(--faint)", textTransform: "uppercase" }}>{STATUS_META[status].label}</span>
              <div style={{ fontSize: "16px", fontWeight: 700, color: STATUS_META[status].fg }}>
                {summary.by_status[status].count}
              </div>
            </div>
          ))}
        </div>
      )}

      {error && summary && (
        <ErrorBanner title="Refresh failed, showing last known data" message={error} onRetry={() => load(true)} />
      )}

      {/* Filters */}
      <div className="bezel-card" style={{ padding: "16px 20px", display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ fontSize: "12px", color: "var(--faint)" }}>
          Status{" "}
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "all" | LedgerEntryStatus)} style={{ ...selectStyle, marginLeft: "6px" }}>
            <option value="all">All Statuses</option>
            {ALL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label}
              </option>
            ))}
          </select>
        </label>

        <label style={{ fontSize: "12px", color: "var(--faint)" }}>
          Service{" "}
          <select value={serviceFilter} onChange={(e) => setServiceFilter(e.target.value)} style={{ ...selectStyle, marginLeft: "6px" }}>
            <option value="all">All Services</option>
            {serviceOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Ledger Table */}
      <div className="bezel-card" style={{ overflowX: "auto", maxWidth: "100%" }}>
        {filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: "48px 0", color: "var(--faint)", fontSize: "13px" }}>
            No ledger entries match the current filters.
          </div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px", textAlign: "left" }}>
            <thead>
              <tr
                style={{
                  borderBottom: "1px solid var(--ov-08)",
                  color: "var(--faint)",
                  fontSize: "12px",
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                }}
              >
                <th style={{ padding: "14px 18px" }}>Time</th>
                <th style={{ padding: "14px 18px" }}>Buyer</th>
                <th style={{ padding: "14px 18px" }}>Service</th>
                <th style={{ padding: "14px 18px" }}>Listed</th>
                <th style={{ padding: "14px 18px" }}>Asked</th>
                <th style={{ padding: "14px 18px" }}>Paid</th>
                <th style={{ padding: "14px 18px" }}>Tx</th>
                <th style={{ padding: "14px 18px" }}>Status</th>
                <th style={{ padding: "14px 18px" }}>Latency</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => (
                <React.Fragment key={entry.id}>
                  <tr style={{ borderBottom: entry.reason ? "none" : "1px solid var(--ov-04)" }}>
                    <td style={{ padding: "14px 18px", color: "var(--faint)", whiteSpace: "nowrap" }}>{formatTimestamp(entry.created_at)}</td>
                    <td style={{ padding: "14px 18px", fontFamily: "JetBrains Mono, monospace", color: "var(--muted)" }}>
                      {formatAddress(entry.buyer, 4)}
                    </td>
                    <td style={{ padding: "14px 18px", color: "var(--text)" }}>{entry.service_name}</td>
                    <td style={{ padding: "14px 18px", fontFamily: "JetBrains Mono, monospace", color: "var(--faint)" }}>
                      {formatUsdc(entry.listed_price)}
                    </td>
                    <td style={{ padding: "14px 18px", fontFamily: "JetBrains Mono, monospace", color: "var(--faint)" }}>
                      {formatUsdc(entry.asked_price)}
                    </td>
                    <td style={{ padding: "14px 18px", fontFamily: "JetBrains Mono, monospace", color: "var(--green)" }}>
                      {formatUsdc(entry.amount_paid)}
                    </td>
                    <td style={{ padding: "14px 18px", fontFamily: "JetBrains Mono, monospace" }}>
                      {entry.tx_hash && entry.explorer_url ? (
                        <a href={entry.explorer_url} target="_blank" rel="noreferrer" style={{ color: "var(--blue)", textDecoration: "none" }}>
                          {formatTx(entry.tx_hash)} ↗
                        </a>
                      ) : (
                        <span style={{ color: "var(--faint)" }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: "14px 18px" }}>
                      <StatusBadge status={entry.status} />
                    </td>
                    <td style={{ padding: "14px 18px", color: "var(--faint)", whiteSpace: "nowrap" }}>{entry.latency_ms} ms</td>
                  </tr>
                  {entry.reason && (
                    <tr style={{ borderBottom: "1px solid var(--ov-04)" }}>
                      <td colSpan={9} style={{ padding: "0 18px 12px" }}>
                        <details>
                          <summary style={{ cursor: "pointer", fontSize: "12px", color: "var(--amber)" }}>Why?</summary>
                          <p style={{ fontSize: "12px", color: "var(--muted)", marginTop: "6px", maxWidth: "640px" }}>{entry.reason}</p>
                        </details>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
