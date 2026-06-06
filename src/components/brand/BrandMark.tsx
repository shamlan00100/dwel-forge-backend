import type { CSSProperties } from "react";

export type BrandRole = "tenant" | "owner" | "manager" | "vendor" | "neutral";

type Palette = {
  container: string;
  stroke: string;
  stem: string;
  bowl: string;
};

const PALETTES: Record<BrandRole, Palette> = {
  neutral: { container: "#ffffff", stroke: "#d1fae5", stem: "#a7f3d0", bowl: "#064e3b" },
  owner:   { container: "#ffffff", stroke: "#d1fae5", stem: "#a7f3d0", bowl: "#064e3b" },
  tenant:  { container: "#ffffff", stroke: "#bae6fd", stem: "#bae6fd", bowl: "#0ea5e9" },
  manager: { container: "#ffffff", stroke: "#ddd6fe", stem: "#ddd6fe", bowl: "#7c3aed" },
  vendor:  { container: "#ffffff", stroke: "#fde68a", stem: "#fde68a", bowl: "#f59e0b" },
};

const DARK_OVERRIDES: Partial<Record<BrandRole, Partial<Palette>>> = {
  neutral: { container: "#031210", stroke: "rgba(16,185,129,.35)" },
  owner:   { container: "#031210", stroke: "rgba(16,185,129,.35)" },
  tenant:  { container: "#03131f", stroke: "rgba(14,165,233,.35)" },
  manager: { container: "#150f24", stroke: "rgba(124,58,237,.4)" },
  vendor:  { container: "#1f1607", stroke: "rgba(245,158,11,.4)" },
};

export function BrandMark({
  role = "neutral",
  size = 28,
  withWordmark = false,
  wordmarkColor,
  ioColor,
  variant = "light",
  className,
  style,
}: {
  role?: BrandRole;
  size?: number;
  withWordmark?: boolean;
  wordmarkColor?: string;
  ioColor?: string;
  variant?: "light" | "dark";
  className?: string;
  style?: CSSProperties;
}) {
  const base = PALETTES[role];
  const p = variant === "dark" ? { ...base, ...(DARK_OVERRIDES[role] ?? {}) } : base;
  const fontSize = Math.round(size * 0.78);

  return (
    <span
      className={className}
      style={{ display: "inline-flex", alignItems: "center", gap: Math.round(size * 0.36), ...style }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <rect width="100" height="100" rx="22" fill={p.container} stroke={p.stroke} strokeWidth="2" />
        <rect x="19" y="14" width="13" height="72" rx="4" fill={p.stem} />
        <path d="M 32 20 L 32 80 A 28 28 0 1 0 32 20 Z" fill={p.bowl} />
        <rect x="19" y="14" width="13" height="72" rx="4" fill={p.stem} />
      </svg>
      {withWordmark && (
        <span style={{ display: "inline-flex", alignItems: "baseline" }}>
          <span
            style={{
              fontFamily: "'Outfit', sans-serif",
              fontWeight: 700,
              letterSpacing: "-0.03em",
              color: wordmarkColor ?? "var(--foreground)",
              fontSize,
              lineHeight: 1,
            }}
          >
            dwel
          </span>
          <span
            style={{
              fontFamily: "'Outfit', sans-serif",
              fontWeight: 200,
              letterSpacing: "0.04em",
              color: ioColor ?? "var(--muted-foreground)",
              marginLeft: 2,
              fontSize,
              lineHeight: 1,
            }}
          >
            .io
          </span>
        </span>
      )}
    </span>
  );
}
