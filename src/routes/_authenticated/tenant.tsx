import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { DashboardShell } from "@/components/DashboardShell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RentTab } from "@/components/tenant/RentTab";
import { AmenitiesTab } from "@/components/tenant/AmenitiesTab";
import { LifestyleTab } from "@/components/tenant/LifestyleTab";
import { MaintenanceTab } from "@/components/tenant/MaintenanceTab";
import { StatementOfAccount } from "@/components/finance/StatementOfAccount";
import { LinkInviteCard } from "@/components/LinkInviteCard";
import { useHashTab } from "@/hooks/use-hash-tab";

export const Route = createFileRoute("/_authenticated/tenant")({
  component: TenantHome,
});

function TenantHome() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const tabs = useHashTab("rent");

  const { data: leaseCount = 0, isLoading } = useQuery<number>({
    enabled: !!user,
    queryKey: ["tenant-lease-count", user?.id],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("leases")
        .select("id", { count: "exact", head: true })
        .eq("tenant_id", user!.id);
      if (error) throw error;
      return count ?? 0;
    },
  });

  return (
    <DashboardShell title={t("tenant.livingSpaceTitle")} subtitle={t("tagline")}>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
      ) : leaseCount === 0 ? (
        <LinkInviteCard
          variant="tenant"
          onLinked={() => qc.invalidateQueries({ queryKey: ["tenant-lease-count"] })}
        />
      ) : (
        <Tabs value={tabs.value} onValueChange={tabs.onValueChange} className="space-y-4">
          <TabsList className="flex-nowrap overflow-x-auto sm:flex-wrap">
            <TabsTrigger value="rent">{t("nav.rent")}</TabsTrigger>
            <TabsTrigger value="soa">{t("finance.tabSoa")}</TabsTrigger>
            <TabsTrigger value="amenities">{t("nav.amenities")}</TabsTrigger>
            <TabsTrigger value="lifestyle">{t("nav.lifestyle")}</TabsTrigger>
            <TabsTrigger value="maintenance">{t("nav.maintenance")}</TabsTrigger>
          </TabsList>
          <TabsContent value="rent"><RentTab /></TabsContent>
          <TabsContent value="soa"><StatementOfAccount variant="tenant" /></TabsContent>
          <TabsContent value="amenities"><AmenitiesTab /></TabsContent>
          <TabsContent value="lifestyle"><LifestyleTab /></TabsContent>
          <TabsContent value="maintenance"><MaintenanceTab /></TabsContent>
        </Tabs>
      )}
    </DashboardShell>
  );
}
