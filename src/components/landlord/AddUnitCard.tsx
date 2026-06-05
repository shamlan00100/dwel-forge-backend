import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Home, KeyRound, DoorOpen, Plus } from "lucide-react";

type Mode = "owner" | "leased" | "vacant";

interface Props {
  buildingId: string;
  onAdded?: () => void;
}

export function AddUnitCard({ buildingId, onAdded }: Props) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [buildingName, setBuildingName] = useState<string>("");
  const [unitNumber, setUnitNumber] = useState("");
  const [mode, setMode] = useState<Mode>("owner");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase
      .from("buildings")
      .select("name")
      .eq("id", buildingId)
      .maybeSingle()
      .then(({ data }) => setBuildingName(data?.name ?? ""));
  }, [buildingId]);

  const submit = async () => {
    if (!unitNumber.trim()) return;
    setBusy(true);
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
      onAdded?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add unit");
    } finally {
      setBusy(false);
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
    <Card className="mx-auto max-w-xl border-dashed">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Plus className="h-5 w-5" /> {t("landlord.addUnitTitle")}
        </CardTitle>
        {buildingName && (
          <p className="text-sm text-muted-foreground">
            {t("landlord.addUnitFor", { name: buildingName })}
          </p>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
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
        <Button className="w-full" disabled={busy || !unitNumber.trim()} onClick={submit}>
          {busy ? t("common.loading") : t("landlord.addUnit")}
        </Button>
      </CardContent>
    </Card>
  );
}
