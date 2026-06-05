import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound, Building2 } from "lucide-react";

interface Props {
  variant: "tenant" | "landlord";
  onLinked: () => void;
}

export function LinkInviteCard({ variant, onLinked }: Props) {
  const { t } = useTranslation();
  const { refresh } = useAuth();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const trimmed = code.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      if (variant === "tenant") {
        const { error } = await supabase.rpc("tenant_claim_unit", { p_unit_key: trimmed });
        if (error) throw error;
        toast.success(t("empty.tenantSuccess"));
      } else {
        const { data, error } = await supabase.rpc("landlord_link_building", {
          p_building_code: trimmed,
        });
        if (error) throw error;
        if (data) localStorage.setItem("dwel_default_building", String(data));
        toast.success(t("empty.landlordSuccess"));
      }
      setCode("");
      await refresh();
      onLinked();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid code");
    } finally {
      setBusy(false);
    }
  };

  const isT = variant === "tenant";
  const Icon = isT ? KeyRound : Building2;

  return (
    <Card className="mx-auto max-w-xl border-dashed">
      <CardHeader className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
          <Icon className="h-6 w-6 text-primary" />
        </div>
        <CardTitle className="mt-2">
          {isT ? t("empty.tenantTitle") : t("empty.landlordTitle")}
        </CardTitle>
        <p className="mt-1 text-sm text-muted-foreground">
          {isT ? t("empty.tenantBody") : t("empty.landlordBody")}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="invite">
            {isT ? t("onboarding.unitKey") : t("onboarding.buildingCode")}
          </Label>
          <Input
            id="invite"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder={isT ? "UNIT-XXXXXX" : "BLDG-XXXXXX"}
            className="font-mono"
          />
        </div>
        <Button className="w-full" disabled={busy || !code.trim()} onClick={submit}>
          {busy ? t("common.loading") : t("empty.linkButton")}
        </Button>
      </CardContent>
    </Card>
  );
}
