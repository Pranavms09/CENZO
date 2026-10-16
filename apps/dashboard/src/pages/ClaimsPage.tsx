import React, { useEffect, useState } from "react";
import { apiClient } from "../api/client";
import type { PaymentClaim } from "../types/api";
import { ErrorBanner } from "../components/ErrorBanner";
import { formatTimestamp } from "../utils/format";

export const ClaimsPage: React.FC = () => {
  const [claims, setClaims] = useState<PaymentClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    apiClient
      .getPaymentClaims()
      .then((data) => {
        if (!isMounted) return;
        setClaims(data);
        setError(null);
      })
      .catch((err) => {
        if (isMounted) setError(err instanceof Error ? err.message : "Failed to load claims.");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [attempt]);

  if (loading) {
    return <div style={{ textAlign: "center", padding: "64px 0", color: "var(--muted)" }}>Loading replay guard claims...</div>;
  }

  return (
    <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      <div>
        <h2 style={{ fontSize: "22px", fontWeight: 700, color: "var(--text)" }}>
          Replay Guard: Payment Claims
        </h2>
        <p style={{ fontSize: "14px", color: "var(--muted)", marginTop: "4px" }}>
          Live view of Postgres table <code style={{ color: "var(--blue)" }}>payment_claims</code>. Authorizations are claimed atomically before reaching the x402 payment middleware.
        </p>
      </div>

      {error && <ErrorBanner title="Could not load replay claims" message={error} onRetry={() => setAttempt((n) => n + 1)} />}

      {/* Security Architecture Explainer */}
      <div
        className="bezel-card"
        style={{
          padding: "18px 22px",
          backgroundColor: "rgba(56, 189, 248, 0.05)",
          border: "1px solid rgba(56, 189, 248, 0.2)",
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
      >
        <span style={{ fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--blue)", fontWeight: 700 }}>
          Security Invariant
        </span>
        <p style={{ fontSize: "13px", color: "var(--text-2)", lineHeight: "1.6" }}>
          Every incoming paid request passes through <code style={{ color: "var(--text)" }}>replayGuard</code>.
          The hash of the raw <code style={{ color: "var(--text)" }}>PAYMENT-SIGNATURE</code> header and the decoded EIP-3009 authorization key (<code style={{ color: "var(--text)" }}>network:payer:nonce</code>)
          are inserted with <code style={{ color: "var(--text)" }}>ON CONFLICT DO NOTHING</code>. If already present, the request immediately terminates with HTTP 409 Conflict. Claims are never released, guaranteeing that an authorization unlocks at most one execution.
        </p>
      </div>

      {/* Claims Table */}
      <div className="bezel-card" style={{ overflowX: "auto" }}>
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
              <th style={{ padding: "14px 18px" }}>ID</th>
              <th style={{ padding: "14px 18px" }}>Seller ID</th>
              <th style={{ padding: "14px 18px" }}>Route</th>
              <th style={{ padding: "14px 18px" }}>Sig Hash (SHA-256)</th>
              <th style={{ padding: "14px 18px" }}>EIP-3009 Auth Key</th>
              <th style={{ padding: "14px 18px" }}>Claimed At</th>
            </tr>
          </thead>
          <tbody>
            {claims.map((claim) => (
              <tr
                key={claim.id}
                style={{
                  borderBottom: "1px solid var(--ov-04)",
                }}
              >
                <td style={{ padding: "14px 18px", fontFamily: "JetBrains Mono, monospace", color: "var(--faint)" }}>
                  #{claim.id}
                </td>
                <td style={{ padding: "14px 18px", fontWeight: 600, color: "var(--text)" }}>
                  {claim.sellerId}
                </td>
                <td style={{ padding: "14px 18px", fontFamily: "JetBrains Mono, monospace", color: "var(--blue)" }}>
                  {claim.route}
                </td>
                <td
                  style={{
                    padding: "14px 18px",
                    fontFamily: "JetBrains Mono, monospace",
                    fontSize: "12px",
                    color: "var(--text-2)",
                  }}
                  title={claim.sigHash}
                >
                  {claim.sigHash.slice(0, 16)}…
                </td>
                <td
                  style={{
                    padding: "14px 18px",
                    fontFamily: "JetBrains Mono, monospace",
                    fontSize: "12px",
                    color: "var(--muted)",
                  }}
                  title={claim.authKey || "null"}
                >
                  {claim.authKey ? `${claim.authKey.slice(0, 32)}…` : "null"}
                </td>
                <td style={{ padding: "14px 18px", color: "var(--faint)" }}>
                  {formatTimestamp(claim.createdAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
