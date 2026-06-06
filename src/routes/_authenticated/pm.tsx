import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { DashboardShell } from "@/components/DashboardShell";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { BuildingsDirectoryTab } from "@/components/pm/BuildingsDirectoryTab";
import { AmenitiesAdminTab } from "@/components/pm/AmenitiesAdminTab";
import { MaintenanceDispatcherTab } from "@/components/pm/MaintenanceDispatcherTab";
import { HoaGovernanceTab } from "@/components/pm/HoaGovernanceTab";
import { SecurityLogTab } from "@/components/pm/SecurityLogTab";
import { ReraExporterTab } from "@/components/pm/ReraExporterTab";
import { PmFinanceTab } from "@/components/pm/PmFinanceTab";
import { DocVault } from "@/components/DocVault";
import { AssetRegisterTab } from "@/components/asset-register/AssetRegisterTab";
import { useHashTab } from "@/hooks/use-hash-tab";



export const Route = createFileRoute("/_authenticated/pm")({
  component: PMHome,
});

function PMHome() {
  const { t } = useTranslation();
  const tabs = useHashTab("directory");
  return (
    <DashboardShell title={t("pm.workspaceTitle")} subtitle={t("pm.workspaceSubtitle")}>
      <Tabs value={tabs.value} onValueChange={tabs.onValueChange} className="w-full">
        <TabsList>
          <TabsTrigger value="directory">{t("pm.tabDirectory")}</TabsTrigger>
          <TabsTrigger value="finance">{t("finance.tab")}</TabsTrigger>
          <TabsTrigger value="amenities">{t("pm.tabAmenities")}</TabsTrigger>
          <TabsTrigger value="maintenance">{t("pm.tabMaintenance")}</TabsTrigger>
          <TabsTrigger value="hoa">{t("pm.tabHoa")}</TabsTrigger>
          <TabsTrigger value="assets">Asset Register</TabsTrigger>
          <TabsTrigger value="vault">Vault</TabsTrigger>
          <TabsTrigger value="security">{t("pm.tabSecurity")}</TabsTrigger>
          <TabsTrigger value="rera">{t("pm.tabRera")}</TabsTrigger>
        </TabsList>
        <TabsContent value="directory" className="mt-4"><BuildingsDirectoryTab /></TabsContent>
        <TabsContent value="finance" className="mt-4"><PmFinanceTab /></TabsContent>
        <TabsContent value="amenities" className="mt-4"><AmenitiesAdminTab /></TabsContent>
        <TabsContent value="maintenance" className="mt-4"><MaintenanceDispatcherTab /></TabsContent>
        <TabsContent value="hoa" className="mt-4"><HoaGovernanceTab /></TabsContent>
        <TabsContent value="assets" className="mt-4"><AssetRegisterTab scope="pm" /></TabsContent>
        <TabsContent value="vault" className="mt-4"><DocVault scope="pm" /></TabsContent>
        <TabsContent value="security" className="mt-4"><SecurityLogTab /></TabsContent>
        <TabsContent value="rera" className="mt-4"><ReraExporterTab /></TabsContent>
      </Tabs>
    </DashboardShell>
  );
}
