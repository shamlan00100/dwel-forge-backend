import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { DashboardShell } from "@/components/DashboardShell";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PropertiesPanel } from "@/components/landlord/PropertiesPanel";
import { ReceiptApprovalTab } from "@/components/landlord/ReceiptApprovalTab";
import { YieldTab } from "@/components/landlord/YieldTab";
import { HoaAgmTab } from "@/components/landlord/HoaAgmTab";
import { ServiceChargesCard } from "@/components/landlord/ServiceChargesCard";
import { StatementOfAccount } from "@/components/finance/StatementOfAccount";
import { AmenitiesTab } from "@/components/tenant/AmenitiesTab";
import { LifestyleTab } from "@/components/tenant/LifestyleTab";
import { AddUnitCard } from "@/components/landlord/AddUnitCard";
import { ManageUnitsDialog } from "@/components/landlord/ManageUnitsDialog";
import { DocVault } from "@/components/DocVault";
import { AssetRegisterTab } from "@/components/asset-register/AssetRegisterTab";
import { useHashTab } from "@/hooks/use-hash-tab";

export const Route = createFileRoute("/_authenticated/landlord")({
  component: LandlordHome,
});

type UnitRow = {
  id: string;
  unit_number: string;
  building_id: string;
  is_leased: boolean;
  is_owner_occupied: boolean;
  unit_mode: string | null;
  buildings: { name: string } | null;
};

const ALL_UNITS = "__all__";

function effectiveUnitMode(u: UnitRow): "residential" | "investment" | "vacant" {
  if (u.unit_mode === "residential" || u.unit_mode === "investment") return u.unit_mode;
  if (u.is_owner_occupied) return "residential";
  if (u.is_leased) return "investment";
  return "vacant";
}

type Mode = "owner" | "leased" | "vacant" | "mixed" | "none";

function LandlordHome() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const tabs = useHashTab("properties");


  const { data: portfolioMode = "none" } = useQuery<Mode>({
    enabled: !!user,
    queryKey: ["landlord-mode", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("properties")
        .select("is_leased, is_owner_occupied");
      if (error) throw error;
      const rows = data ?? [];
      if (rows.length === 0) return "none";
      const hasOwner = rows.some((r) => r.is_owner_occupied);
      const hasLeased = rows.some((r) => r.is_leased && !r.is_owner_occupied);
      const hasVacant = rows.some((r) => !r.is_leased && !r.is_owner_occupied);
      const flags = [hasOwner, hasLeased, hasVacant].filter(Boolean).length;
      if (flags > 1) return "mixed";
      if (hasOwner) return "owner";
      if (hasLeased) return "leased";
      return "vacant";
    },
  });

  const modeLabel: Record<Mode, string> = {
    owner: t("landlord.modeResident"),
    leased: t("landlord.modeInvestor"),
    vacant: t("landlord.modeVacant"),
    mixed: t("landlord.modeMixed"),
    none: t("landlord.noProperties"),
  };
  const showInvestor = portfolioMode === "leased" || portfolioMode === "mixed";

  return (
    <DashboardShell
      title={t("nav.overview")}
      subtitle={t("tagline")}
      actions={
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{modeLabel[portfolioMode]}</Badge>
          {portfolioMode !== "none" && <ManageUnitsDialog />}
        </div>
      }
    >
      {portfolioMode === "none" ? (
        (() => {
          const linkedBuilding =
            typeof window !== "undefined"
              ? localStorage.getItem("dwel_default_building")
              : null;
          if (linkedBuilding) {
            return (
              <div className="space-y-3">
                <p className="text-center text-sm text-muted-foreground">
                  {t("landlord.linkedNoUnits")}
                </p>
                <AddUnitCard
                  buildingId={linkedBuilding}
                  onAdded={() => qc.invalidateQueries({ queryKey: ["landlord-mode"] })}
                />
              </div>
            );
          }
          return (
            <div className="mx-auto max-w-xl rounded-2xl border border-dashed bg-card p-8 text-center">
              <h2 className="text-lg font-semibold">No unit linked yet</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Owner access is invite-only. Your building manager will send you a secure
                invite link bound to your unit and email. Once you accept, your unit will
                appear here automatically.
              </p>
              <p className="mt-3 text-xs text-muted-foreground">
                Already received an invite link? Open it in this browser while signed in
                with the invited email.
              </p>
            </div>
          );
        })()
      ) : (
        <Tabs value={tabs.value} onValueChange={tabs.onValueChange} className="space-y-4">
          <TabsList>
            <TabsTrigger value="properties">{t("nav.properties")}</TabsTrigger>
            {showInvestor && <TabsTrigger value="rent">{t("landlord.verificationQueue")}</TabsTrigger>}
            <TabsTrigger value="service-charges">{t("finance.tabServiceCharges")}</TabsTrigger>
            <TabsTrigger value="soa">{t("finance.tabSoa")}</TabsTrigger>
            {showInvestor && <TabsTrigger value="yield">{t("nav.investor")}</TabsTrigger>}
            <TabsTrigger value="hoa">{t("nav.hoa")}</TabsTrigger>
            <TabsTrigger value="assets">Asset Register</TabsTrigger>
            <TabsTrigger value="vault">Vault</TabsTrigger>
            <TabsTrigger value="amenities">{t("nav.amenities")}</TabsTrigger>
            <TabsTrigger value="lifestyle">{t("nav.lifestyle")}</TabsTrigger>
          </TabsList>
          <TabsContent value="properties"><PropertiesPanel /></TabsContent>
          {showInvestor && <TabsContent value="rent"><ReceiptApprovalTab /></TabsContent>}
          <TabsContent value="service-charges"><ServiceChargesCard /></TabsContent>
          <TabsContent value="soa"><StatementOfAccount variant="landlord" /></TabsContent>
          {showInvestor && <TabsContent value="yield"><YieldTab /></TabsContent>}
          <TabsContent value="hoa"><HoaAgmTab /></TabsContent>
          <TabsContent value="assets"><AssetRegisterTab scope="owner" /></TabsContent>
          <TabsContent value="vault"><DocVault scope="owner" /></TabsContent>
          <TabsContent value="amenities"><AmenitiesTab /></TabsContent>
          <TabsContent value="lifestyle"><LifestyleTab /></TabsContent>
        </Tabs>
      )}
    </DashboardShell>
  );
}
