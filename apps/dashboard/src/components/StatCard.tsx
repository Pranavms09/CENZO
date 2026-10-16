import React from "react";

interface StatCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  badge?: string;
  badgeType?: "info" | "success" | "warning";
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subValue,
  badge,
  badgeType = "info",
}) => {
  const badgeColors = {
    info: { bg: "rgba(56, 189, 248, 0.12)", text: "var(--blue)", border: "rgba(56, 189, 248, 0.25)" },
    success: { bg: "rgba(16, 185, 129, 0.12)", text: "var(--green)", border: "rgba(16, 185, 129, 0.25)" },
    warning: { bg: "rgba(245, 158, 11, 0.12)", text: "var(--amber)", border: "rgba(245, 158, 11, 0.25)" },
  };

  const currentBadge = badgeColors[badgeType];

  return (
    <div
      style={{
        backgroundColor: "var(--surface)",
        border: "1px solid var(--ov-08)",
        borderRadius: "14px",
        padding: "20px 22px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        backdropFilter: "blur(10px)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
        <span style={{ fontSize: "13px", color: "var(--muted)", fontWeight: 500, letterSpacing: "0.02em" }}>
          {label}
        </span>
        {badge && (
          <span
            style={{
              fontSize: "11px",
              padding: "2px 8px",
              borderRadius: "9999px",
              backgroundColor: currentBadge.bg,
              color: currentBadge.text,
              border: `1px solid ${currentBadge.border}`,
              fontWeight: 600,
            }}
          >
            {badge}
          </span>
        )}
      </div>

      <div>
        <div style={{ fontSize: "28px", fontWeight: 700, color: "var(--text)", letterSpacing: "-0.03em" }}>
          {value}
        </div>
        {subValue && (
          <div style={{ fontSize: "12px", color: "var(--faint)", marginTop: "4px" }}>
            {subValue}
          </div>
        )}
      </div>
    </div>
  );
};
