import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { apiClient } from "../api/client";
import { ENV } from "../config/env";
import { formatAddress } from "../utils/format";

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const location = useLocation();
  const [isMock, setIsMock] = useState(apiClient.isMockMode());

  type Theme = "system" | "light" | "dark";
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const t = localStorage.getItem("theme");
      return t === "light" || t === "dark" ? t : "system";
    } catch {
      return "system";
    }
  });
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") root.removeAttribute("data-theme");
    else root.setAttribute("data-theme", theme);
    try {
      if (theme === "system") localStorage.removeItem("theme");
      else localStorage.setItem("theme", theme);
    } catch {
      /* storage unavailable: theme still applies for this session */
    }
  }, [theme]);
  const nextTheme: Theme = theme === "system" ? "light" : theme === "light" ? "dark" : "system";

  const toggleMock = () => {
    const next = !isMock;
    apiClient.setMockMode(next);
    setIsMock(next);
  };

  const navItems = [
    { label: "Overview", path: "/" },
    { label: "Sellers & Services", path: "/sellers" },
    { label: "Registry", path: "/registry" },
    { label: "Settled Ledger", path: "/ledger" },
    { label: "Run a Task", path: "/task" },
    { label: "Replay Claims", path: "/claims" },
  ];

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Top Protocol Status Bar */}
      <div
        style={{
          backgroundColor: "var(--surface)",
          borderBottom: "1px solid var(--ov-08)",
          padding: "6px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "8px",
          fontSize: "12px",
          color: "var(--muted)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
          {/* Strictly labeled testnet */}
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "2px 8px",
              borderRadius: "9999px",
              backgroundColor: "rgba(245, 158, 11, 0.15)",
              color: "var(--amber)",
              fontWeight: 600,
              letterSpacing: "0.05em",
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: "var(--amber)" }} />
            TESTNET ONLY: BASE SEPOLIA (84532)
          </span>

          <span>
            USDC:{" "}
            <a
              href={`https://sepolia.basescan.org/token/${ENV.USDC_ADDRESS}`}
              target="_blank"
              rel="noreferrer"
              style={{ color: "var(--blue)", textDecoration: "none", fontFamily: "JetBrains Mono, monospace" }}
            >
              {formatAddress(ENV.USDC_ADDRESS, 6)}
            </a>
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
          <span style={{ color: isMock ? "var(--violet)" : "var(--green)", fontWeight: 500 }}>
            {isMock ? "Mock Engine Active" : "Live Agent RPC"}
          </span>
          <button
            onClick={() => setTheme(nextTheme)}
            style={{
              padding: "3px 10px",
              fontSize: "11px",
              borderRadius: "6px",
              backgroundColor: "var(--ov-06)",
              border: "1px solid var(--ov-15)",
              color: "var(--text-2)",
              cursor: "pointer",
            }}
            aria-label={`Theme: ${theme}. Switch to ${nextTheme}`}
            title="Cycle theme: system, light, dark"
          >
            Theme: {theme}
          </button>
          <button
            onClick={toggleMock}
            style={{
              padding: "3px 10px",
              fontSize: "11px",
              borderRadius: "6px",
              backgroundColor: "var(--ov-06)",
              border: "1px solid var(--ov-15)",
              color: "var(--text-2)",
              cursor: "pointer",
            }}
            title="Toggle between mock fixture data and live local seller servers"
          >
            Switch to {isMock ? "Live" : "Mock"}
          </button>
        </div>
      </div>

      {/* Main Header / Navigation */}
      <header
        style={{
          borderBottom: "1px solid var(--ov-06)",
          padding: "16px 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px",
          backgroundColor: "var(--header-bg)",
          backdropFilter: "blur(12px)",
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: "10px",
              background: "linear-gradient(135deg, var(--blue), var(--violet))",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: "18px",
              color: "#08090d",
            }}
          >
            K
          </div>
          <div>
            <h1 style={{ fontSize: "18px", fontWeight: 700, letterSpacing: "-0.02em", color: "var(--text)" }}>
              Kurukshetra
            </h1>
            <p style={{ fontSize: "11px", color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Agent Economy Arena • x402 v2
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                style={{
                  padding: "8px 16px",
                  borderRadius: "8px",
                  fontSize: "14px",
                  fontWeight: 500,
                  textDecoration: "none",
                  color: isActive ? "var(--text)" : "var(--muted)",
                  backgroundColor: isActive ? "var(--ov-08)" : "transparent",
                  border: isActive ? "1px solid var(--ov-12)" : "1px solid transparent",
                  transition: "all 0.15s ease",
                }}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Main Page Content */}
      <main style={{ flex: 1, maxWidth: "1280px", width: "100%", margin: "0 auto", padding: "28px 24px" }}>
        {children}
      </main>

      {/* Protocol Guard Footer */}
      <footer
        style={{
          borderTop: "1px solid var(--ov-06)",
          padding: "20px 24px",
          textAlign: "center",
          fontSize: "12px",
          color: "var(--faint)",
          backgroundColor: "var(--surface)",
        }}
      >
        <p>
          Kurukshetra Agent Economy • Settled on Base Sepolia (<code style={{ color: "var(--muted)" }}>eip155:84532</code>)
          via x402 v2 &amp; EIP-3009 Auth.
        </p>
        <p style={{ marginTop: "4px", fontSize: "11px", color: "var(--faint)" }}>
          Invariants: No charge on seller failure (only 2xx settles) • Postgres atomic replay guard • Exact USDC integer base units.
        </p>
      </footer>
    </div>
  );
};
