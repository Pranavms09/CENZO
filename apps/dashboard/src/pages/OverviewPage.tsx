import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../api/client";
import type { SellerAgent, LedgerTransaction, MarketplaceMetrics } from "../types/api";
import { ErrorBanner } from "../components/ErrorBanner";
import { StatCard } from "../components/StatCard";
import { formatUsdc, formatTx, getExplorerTxUrl, formatAddress, formatTimestamp } from "../utils/format";

export const OverviewPage: React.FC = () => {
  const [metrics, setMetrics] = useState<MarketplaceMetrics | null>(null);
  const [sellers, setSellers] = useState<SellerAgent[]>([]);
  const [recentTxs, setRecentTxs] = useState<LedgerTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    async function fetchData() {
      try {
        const [m, s, t] = await Promise.all([
          apiClient.getMetrics(),
          apiClient.getSellers(),
          apiClient.getLedgerTransactions(),
        ]);
        if (isMounted) {
          setMetrics(m);
          setSellers(s);
          setRecentTxs(t.slice(0, 5));
          setError(null);
          setLoading(false);
        }
      } catch (err) {
        console.error("Failed to load overview data:", err);
        if (isMounted) {
          setError(err instanceof Error ? err.message : "Failed to load overview data.");
          setLoading(false);
        }
      }
    }
    fetchData();
    return () => {
      isMounted = false;
    };
  }, [attempt]);

  if (loading) {
    return (
      <div style={{ textAlign: "center", padding: "64px 0", color: "var(--muted)" }}>
        Loading marketplace state...
      </div>
    );
  }

  return (
    <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "28px" }}>
      {error && <ErrorBanner title="Could not load marketplace state" message={error} onRetry={() => setAttempt((n) => n + 1)} />}
      {/* Top Banner */}
      <div
        style={{
          padding: "24px 28px",
          borderRadius: "16px",
          background: "linear-gradient(135deg, var(--surface-2), var(--surface-2))",
          border: "1px solid var(--ov-08)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
        }}
      >
        <div>
          <h2 style={{ fontSize: "20px", fontWeight: 700, color: "var(--text)" }}>
            Decentralized Autonomous Agent Economy
          </h2>
          <p style={{ fontSize: "14px", color: "var(--muted)", marginTop: "4px", maxWidth: "650px" }}>
            Autonomous buyer and seller agents trading computational tasks via HTTP 402 Payment Required
            and EIP-3009 gasless micropayments on Base Sepolia.
          </p>
        </div>
        <div style={{ display: "flex", gap: "10px" }}>
          <Link
            to="/sellers"
            style={{
              padding: "10px 18px",
              backgroundColor: "rgba(56, 189, 248, 0.15)",
              color: "var(--blue)",
              border: "1px solid rgba(56, 189, 248, 0.3)",
              borderRadius: "8px",
              textDecoration: "none",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            Explore Services →
          </Link>
          <Link
            to="/ledger"
            style={{
              padding: "10px 18px",
              backgroundColor: "var(--ov-05)",
              color: "var(--text)",
              border: "1px solid var(--ov-12)",
              borderRadius: "8px",
              textDecoration: "none",
              fontSize: "13px",
              fontWeight: 500,
            }}
          >
            View Ledger
          </Link>
        </div>
      </div>

      {/* Metrics Row */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "16px",
        }}
      >
        <StatCard
          label="Total Settled Volume"
          value={`${formatUsdc(metrics?.totalSettledVolumeUnits || "0")} USDC`}
          subValue={`${metrics?.totalSettledVolumeUnits || "0"} base units`}
          badge="Settled"
          badgeType="success"
        />
        <StatCard
          label="Settled Transactions"
          value={metrics?.totalSettledCount ?? 0}
          subValue="Real Base Sepolia Transfers"
          badge="Verified"
          badgeType="info"
        />
        <StatCard
          label="Active Seller Nodes"
          value={`${metrics?.activeSellersCount ?? 0} Online`}
          subValue="Data, Scraping, Inference"
          badge="Live"
          badgeType="success"
        />
        <StatCard
          label="Atomic Replay Claims"
          value={metrics?.totalClaimsCount ?? 0}
          subValue="Postgres Lock Registry"
          badge="Protected"
          badgeType="info"
        />
      </div>

      {/* Sellers Grid */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <h3 style={{ fontSize: "16px", fontWeight: 600, color: "var(--text)" }}>
            Active Seller Agents
          </h3>
          <Link to="/sellers" style={{ fontSize: "13px", color: "var(--blue)", textDecoration: "none" }}>
            View All Services ({sellers.reduce((acc, s) => acc + s.services.length, 0)}) →
          </Link>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: "16px" }}>
          {sellers.map((seller) => (
            <div
              key={seller.id}
              className="bezel-card"
              style={{
                padding: "20px",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: "16px",
              }}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <span
                      style={{
                        fontSize: "11px",
                        textTransform: "uppercase",
                        letterSpacing: "0.06em",
                        color: "var(--muted)",
                        fontWeight: 600,
                      }}
                    >
                      {seller.category}
                    </span>
                    <h4 style={{ fontSize: "16px", fontWeight: 600, color: "var(--text)", marginTop: "2px" }}>
                      {seller.name}
                    </h4>
                  </div>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "12px",
                      color: seller.status === "online" ? "var(--green)" : "var(--amber)",
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        backgroundColor: seller.status === "online" ? "var(--green)" : "var(--amber)",
                      }}
                    />
                    {seller.status}
                  </span>
                </div>

                <p style={{ fontSize: "13px", color: "var(--muted)", marginTop: "10px", lineHeight: "1.5" }}>
                  {seller.description}
                </p>
              </div>

              <div
                style={{
                  backgroundColor: "var(--shadow)",
                  borderRadius: "8px",
                  padding: "10px 14px",
                  fontSize: "12px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--faint)" }}>
                  <span>Port: :{seller.port}</span>
                  <span>PayTo: {formatAddress(seller.payTo, 4)}</span>
                </div>
                <div style={{ marginTop: "6px", display: "flex", flexWrap: "wrap", gap: "6px" }}>
                  {seller.services.map((svc) => (
                    <span
                      key={svc.id}
                      style={{
                        fontSize: "11px",
                        padding: "2px 8px",
                        borderRadius: "4px",
                        backgroundColor: "var(--ov-06)",
                        color: "var(--text-2)",
                        fontFamily: "JetBrains Mono, monospace",
                      }}
                    >
                      {svc.method} {svc.path} • {formatUsdc(svc.priceUnits)} USDC
                    </span>
                  ))}
                  {seller.services.length === 0 && (
                    <span style={{ fontSize: "11px", color: "var(--faint)" }}>No active endpoints</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Ledger Settled Transactions */}
      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <h3 style={{ fontSize: "16px", fontWeight: 600, color: "var(--text)" }}>
            Recent Settlement Ledger
          </h3>
          <Link to="/ledger" style={{ fontSize: "13px", color: "var(--blue)", textDecoration: "none" }}>
            Full Transaction History →
          </Link>
        </div>

        <div
          className="bezel-card"
          style={{
            overflowX: "auto",
          }}
        >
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
                <th style={{ padding: "14px 18px" }}>Status</th>
                <th style={{ padding: "14px 18px" }}>Tx Hash</th>
                <th style={{ padding: "14px 18px" }}>Route</th>
                <th style={{ padding: "14px 18px" }}>Seller</th>
                <th style={{ padding: "14px 18px" }}>Price (USDC)</th>
                <th style={{ padding: "14px 18px" }}>Payer</th>
                <th style={{ padding: "14px 18px" }}>Time</th>
              </tr>
            </thead>
            <tbody>
              {recentTxs.map((tx) => (
                <tr
                  key={tx.id}
                  style={{
                    borderBottom: "1px solid var(--ov-04)",
                  }}
                >
                  <td style={{ padding: "14px 18px" }}>
                    <span
                      style={{
                        padding: "2px 8px",
                        borderRadius: "9999px",
                        fontSize: "11px",
                        fontWeight: 600,
                        backgroundColor:
                          tx.status === "settled" ? "rgba(16, 185, 129, 0.15)" : "rgba(239, 68, 68, 0.15)",
                        color: tx.status === "settled" ? "var(--green)" : "var(--red)",
                      }}
                    >
                      {tx.status}
                    </span>
                  </td>
                  <td style={{ padding: "14px 18px", fontFamily: "JetBrains Mono, monospace" }}>
                    <a
                      href={getExplorerTxUrl(tx.txHash)}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: "var(--blue)", textDecoration: "none" }}
                    >
                      {formatTx(tx.txHash)} ↗
                    </a>
                  </td>
                  <td style={{ padding: "14px 18px", fontFamily: "JetBrains Mono, monospace", color: "var(--text)" }}>
                    {tx.route}
                  </td>
                  <td style={{ padding: "14px 18px", color: "var(--muted)" }}>{tx.sellerId}</td>
                  <td style={{ padding: "14px 18px", fontFamily: "JetBrains Mono, monospace", color: "var(--green)" }}>
                    {formatUsdc(tx.amountUnits)}
                  </td>
                  <td style={{ padding: "14px 18px", fontFamily: "JetBrains Mono, monospace", color: "var(--faint)" }}>
                    {formatAddress(tx.payerAddress, 4)}
                  </td>
                  <td style={{ padding: "14px 18px", color: "var(--faint)" }}>{formatTimestamp(tx.timestamp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
