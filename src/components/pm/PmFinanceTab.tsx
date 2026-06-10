import { useTranslation } from "react-i18next";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ServiceChargesPanel } from "./finance/ServiceChargesPanel";
import { OperatingExpensesPanel } from "./finance/OperatingExpensesPanel";
import { CapexPanel } from "./finance/CapexPanel";
import { BuildingPLPanel } from "./finance/BuildingPLPanel";
import { FinanceExportPanel } from "./finance/FinanceExportPanel";

export function PmFinanceTab() {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <FinanceExportPanel />
      <Tabs defaultValue="service" className="w-full space-y-4">
        <TabsList className="flex h-auto w-full flex-nowrap overflow-x-auto justify-start gap-1 sm:flex-wrap">
          <TabsTrigger value="service">{t("finance.tabServiceCharges")}</TabsTrigger>
          <TabsTrigger value="opex">{t("finance.tabOpex")}</TabsTrigger>
          <TabsTrigger value="capex">{t("finance.tabCapex")}</TabsTrigger>
          <TabsTrigger value="pl">{t("finance.tabPL")}</TabsTrigger>
        </TabsList>
        <TabsContent value="service"><ServiceChargesPanel /></TabsContent>
        <TabsContent value="opex"><OperatingExpensesPanel /></TabsContent>
        <TabsContent value="capex"><CapexPanel /></TabsContent>
        <TabsContent value="pl"><BuildingPLPanel /></TabsContent>
      </Tabs>
    </div>
  );
}

