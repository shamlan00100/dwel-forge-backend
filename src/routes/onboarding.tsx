import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LangSwitcher } from "@/components/LangSwitcher";
import { KeyRound, Building2 } from "lucide-react";

export const Route = createFileRoute("/onboarding")({
  head: () => ({ meta: [{ title: "dwelbh — Setup" }] }),
  component: Onboarding,
});

function Onboarding() {
  const { t } = useTranslation();
  const { user, profile, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const [foreigner, setForeigner] = useState<boolean | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [crNumber, setCrNumber] = useState("");
  const [contactEmail, setContactEmail] = useState("");

  useEffect(() => {
    if (!loading && !user) navigate({ to: "/auth" });
    if (profile?.onboarding_completed) navigate({ to: "/post-auth" });
  }, [user, profile, loading, navigate]);

  // If we have a signed-in user but the profile row hasn't arrived yet,
  // retry once instead of showing an empty welcome card with a dead button.
  useEffect(() => {
    if (loading || !user || profile) return;
    const id = setTimeout(() => {
      void refresh();
    }, 1500);
    return () => clearTimeout(id);
  }, [loading, user, profile, refresh]);

  if (loading || (user && !profile)) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        {t("common.loading")}
      </div>
    );
  }

  const role = profile?.role;
  const needsNationality = role === "tenant" || role === "landlord";
  const needsBuildingCode = false;
  const needsUnitKey = false;
  const needsPmCompany = role === "building_manager";

  const canFinish =
    (!needsNationality || foreigner !== null) &&
    (!needsPmCompany ||
      (companyName.trim().length > 0 &&
        crNumber.trim().length > 0 &&
        contactEmail.trim().length > 0));

  const handleFinish = async () => {
    if (!user || !profile) return;
    setBusy(true);
    try {
      // 1. Optional code linking (skippable — empty-state covers later linking)
      const trimmed = code.trim();
      if (needsBuildingCode && trimmed) {
        const { data, error } = await supabase.rpc("landlord_link_building", {
          p_building_code: trimmed,
        });
        if (error) throw error;
        if (data) localStorage.setItem("dwel_default_building", String(data));
      }
      if (needsUnitKey && trimmed) {
        const { error } = await supabase.rpc("tenant_claim_unit", { p_unit_key: trimmed });
        if (error) throw error;
      }
      if (needsPmCompany) {
        const { error } = await supabase.rpc("pm_bootstrap_company", {
          p_name: companyName.trim(),
          p_cr_number: crNumber.trim(),
          p_contact_email: contactEmail.trim(),
        });
        if (error) throw error;
      }

      // 2. Profile update
      const update: { onboarding_completed: boolean; is_foreigner?: boolean } = {
        onboarding_completed: true,
      };
      if (needsNationality && foreigner !== null) update.is_foreigner = foreigner;
      const { error: profErr } = await supabase
        .from("profiles")
        .update(update)
        .eq("id", user.id);
      if (profErr) throw profErr;

      await refresh();
      navigate({ to: "/post-auth" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Onboarding failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background to-muted/40 p-4">
      <div className="w-full max-w-lg">
        <div className="mb-4 flex justify-end">
          <LangSwitcher />
        </div>
        <Card>
          <CardHeader>
            <CardTitle>{t("onboarding.title")}</CardTitle>
            <p className="text-sm text-muted-foreground">{t("onboarding.subtitle")}</p>
          </CardHeader>
          <CardContent className="space-y-6">
            {needsNationality && (
              <div className="space-y-3">
                <p className="font-medium">{t("onboarding.qNationality")}</p>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant={foreigner === false ? "default" : "outline"}
                    onClick={() => setForeigner(false)}
                    className="h-20"
                  >
                    {t("onboarding.qBahraini")}
                  </Button>
                  <Button
                    type="button"
                    variant={foreigner === true ? "default" : "outline"}
                    onClick={() => setForeigner(true)}
                    className="h-20"
                  >
                    {t("onboarding.qForeign")}
                  </Button>
                </div>
              </div>
            )}

            {needsBuildingCode && (
              <div className="space-y-2">
                <Label htmlFor="code" className="flex items-center gap-2">
                  <Building2 className="h-4 w-4" /> {t("onboarding.buildingCode")}
                </Label>
                <Input
                  id="code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="BLDG-XXXXXX"
                  className="font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  {t("onboarding.buildingCodeHint")}
                </p>
              </div>
            )}

            {needsUnitKey && (
              <div className="space-y-2">
                <Label htmlFor="code" className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4" /> {t("onboarding.unitKey")}
                </Label>
                <Input
                  id="code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="UNIT-XXXXXX"
                  className="font-mono"
                />
                <p className="text-xs text-muted-foreground">
                  {t("onboarding.unitKeyHint")}
                </p>
              </div>
            )}

            {needsPmCompany && (
              <div className="space-y-3">
                <p className="font-medium flex items-center gap-2">
                  <Building2 className="h-4 w-4" /> {t("onboarding.pmCompany")}
                </p>
                <div className="space-y-2">
                  <Label htmlFor="cname">{t("onboarding.companyName")}</Label>
                  <Input id="cname" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cr">{t("onboarding.crNumber")}</Label>
                  <Input id="cr" value={crNumber} onChange={(e) => setCrNumber(e.target.value)} placeholder="12345-1" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cemail">{t("onboarding.contactEmail")}</Label>
                  <Input id="cemail" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
                </div>
                <p className="text-xs text-muted-foreground">{t("onboarding.pmCompanyHint")}</p>
              </div>
            )}

            <Button className="w-full" disabled={!canFinish || busy} onClick={handleFinish}>
              {busy ? t("common.loading") : t("onboarding.finish")}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
