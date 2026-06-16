import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { DashboardShell } from "@/components/DashboardShell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminMetricsTab } from "@/components/admin/AdminMetricsTab";
import { AdminSubscriptionsTab } from "@/components/admin/AdminSubscriptionsTab";
import { AdminVendorKycTab } from "@/components/admin/AdminVendorKycTab";
import { AdminCommissionsTab } from "@/components/admin/AdminCommissionsTab";
import { AdminSeedTab } from "@/components/admin/AdminSeedTab";
import { AdminWaitlistTab } from "@/components/admin/AdminWaitlistTab";
import { useHashTab } from "@/hooks/use-hash-tab";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminHome,
});

function AdminHome() {
  const { t } = useTranslation();
  const tabs = useHashTab("metrics");
  return (
    <DashboardShell title={t("admin.workspaceTitle")} subtitle={t("admin.workspaceSubtitle")}>
      <Tabs value={tabs.value} onValueChange={tabs.onValueChange} className="w-full">
        <TabsList className="flex h-auto w-full flex-nowrap overflow-x-auto justify-start gap-1 sm:flex-wrap">
          <TabsTrigger value="metrics">{t("nav.metrics")}</TabsTrigger>
          <TabsTrigger value="waitlist">Waitlist</TabsTrigger>
          <TabsTrigger value="pms">{t("nav.subscriptions")}</TabsTrigger>
          <TabsTrigger value="kyc">{t("nav.kyc")}</TabsTrigger>
          <TabsTrigger value="commissions">{t("nav.commissions")}</TabsTrigger>
          <TabsTrigger value="seed">Seed data</TabsTrigger>
        </TabsList>
        <TabsContent value="metrics" className="mt-4"><AdminMetricsTab /></TabsContent>
        <TabsContent value="waitlist" className="mt-4"><AdminWaitlistTab /></TabsContent>
        <TabsContent value="pms" className="mt-4"><AdminSubscriptionsTab /></TabsContent>
        <TabsContent value="kyc" className="mt-4"><AdminVendorKycTab /></TabsContent>
        <TabsContent value="commissions" className="mt-4"><AdminCommissionsTab /></TabsContent>
        <TabsContent value="seed" className="mt-4"><AdminSeedTab /></TabsContent>
      </Tabs>

    </DashboardShell>
  );
}
