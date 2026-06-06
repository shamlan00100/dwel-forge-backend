import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth-context";
import { BrandMark, type BrandRole } from "@/components/brand/BrandMark";
import type { Database } from "@/integrations/supabase/types";

const ROLE_TO_BRAND: Record<Database["public"]["Enums"]["app_role"], BrandRole> = {
  tenant: "tenant",
  landlord: "owner",
  building_manager: "manager",
  vendor: "vendor",
  super_admin: "neutral",
};

export function DashboardShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { role } = useAuth();
  const brandRole: BrandRole = role ? ROLE_TO_BRAND[role] : "neutral";

  return (
    <div className="space-y-6">
      <div className="role-header flex flex-wrap items-center justify-between gap-3 pl-5">
        <div className="flex items-center gap-3">
          <BrandMark role={brandRole} size={40} />
          <div>
            <h1 className="font-display text-2xl tracking-tight">{title}</h1>
            {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
