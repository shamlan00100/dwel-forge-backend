import { Link, useRouterState } from "@tanstack/react-router";
import {
  Home,
  FileText,
  Wallet,
  Sparkles,
  ShoppingBag,
  Wrench,
  Building2,
  TrendingUp,
  Users,
  Vote,
  Receipt,
  Download,
  Briefcase,
  Calendar,
  ClipboardList,
  Banknote,
  Building,
  BadgeCheck,
  BarChart3,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { LangSwitcher } from "./LangSwitcher";
import { useAuth } from "@/lib/auth-context";
import { AppIcon } from "@/components/brand/AppIcon";
import type { Database } from "@/integrations/supabase/types";

type Role = Database["public"]["Enums"]["app_role"];
type Item = { to: string; icon: LucideIcon; labelKey: string };

const MENUS: Record<Role, Item[]> = {
  tenant: [
    { to: "/tenant", icon: Home, labelKey: "nav.overview" },
    { to: "/tenant/rent", icon: Wallet, labelKey: "nav.rent" },
    { to: "/tenant/amenities", icon: Sparkles, labelKey: "nav.amenities" },
    { to: "/tenant/lifestyle", icon: ShoppingBag, labelKey: "nav.lifestyle" },
    { to: "/tenant/maintenance", icon: Wrench, labelKey: "nav.maintenance" },
  ],
  landlord: [
    { to: "/landlord", icon: Home, labelKey: "nav.overview" },
    { to: "/landlord/properties", icon: Building2, labelKey: "nav.properties" },
    { to: "/landlord/investor", icon: TrendingUp, labelKey: "nav.investor" },
    { to: "/landlord/hoa", icon: Users, labelKey: "nav.hoa" },
    { to: "/landlord/agm", icon: Vote, labelKey: "nav.agm" },
    { to: "/landlord/amenities", icon: Sparkles, labelKey: "nav.amenities" },
  ],
  building_manager: [
    { to: "/pm", icon: Home, labelKey: "nav.overview" },
    { to: "/pm/buildings", icon: Building, labelKey: "nav.buildings" },
    { to: "/pm/units", icon: Building2, labelKey: "nav.units" },
    { to: "/pm/leases", icon: FileText, labelKey: "nav.leases" },
    { to: "/pm/receipts", icon: Receipt, labelKey: "nav.receipts" },
    { to: "/pm/amenities", icon: Sparkles, labelKey: "nav.amenities" },
    { to: "/pm/rera-export", icon: Download, labelKey: "nav.reraExport" },
  ],
  vendor: [
    { to: "/vendor", icon: Home, labelKey: "nav.overview" },
    { to: "/vendor/bookings", icon: Calendar, labelKey: "nav.bookings" },
    { to: "/vendor/quotes", icon: ClipboardList, labelKey: "nav.quotes" },
    { to: "/vendor/payouts", icon: Banknote, labelKey: "nav.payouts" },
  ],
  super_admin: [
    { to: "/admin", icon: Home, labelKey: "nav.overview" },
    { to: "/admin/pm-companies", icon: Briefcase, labelKey: "nav.pmCompanies" },
    { to: "/admin/subscriptions", icon: Wallet, labelKey: "nav.subscriptions" },
    { to: "/admin/vendors", icon: BadgeCheck, labelKey: "nav.kyc" },
    { to: "/admin/metrics", icon: BarChart3, labelKey: "nav.metrics" },
  ],
};

export function AppSidebar() {
  const { t } = useTranslation();
  const { role, profile, signOut } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const items = role ? MENUS[role] : [];

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2.5 px-2 py-2">
          <AppIcon
            role={
              role === "tenant"
                ? "tenant"
                : role === "landlord"
                  ? "owner"
                  : role === "building_manager"
                    ? "manager"
                    : role === "vendor"
                      ? "vendor"
                      : "neutral"
            }
            variant="dark"
            size={32}
          />
          <div className="flex flex-col leading-tight">
            <span className="font-brand text-base font-bold tracking-tight">
              dwel<span className="font-extralight tracking-wider opacity-60">.io</span>
            </span>
            <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-[color:var(--accent)] opacity-90">
              {role ? t(`roles.${role}`) : ""}
            </span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{profile?.full_name ?? ""}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => {
                const active = pathname === item.to || pathname.startsWith(item.to + "/");
                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton asChild isActive={active}>
                      <Link to={item.to}>
                        <item.icon className="h-4 w-4" />
                        <span>{t(item.labelKey)}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <div className="flex flex-col gap-1 p-2">
          <LangSwitcher />
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            <Settings className="h-4 w-4" />
            {t("common.signOut")}
          </Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
