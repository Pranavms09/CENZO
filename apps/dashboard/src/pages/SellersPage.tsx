import React, { useEffect, useState } from "react";
import { apiClient } from "../api/client";
import { ErrorBanner } from "../components/ErrorBanner";
import type { SellerAgent, ServiceEndpoint } from "../types/api";
import { formatUsdc, formatAddress } from "../utils/format";

export const SellersPage: React.FC = () => {
  const [sellers, setSellers] = useState<SellerAgent[]>([]);
  const [selectedService, setSelectedService] = useState<{
    sellerId: string;
    service: ServiceEndpoint;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    async function loadSellers() {
      try {
        const data = await apiClient.getSellers();
        if (isMounted) {
          setSellers(data);
          if (data[0]?.services[0]) {
            setSelectedService({ sellerId: data[0].id, service: data[0].services[0] });
          }
          setError(null);
          setLoading(false);
        }
      } catch (err) {
        console.error("Failed to load sellers:", err);
        if (isMounted) {
          setError(err instanceof Error ? err.message : "Failed to load sellers.");
          setLoading(false);
        }
      }
    }
    loadSellers();
    return () => {
      isMounted = false;
    };
  }, [attempt]);

  if (loading) {
    return <div style={{ textAlign: "center", padding: "64px 0", color: "var(--muted)" }}>Loading sellers...</div>;
  }

  return (
    <div className="animate-fade-in" style={{ display: "flex", flexDirection: "column", gap: "28px" }}>
      {error && <ErrorBanner title="Could not load sellers" message={error} onRetry={() => setAttempt((n) => n + 1)} />}
      <div>
        <h2 style={{ fontSize: "22px", fontWeight: 700, color: "var(--text)" }}>
          Registered Seller Nodes &amp; Services
        </h2>
        <p style={{ fontSize: "14px", color: "var(--muted)", marginTop: "4px" }}>
          Autonomous agents listening on designated ports, serving paid computational tasks guarded by
          the x402 resource server.
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }}>
        {/* Left Column: Sellers & Services List */}
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {sellers.map((seller) => (
            <div key={seller.id} className="bezel-card" style={{ padding: "20px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <h3 style={{ fontSize: "16px", fontWeight: 600, color: "var(--text)" }}>{seller.name}</h3>
                    <span
                      style={{
                        fontSize: "11px",
                        padding: "2px 6px",
                        borderRadius: "4px",
                        backgroundColor: "var(--ov-06)",
                        color: "var(--muted)",
                      }}
                    >
                      :{seller.port}
                    </span>
                  </div>
                  <p style={{ fontSize: "12px", color: "var(--faint)", marginTop: "2px" }}>{seller.category}</p>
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

              <div
                style={{
                  margin: "12px 0",
                  padding: "8px 12px",
                  borderRadius: "6px",
                  backgroundColor: "var(--shadow)",
                  fontSize: "12px",
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <span style={{ color: "var(--faint)" }}>PayTo Address:</span>
                <span style={{ fontFamily: "JetBrains Mono, monospace", color: "var(--blue)" }}>
                  {formatAddress(seller.payTo, 6)}
                </span>
              </div>

              {/* Endpoints */}
              <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "12px" }}>
                <span style={{ fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--faint)" }}>
                  Services ({seller.services.length})
                </span>
                {seller.services.map((svc) => {
                  const isSelected = selectedService?.service.id === svc.id && selectedService.sellerId === seller.id;
                  return (
                    <div
                      key={svc.id}
                      onClick={() => setSelectedService({ sellerId: seller.id, service: svc })}
                      style={{
                        padding: "10px 14px",
                        borderRadius: "8px",
                        backgroundColor: isSelected ? "rgba(56, 189, 248, 0.1)" : "var(--ov-03)",
                        border: isSelected ? "1px solid rgba(56, 189, 248, 0.3)" : "1px solid var(--ov-06)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <span
                          style={{
                            fontSize: "11px",
                            fontWeight: 700,
                            fontFamily: "JetBrains Mono, monospace",
                            padding: "2px 6px",
                            borderRadius: "4px",
                            backgroundColor: svc.method === "GET" ? "rgba(16, 185, 129, 0.2)" : "rgba(129, 140, 248, 0.2)",
                            color: svc.method === "GET" ? "var(--green)" : "var(--violet)",
                          }}
                        >
                          {svc.method}
                        </span>
                        <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "13px", color: "var(--text)" }}>
                          {svc.path}
                        </span>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontFamily: "JetBrains Mono, monospace", fontSize: "12px", color: "var(--blue)", fontWeight: 600 }}>
                          {formatUsdc(svc.priceUnits)} USDC
                        </div>
                        <div style={{ fontSize: "10px", color: "var(--faint)" }}>{svc.priceUnits} units</div>
                      </div>
                    </div>
                  );
                })}

                {seller.services.length === 0 && (
                  <div style={{ fontSize: "12px", color: "var(--faint)", fontStyle: "italic", padding: "6px 0" }}>
                    No paid services exported yet. (Free routes: /health, /schema)
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Right Column: Schema Inspector */}
        <div>
          <div className="bezel-card" style={{ padding: "24px", position: "sticky", top: "96px" }}>
            <h3 style={{ fontSize: "16px", fontWeight: 600, color: "var(--text)", marginBottom: "16px" }}>
              Service Specification &amp; Schema
            </h3>

            {selectedService ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span
                      style={{
                        fontSize: "12px",
                        fontWeight: 700,
                        fontFamily: "JetBrains Mono, monospace",
                        padding: "3px 8px",
                        borderRadius: "4px",
                        backgroundColor:
                          selectedService.service.method === "GET"
                            ? "rgba(16, 185, 129, 0.2)"
                            : "rgba(129, 140, 248, 0.2)",
                        color: selectedService.service.method === "GET" ? "var(--green)" : "var(--violet)",
                      }}
                    >
                      {selectedService.service.method}
                    </span>
                    <span style={{ fontSize: "16px", fontFamily: "JetBrains Mono, monospace", fontWeight: 600, color: "var(--text)" }}>
                      {selectedService.service.path}
                    </span>
                  </div>
                  <p style={{ fontSize: "13px", color: "var(--muted)", marginTop: "8px" }}>
                    {selectedService.service.description}
                  </p>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "12px",
                    padding: "12px",
                    borderRadius: "8px",
                    backgroundColor: "var(--shadow)",
                    fontSize: "12px",
                  }}
                >
                  <div>
                    <span style={{ color: "var(--faint)" }}>Exact Price:</span>
                    <div style={{ fontFamily: "JetBrains Mono, monospace", color: "var(--green)", fontWeight: 600 }}>
                      {formatUsdc(selectedService.service.priceUnits)} USDC
                    </div>
                  </div>
                  <div>
                    <span style={{ color: "var(--faint)" }}>Timeout:</span>
                    <div style={{ fontFamily: "JetBrains Mono, monospace", color: "var(--text-2)" }}>
                      {selectedService.service.timeoutMs ?? 5000} ms
                    </div>
                  </div>
                </div>

                {/* Input Schema */}
                <div>
                  <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--muted)", marginBottom: "6px" }}>
                    Input Schema (Query or Body)
                  </div>
                  <pre
                    style={{
                      padding: "12px",
                      borderRadius: "8px",
                      backgroundColor: "var(--surface)",
                      border: "1px solid var(--ov-08)",
                      fontSize: "12px",
                      color: "var(--text)",
                      maxHeight: "180px",
                      overflowY: "auto",
                    }}
                  >
                    {JSON.stringify(selectedService.service.inputSchema, null, 2)}
                  </pre>
                </div>

                {/* Output Schema */}
                <div>
                  <div style={{ fontSize: "12px", fontWeight: 600, color: "var(--muted)", marginBottom: "6px" }}>
                    Output Schema (Guaranteed 200 Payload)
                  </div>
                  <pre
                    style={{
                      padding: "12px",
                      borderRadius: "8px",
                      backgroundColor: "var(--surface)",
                      border: "1px solid var(--ov-08)",
                      fontSize: "12px",
                      color: "var(--text)",
                      maxHeight: "180px",
                      overflowY: "auto",
                    }}
                  >
                    {JSON.stringify(selectedService.service.outputSchema, null, 2)}
                  </pre>
                </div>
              </div>
            ) : (
              <div style={{ color: "var(--faint)", fontSize: "13px" }}>Select a service to inspect its contract.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
