import React from "react";
import { Link } from "react-router-dom";

export const NotFoundPage: React.FC = () => {
  return (
    <div
      className="animate-fade-in"
      style={{
        textAlign: "center",
        padding: "80px 24px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "16px",
      }}
    >
      <div style={{ fontSize: "56px", fontWeight: 800, color: "var(--blue)", fontFamily: "JetBrains Mono, monospace" }}>
        404
      </div>
      <h2 style={{ fontSize: "20px", fontWeight: 600, color: "var(--text)" }}>
        Route Not Found in Arena
      </h2>
      <p style={{ fontSize: "14px", color: "var(--muted)", maxWidth: "420px" }}>
        The requested dashboard route does not exist. Return to the command center overview.
      </p>
      <Link
        to="/"
        style={{
          marginTop: "12px",
          padding: "10px 20px",
          borderRadius: "8px",
          backgroundColor: "rgba(56, 189, 248, 0.15)",
          color: "var(--blue)",
          border: "1px solid rgba(56, 189, 248, 0.3)",
          textDecoration: "none",
          fontWeight: 600,
          fontSize: "13px",
        }}
      >
        ← Return to Overview
      </Link>
    </div>
  );
};
