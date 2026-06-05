import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Building2, Home, KeyRound, DoorOpen } from "lucide-react";

type Mode = "owner" | "leased" | "vacant";
type Building = { id: string; name: string; address: string | null };

interface Props {
  trigger?: React.ReactNode;
}

export function ManageUnitsDialog({ trigger }: Props) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  // Link state
  const [code, setCode] = useState("");
  const [linking, setLinking] = useState(false);

  // Add unit state
  const [buildingId, setBuildingId] = useState<string>("");
  const [unitNumber, setUnitNumber] = useState("");
  const [mode, setMode] = useState<Mode>("owner");
  const [adding, setAdding] = useState(false);

  const { data: buildings = [], refetch } = useQuery<Building[]>({
    enabled: !!user && open,
    queryKey: ["landlord-buildings", user?.id],
    queryFn: async () => {
      const { data: props, error } = await supabase
        .from("properties")
        .select("building_id, buildings:building_id ( id, name, address )")
        .eq("landlord_id", user!.id);
      if (error) throw error;
      const map = new Map<string, Building>();
      (props ?? []).forEach((r: { buildings: Building | null }) => {
        if (r.buildings) map.set(r.buildings.id, r.buildings);
      });
      // include localStorage default if present
      const def = typeof window !== "undefined" ? localStorage.getItem("dwel_default_building") : null;
      if (def && !map.has(def)) {
        const { data: b } = await supabase
          .from("buildings")
          .select("id, name, address")
          .eq("id", def)
          .maybeSingle();
        if (b) map.set(b.id, b as Building);
      }
      return Array.from(map.values());
    },
  });

  useEffect(() => {
    if (buildings.length && !buildingId) setBuildingId(buildings[0].id);
  }, [buildings, buildingId]);

  const linkBuilding = async () => {
    const trimmed = code.trim();
    if (!trimmed) return;
    setLinking(true);
    try {
      const { data, error } = await supabase.rpc("landlord_link_building", {
        p_building_code: trimmed,
      });
      if (error) throw error;
      if (data) {
        localStorage.setItem("dwel_default_building", String(data));
        setBuildingId(String(data));
      }
      toast.success(t("empty.landlordSuccess"));
      setCode("");
      await refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid code");
    } finally {
      setLinking(false);
    }
  };

  const addUnit = async () => {
    if (!buildingId || !unitNumber.trim()) return;
    setAdding(true);
    try {
      const { error } = await supabase.rpc("landlord_add_unit", {
        p_building_id: buildingId,
        p_unit_number: unitNumber.trim(),
        p_mode: mode,
      });
      if (error) throw error;
      toast.success(t("landlord.unitAdded"));
      setUnitNumber("");
      await qc.invalidateQueries({ queryKey: ["landlord-properties"] });
      await qc.invalidateQueries({ queryKey: ["landlord-mode"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add unit");
    } finally {
      setAdding(false);
    }
  };

  const ModeButton = ({ value, icon: Icon, label }: { value: Mode; icon: typeof Home; label: string }) => (
    <Button
      type="button"
      variant={mode === value ? "default" : "outline"}
      onClick={() => setMode(value)}
      className="h-auto flex-col gap-1 py-3"
    >
      <Icon className="h-4 w-4" />
      <span className="text-xs">{label}</span>
    </Button>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm" variant="default">
            <Plus className="mr-1.5 h-4 w-4" /> {t("landlord.manageUnits")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("landlord.manageUnits")}</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="add" className="space-y-4">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="add">{t("landlord.addUnit")}</TabsTrigger>
            <TabsTrigger value="link">
              <Building2 className="mr-1 h-3.5 w-3.5" /> {t("landlord.linkBuilding")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="add" className="space-y-4">
            {buildings.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("landlord.noBuildingsLinked")}</p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label>{t("landlord.building")}</Label>
                  <Select value={buildingId} onValueChange={setBuildingId}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {buildings.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="unum">{t("landlord.unitNumber")}</Label>
                  <Input
                    id="unum"
                    value={unitNumber}
                    onChange={(e) => setUnitNumber(e.target.value)}
                    placeholder="A-101"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t("landlord.unitMode")}</Label>
                  <div className="grid grid-cols-3 gap-2">
                    <ModeButton value="owner" icon={Home} label={t("landlord.modeResident")} />
                    <ModeButton value="leased" icon={KeyRound} label={t("landlord.modeInvestor")} />
                    <ModeButton value="vacant" icon={DoorOpen} label={t("landlord.modeVacant")} />
                  </div>
                </div>
                <Button className="w-full" disabled={adding || !unitNumber.trim() || !buildingId} onClick={addUnit}>
                  {adding ? t("common.loading") : t("landlord.addUnit")}
                </Button>
              </>
            )}
          </TabsContent>

          <TabsContent value="link" className="space-y-4">
            <p className="text-sm text-muted-foreground">{t("landlord.linkBuildingHint")}</p>
            <div className="space-y-1.5">
              <Label htmlFor="bcode">{t("onboarding.buildingCode")}</Label>
              <Input
                id="bcode"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="BLDG-XXXXXX"
                className="font-mono"
              />
            </div>
            <Button className="w-full" disabled={linking || !code.trim()} onClick={linkBuilding}>
              {linking ? t("common.loading") : t("empty.linkButton")}
            </Button>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
