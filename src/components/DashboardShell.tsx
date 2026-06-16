import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth-context";
import { BrandMark, type BrandRole } from "@/components/brand/BrandMark";
import { InstallAppButton } from "@/components/InstallAppButton";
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
      <div className="role-header grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 pl-1 sm:pl-5">
        <div className="flex min-w-0 items-center gap-3">
          <BrandMark role={brandRole} size={40} className="shrink-0" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-xl tracking-tight sm:text-2xl">{title}</h1>
            {subtitle && <p className="mt-0.5 truncate text-xs text-muted-foreground sm:text-sm">{subtitle}</p>}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <InstallAppButton />
          {actions}
        </div>
      </div>
      {children}
    </div>
  );
}
