import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { DashboardShell } from "@/components/DashboardShell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VendorCalendarTab } from "@/components/vendor/VendorCalendarTab";
import { VendorQuotesTab } from "@/components/vendor/VendorQuotesTab";
import { VendorPayoutsTab } from "@/components/vendor/VendorPayoutsTab";
import { VendorProfileTab } from "@/components/vendor/VendorProfileTab";
import { VendorJobsTab } from "@/components/vendor/VendorJobsTab";
import { useHashTab } from "@/hooks/use-hash-tab";

export const Route = createFileRoute("/_authenticated/vendor")({
  component: VendorHome,
});

function VendorHome() {
  const { t } = useTranslation();
  const tabs = useHashTab("profile");
  return (
    <DashboardShell title={t("vendor.workspaceTitle")} subtitle={t("vendor.workspaceSubtitle")}>
      <Tabs value={tabs.value} onValueChange={tabs.onValueChange} className="w-full">
        <TabsList className="flex h-auto w-full flex-nowrap overflow-x-auto justify-start gap-1 sm:flex-wrap">
          <TabsTrigger value="profile">{t("vendor.profileTab")}</TabsTrigger>
          <TabsTrigger value="jobs">Jobs</TabsTrigger>
          <TabsTrigger value="calendar">{t("nav.bookings")}</TabsTrigger>
          <TabsTrigger value="quotes">{t("nav.quotes")}</TabsTrigger>
          <TabsTrigger value="payouts">{t("nav.payouts")}</TabsTrigger>
        </TabsList>
        <TabsContent value="profile" className="mt-4"><VendorProfileTab /></TabsContent>
        <TabsContent value="jobs" className="mt-4"><VendorJobsTab /></TabsContent>
        <TabsContent value="calendar" className="mt-4"><VendorCalendarTab /></TabsContent>
        <TabsContent value="quotes" className="mt-4"><VendorQuotesTab /></TabsContent>
        <TabsContent value="payouts" className="mt-4"><VendorPayoutsTab /></TabsContent>
      </Tabs>
    </DashboardShell>
  );
}
