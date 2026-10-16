import React from "react";

interface ErrorBannerProps {
  title: string;
  message: string;
  onRetry?: () => void;
}

/** Visible, accessible API-failure banner. */
export const ErrorBanner: React.FC<ErrorBannerProps> = ({ title, message, onRetry }) => (
  <div
    role="alert"
    style={{
      border: "1px solid var(--red)",
      backgroundColor: "rgba(248, 113, 113, 0.12)",
      color: "var(--text)",
      borderRadius: "10px",
      padding: "12px 16px",
      fontSize: "14px",
      overflowWrap: "anywhere",
      display: "flex",
      flexDirection: "column",
      gap: "8px",
    }}
  >
    <strong style={{ color: "var(--red)" }}>{title}</strong>
    <span>{message}</span>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        style={{
          alignSelf: "flex-start",
          padding: "6px 14px",
          borderRadius: "6px",
          border: "1px solid var(--ov-15)",
          backgroundColor: "var(--ov-06)",
          color: "var(--text)",
          cursor: "pointer",
          font: "inherit",
        }}
      >
        Retry
      </button>
    )}
  </div>
);
