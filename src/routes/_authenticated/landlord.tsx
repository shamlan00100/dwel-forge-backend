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
  const [selectedUnit, setSelectedUnit] = useState<string>(ALL_UNITS);

  const { data: units = [] } = useQuery<UnitRow[]>({
    enabled: !!user,
    queryKey: ["landlord-units-switcher", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("properties")
        .select("id, unit_number, building_id, is_leased, is_owner_occupied, unit_mode, buildings:building_id ( name )")
        .order("unit_number");
      if (error) throw error;
      return (data ?? []) as unknown as UnitRow[];
    },
  });

  const portfolioMode: Mode = useMemo(() => {
    if (units.length === 0) return "none";
    const hasOwner = units.some((r) => r.is_owner_occupied);
    const hasLeased = units.some((r) => r.is_leased && !r.is_owner_occupied);
    const hasVacant = units.some((r) => !r.is_leased && !r.is_owner_occupied);
    const flags = [hasOwner, hasLeased, hasVacant].filter(Boolean).length;
    if (flags > 1) return "mixed";
    if (hasOwner) return "owner";
    if (hasLeased) return "leased";
    return "vacant";
  }, [units]);

  const modeLabel: Record<Mode, string> = {
    owner: t("landlord.modeResident"),
    leased: t("landlord.modeInvestor"),
    vacant: t("landlord.modeVacant"),
    mixed: t("landlord.modeMixed"),
    none: t("landlord.noProperties"),
  };

  // Group units by building for the picker
  const grouped = useMemo(() => {
    const map = new Map<string, { name: string; rows: UnitRow[] }>();
    units.forEach((u) => {
      const key = u.building_id;
      if (!map.has(key)) map.set(key, { name: u.buildings?.name ?? "—", rows: [] });
      map.get(key)!.rows.push(u);
    });
    return Array.from(map.entries());
  }, [units]);

  const activeUnit = selectedUnit === ALL_UNITS ? null : units.find((u) => u.id === selectedUnit) ?? null;
  const activeMode = activeUnit ? effectiveUnitMode(activeUnit) : null;

  // Tab visibility — All Units uses portfolio aggregate; per-unit uses unit_mode
  const showInvestor = activeUnit
    ? activeMode === "investment"
    : portfolioMode === "leased" || portfolioMode === "mixed";
  const showResidentTabs = activeUnit
    ? activeMode === "residential" || activeMode === "investment"
    : true;

  return (
    <DashboardShell
      title={t("nav.overview")}
      subtitle={t("tagline")}
      actions={
        <div className="flex items-center gap-2">
          <Badge variant="secondary">
            {activeUnit
              ? activeMode === "residential"
                ? t("landlord.modeResident")
                : activeMode === "investment"
                  ? t("landlord.modeInvestor")
                  : t("landlord.modeVacant")
              : modeLabel[portfolioMode]}
          </Badge>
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
                  onAdded={() => qc.invalidateQueries({ queryKey: ["landlord-units-switcher"] })}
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
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card/50 px-3 py-2">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Unit
            </span>
            <Select value={selectedUnit} onValueChange={setSelectedUnit}>
              <SelectTrigger className="h-9 w-auto min-w-[220px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_UNITS}>All Units ({units.length})</SelectItem>
                {grouped.map(([buildingId, g]) => (
                  <SelectGroup key={buildingId}>
                    <SelectLabel>{g.name}</SelectLabel>
                    {g.rows.map((u) => {
                      const m = effectiveUnitMode(u);
                      return (
                        <SelectItem key={u.id} value={u.id}>
                          {u.unit_number} · {m === "residential" ? "Resident" : m === "investment" ? "Investor" : "Vacant"}
                        </SelectItem>
                      );
                    })}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
            {activeUnit && (
              <span className="text-xs text-muted-foreground">
                Showing tabs for {activeUnit.buildings?.name} · {activeUnit.unit_number}
              </span>
            )}
          </div>

          <Tabs value={tabs.value} onValueChange={tabs.onValueChange} className="space-y-4">
            <TabsList className="flex-wrap">
              <TabsTrigger value="properties">{t("nav.properties")}</TabsTrigger>
              {showInvestor && <TabsTrigger value="rent">{t("landlord.verificationQueue")}</TabsTrigger>}
              {showResidentTabs && <TabsTrigger value="service-charges">{t("finance.tabServiceCharges")}</TabsTrigger>}
              {showResidentTabs && <TabsTrigger value="soa">{t("finance.tabSoa")}</TabsTrigger>}
              {showInvestor && <TabsTrigger value="yield">{t("nav.investor")}</TabsTrigger>}
              <TabsTrigger value="hoa">{t("nav.hoa")}</TabsTrigger>
              <TabsTrigger value="assets">Asset Register</TabsTrigger>
              <TabsTrigger value="vault">Vault</TabsTrigger>
              {showResidentTabs && <TabsTrigger value="amenities">{t("nav.amenities")}</TabsTrigger>}
              {showResidentTabs && <TabsTrigger value="lifestyle">{t("nav.lifestyle")}</TabsTrigger>}
            </TabsList>
            <TabsContent value="properties"><PropertiesPanel /></TabsContent>
            {showInvestor && <TabsContent value="rent"><ReceiptApprovalTab /></TabsContent>}
            {showResidentTabs && <TabsContent value="service-charges"><ServiceChargesCard /></TabsContent>}
            {showResidentTabs && <TabsContent value="soa"><StatementOfAccount variant="landlord" /></TabsContent>}
            {showInvestor && <TabsContent value="yield"><YieldTab /></TabsContent>}
            <TabsContent value="hoa"><HoaAgmTab /></TabsContent>
            <TabsContent value="assets"><AssetRegisterTab scope="owner" /></TabsContent>
            <TabsContent value="vault"><DocVault scope="owner" /></TabsContent>
            {showResidentTabs && <TabsContent value="amenities"><AmenitiesTab /></TabsContent>}
            {showResidentTabs && <TabsContent value="lifestyle"><LifestyleTab /></TabsContent>}
          </Tabs>
        </div>
      )}
    </DashboardShell>
  );
}
