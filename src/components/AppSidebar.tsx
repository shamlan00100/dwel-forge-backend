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
  Receipt,
  Download,
  Briefcase,
  Calendar,
  ClipboardList,
  Banknote,
  BadgeCheck,
  BarChart3,
  LogOut,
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
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { LangSwitcher } from "./LangSwitcher";
import { useAuth } from "@/lib/auth-context";
import { AppIcon } from "@/components/brand/AppIcon";
import type { Database } from "@/integrations/supabase/types";

type Role = Database["public"]["Enums"]["app_role"];
type Item = { to: string; hash?: string; icon: LucideIcon; labelKey: string };

const MENUS: Record<Role, Item[]> = {
  tenant: [
    { to: "/tenant", icon: Home, labelKey: "nav.overview" },
    { to: "/tenant", hash: "rent", icon: Wallet, labelKey: "nav.rent" },
    { to: "/tenant", hash: "soa", icon: FileText, labelKey: "finance.tabSoa" },
    { to: "/tenant", hash: "amenities", icon: Sparkles, labelKey: "nav.amenities" },
    { to: "/tenant", hash: "lifestyle", icon: ShoppingBag, labelKey: "nav.lifestyle" },
    { to: "/tenant", hash: "maintenance", icon: Wrench, labelKey: "nav.maintenance" },
  ],
  landlord: [
    { to: "/landlord", icon: Home, labelKey: "nav.overview" },
    { to: "/landlord", hash: "properties", icon: Building2, labelKey: "nav.properties" },
    { to: "/landlord", hash: "service-charges", icon: Receipt, labelKey: "finance.tabServiceCharges" },
    { to: "/landlord", hash: "soa", icon: FileText, labelKey: "finance.tabSoa" },
    { to: "/landlord", hash: "yield", icon: TrendingUp, labelKey: "nav.investor" },
    { to: "/landlord", hash: "hoa", icon: Users, labelKey: "nav.hoa" },
    { to: "/landlord", hash: "amenities", icon: Sparkles, labelKey: "nav.amenities" },
  ],
  building_manager: [
    { to: "/pm", icon: Home, labelKey: "nav.overview" },
    { to: "/pm", hash: "directory", icon: Building2, labelKey: "pm.tabDirectory" },
    { to: "/pm", hash: "finance", icon: Wallet, labelKey: "finance.tab" },
    { to: "/pm", hash: "amenities", icon: Sparkles, labelKey: "pm.tabAmenities" },
    { to: "/pm", hash: "maintenance", icon: Wrench, labelKey: "pm.tabMaintenance" },
    { to: "/pm", hash: "hoa", icon: Users, labelKey: "pm.tabHoa" },
    { to: "/pm", hash: "rera", icon: Download, labelKey: "nav.reraExport" },
  ],
  vendor: [
    { to: "/vendor", icon: Home, labelKey: "nav.overview" },
    { to: "/vendor", hash: "calendar", icon: Calendar, labelKey: "nav.bookings" },
    { to: "/vendor", hash: "quotes", icon: ClipboardList, labelKey: "nav.quotes" },
    { to: "/vendor", hash: "payouts", icon: Banknote, labelKey: "nav.payouts" },
  ],
  super_admin: [
    { to: "/admin", icon: Home, labelKey: "nav.overview" },
    { to: "/admin", hash: "pms", icon: Briefcase, labelKey: "nav.subscriptions" },
    { to: "/admin", hash: "kyc", icon: BadgeCheck, labelKey: "nav.kyc" },
    { to: "/admin", hash: "commissions", icon: Wallet, labelKey: "nav.commissions" },
    { to: "/admin", hash: "metrics", icon: BarChart3, labelKey: "nav.metrics" },
  ],
};

export function AppSidebar() {
  const { t } = useTranslation();
  const { role, profile, signOut } = useAuth();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const hash = useRouterState({ select: (s) => s.location.hash });
  const { isMobile, setOpenMobile } = useSidebar();
  const items = role ? MENUS[role] : [];

  const handleNav = () => {
    if (isMobile) setOpenMobile(false);
  };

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
                const pathMatch = pathname === item.to;
                const active = item.hash
                  ? pathMatch && hash === item.hash
                  : pathMatch && (!hash || hash.length === 0);
                const key = `${item.to}#${item.hash ?? ""}`;
                return (
                  <SidebarMenuItem key={key}>
                    <SidebarMenuButton asChild isActive={active}>
                      <Link
                        to={item.to}
                        hash={item.hash}
                        resetScroll={false}
                        onClick={handleNav}
                      >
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
            <LogOut className="h-4 w-4" />
            {t("common.signOut")}
          </Button>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
