import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { KeyRound, Building2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

type Vendor = {
  id: string;
  company_name: string;
  payout_iban: string | null;
  cr_number: string | null;
  merchant_id: string | null;
  invite_code: string | null;
};

export function VendorProfileTab() {
  const { t } = useTranslation();
  const { user, refresh } = useAuth();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ payout_iban: "", cr_number: "", merchant_id: "" });

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data: row } = await supabase
      .from("vendors")
      .select("id,company_name,cr_number,vendor_private(payout_iban,merchant_id,invite_code)")
      .eq("profile_id", user.id)
      .maybeSingle();
    const priv = (row?.vendor_private ?? null) as { payout_iban: string | null; merchant_id: string | null; invite_code: string | null } | null;
    const data: Vendor | null = row
      ? { id: row.id, company_name: row.company_name, cr_number: row.cr_number, payout_iban: priv?.payout_iban ?? null, merchant_id: priv?.merchant_id ?? null, invite_code: priv?.invite_code ?? null }
      : null;
    setVendor(data);
    if (data) setForm({
      payout_iban: data.payout_iban ?? "",
      cr_number: data.cr_number ?? "",
      merchant_id: data.merchant_id ?? "",
    });
    setLoading(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  async function claim() {
    const trimmed = code.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc("vendor_claim_invite", { p_code: trimmed });
      if (error) throw error;
      toast.success(t("vendor.inviteLinked"));
      setCode("");
      await refresh();
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!vendor) return;
    setBusy(true);
    const { error: vErr } = await supabase.from("vendors").update({
      cr_number: form.cr_number.trim() || null,
    }).eq("id", vendor.id);
    const { error: pErr } = vErr ? { error: null } : await supabase.from("vendor_private").update({
      payout_iban: form.payout_iban.trim() || null,
      merchant_id: form.merchant_id.trim() || null,
    }).eq("vendor_id", vendor.id);
    const error = vErr ?? pErr;
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success(t("common.saved"));
    void load();
  }

  if (loading) return <p className="text-sm text-muted-foreground">{t("common.loading")}</p>;

  if (!vendor) {
    return (
      <Card className="mx-auto max-w-xl border-dashed">
        <CardHeader className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <KeyRound className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="mt-2">{t("vendor.claimTitle")}</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">{t("vendor.claimBody")}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="invite">{t("vendor.inviteCode")}</Label>
            <Input
              id="invite"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="VND-XXXXXX"
              className="font-mono"
            />
          </div>
          <Button className="w-full" disabled={busy || !code.trim()} onClick={() => void claim()}>
            {busy ? t("common.loading") : t("empty.linkButton")}
          </Button>
        </CardContent>
      </Card>
    );
  }

  const incomplete = !form.payout_iban || !form.cr_number || !form.merchant_id;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="h-4 w-4" />{vendor.company_name}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {incomplete && (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>{t("vendor.incompleteTitle")}</AlertTitle>
              <AlertDescription>{t("vendor.incompleteDesc")}</AlertDescription>
            </Alert>
          )}
          <div>
            <Label>{t("vendor.payoutIban")}</Label>
            <Input value={form.payout_iban} onChange={(e) => setForm({ ...form, payout_iban: e.target.value })}
              placeholder="BH00..." className="font-mono" />
          </div>
          <div>
            <Label>{t("vendor.crNumber")}</Label>
            <Input value={form.cr_number} onChange={(e) => setForm({ ...form, cr_number: e.target.value })} placeholder="123456-1" />
          </div>
          <div>
            <Label>{t("vendor.merchantId")}</Label>
            <Input value={form.merchant_id} onChange={(e) => setForm({ ...form, merchant_id: e.target.value })}
              placeholder="BenefitPay / Tap / PayTabs" />
            <p className="mt-1 text-xs text-muted-foreground">{t("vendor.merchantHint")}</p>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Badge variant="outline" className="font-mono">{vendor.invite_code}</Badge>
            <Button disabled={busy} onClick={() => void save()}>
              {busy ? t("common.saving") : t("common.save")}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
