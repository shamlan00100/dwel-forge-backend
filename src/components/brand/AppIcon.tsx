import { BrandMark, type BrandRole } from "./BrandMark";

export function AppIcon({
  role = "neutral",
  size = 32,
  variant = "light",
  className,
}: {
  role?: BrandRole;
  size?: number;
  variant?: "light" | "dark";
  className?: string;
}) {
  return <BrandMark role={role} size={size} variant={variant} className={className} />;
}
