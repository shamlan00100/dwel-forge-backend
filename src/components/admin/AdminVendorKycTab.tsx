import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { formatIBAN } from "@/lib/iban";
import { BAHRAIN_AREAS } from "@/lib/bahrain-areas";
import { Lock, MapPin, Plus, ShieldCheck, FileText, Copy, KeyRound } from "lucide-react";
import { toast } from "sonner";

type ServiceType = "cleaning" | "car_wash" | "pet_care" | "maintenance";

type Vendor = {
  id: string;
  profile_id: string | null;
  company_name: string;
  service_type: ServiceType;
  commission_rate: number;
  custom_commission_rate: number | null;
  payout_iban: string | null;
  agreement_path: string | null;
  coverage_scope: "national" | "areas";
  coverage_areas: string[];
  invite_code: string | null;
  cr_number_v: string | null;
  merchant_id: string | null;
  full_name?: string;
  cpr_number?: string | null;
};

export function AdminVendorKycTab() {
  const { t } = useTranslation();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [approved, setApproved] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState<{
    company_name: string;
    service_type: ServiceType;
    commission_rate: string;
    coverage_scope: "national" | "areas";
    coverage_areas: string[];
    agreement?: File | null;
  }>({
    company_name: "",
    service_type: "cleaning",
    commission_rate: "15",
    coverage_scope: "national",
    coverage_areas: [],
    agreement: null,
  });

  const load = useCallback(async () => {
    setLoading(true);
    const { data: rawVs } = await supabase
      .from("vendors")
      .select("id,profile_id,company_name,service_type,coverage_scope,coverage_areas,cr_number,vendor_private(commission_rate,custom_commission_rate,payout_iban,agreement_path,invite_code,merchant_id)")
      .order("created_at", { ascending: false });
    const vs = (rawVs ?? []).map(({ vendor_private, ...rest }) => ({
      ...rest,
      ...((vendor_private ?? {}) as Record<string, unknown>),
    }));
    const ids = vs.map((v) => v.profile_id).filter((x): x is string => !!x);
    const { data: profs } = ids.length
      ? await supabase.from("profiles").select("id,full_name,cpr_number").in("id", ids)
      : { data: [] as Array<{ id: string; full_name: string; cpr_number: string | null }> };
    const map = new Map((profs ?? []).map((p) => [p.id, p]));
    setVendors((vs as Array<Record<string, unknown>>).map((v) => ({
      ...(v as unknown as Vendor),
      commission_rate: Number(v.commission_rate ?? 15),
      custom_commission_rate: v.custom_commission_rate != null ? Number(v.custom_commission_rate) : null,
      payout_iban: (v.payout_iban as string | null) ?? null,
      agreement_path: (v.agreement_path as string | null) ?? null,
      invite_code: (v.invite_code as string | null) ?? null,
      merchant_id: (v.merchant_id as string | null) ?? null,
      coverage_areas: (v.coverage_areas as string[] | null) ?? [],
      cr_number_v: (v.cr_number as string | null) ?? null,
      full_name: v.profile_id ? map.get(v.profile_id as string)?.full_name : undefined,
      cpr_number: v.profile_id ? (map.get(v.profile_id as string)?.cpr_number ?? null) : null,
    })));
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function setCommission(id: string, value: number) {
    setVendors((arr) => arr.map((v) => v.id === id ? { ...v, custom_commission_rate: value } : v));
    const { error } = await supabase
      .from("vendor_private").update({ custom_commission_rate: value }).eq("vendor_id", id);
    if (error) toast.error(error.message);
  }

  async function toggleApproval(id: string, checked: boolean) {
    setApproved((a) => ({ ...a, [id]: checked }));
    toast.success(checked ? t("admin.vendorApproved") : t("admin.vendorBlocked"));
  }

  function toggleArea(area: string) {
    setForm((f) => ({
      ...f,
      coverage_areas: f.coverage_areas.includes(area)
        ? f.coverage_areas.filter((a) => a !== area)
        : [...f.coverage_areas, area],
    }));
  }

  async function addVendor() {
    if (!form.company_name.trim()) { toast.error(t("admin.companyRequired")); return; }
    const rate = Number(form.commission_rate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) { toast.error(t("admin.invalidRate")); return; }
    if (form.coverage_scope === "areas" && form.coverage_areas.length === 0) {
      toast.error(t("admin.areasRequired")); return;
    }
    setSaving(true);
    let agreement_path: string | null = null;
    try {
      if (form.agreement) {
        const f = form.agreement;
        const { data: userRes } = await supabase.auth.getUser();
        if (!userRes.user) throw new Error("Not authenticated");
        const safe = f.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `vendor-agreements/${userRes.user.id}/${Date.now()}-${safe}`;
        const { error: upErr } = await supabase.storage.from("dwel-vault").upload(path, f, {
          cacheControl: "3600", upsert: false, contentType: f.type || undefined,
        });
        if (upErr) throw upErr;
        agreement_path = path;
      }
      const { data: inserted, error } = await supabase.from("vendors").insert({
        company_name: form.company_name.trim(),
        service_type: form.service_type,
        coverage_scope: form.coverage_scope,
        coverage_areas: form.coverage_scope === "areas" ? form.coverage_areas : [],
      }).select("id").single();
      if (error) throw error;
      const { data: priv, error: privErr } = await supabase.from("vendor_private")
        .update({ commission_rate: rate, agreement_path })
        .eq("vendor_id", inserted.id)
        .select("invite_code").maybeSingle();
      if (privErr) throw privErr;
      const code = priv?.invite_code ?? "";
      if (code) {
        await navigator.clipboard.writeText(code).catch(() => {});
        toast.success(`${t("admin.vendorAdded")} · ${t("admin.inviteCopied")}: ${code}`);
      } else {
        toast.success(t("admin.vendorAdded"));
      }
      setOpen(false);
      setForm({ company_name: "", service_type: "cleaning", commission_rate: "15", coverage_scope: "national", coverage_areas: [], agreement: null });
      void load();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Alert>
        <ShieldCheck className="h-4 w-4" />
        <AlertTitle>{t("admin.kycTitle")}</AlertTitle>
        <AlertDescription>{t("admin.kycDesc")}</AlertDescription>
      </Alert>

      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-2 h-4 w-4" />{t("admin.addVendor")}</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t("admin.addVendor")}</DialogTitle>
              <DialogDescription>{t("admin.addVendorDesc")}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{t("admin.companyName")}</Label>
                <Input value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} />
              </div>
              <div>
                <Label>{t("admin.serviceType")}</Label>
                <Select value={form.service_type} onValueChange={(v) => setForm({ ...form, service_type: v as ServiceType })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cleaning">{t("services.cleaning")}</SelectItem>
                    <SelectItem value="car_wash">{t("services.car_wash")}</SelectItem>
                    <SelectItem value="pet_care">{t("services.pet_care")}</SelectItem>
                    <SelectItem value="maintenance">{t("services.maintenance")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("admin.commissionRate")} (%)</Label>
                <Input type="number" min={0} max={100} step={0.5}
                  value={form.commission_rate}
                  onChange={(e) => setForm({ ...form, commission_rate: e.target.value })} />
              </div>
              <div>
                <Label>{t("admin.coverage")}</Label>
                <Select value={form.coverage_scope} onValueChange={(v) => setForm({ ...form, coverage_scope: v as "national" | "areas" })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="national">{t("admin.coverageNational")}</SelectItem>
                    <SelectItem value="areas">{t("admin.coverageAreas")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {form.coverage_scope === "areas" && (
                <div className="space-y-2 rounded-md border p-3">
                  <p className="text-xs text-muted-foreground">{t("admin.coverageAreasHint")}</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {BAHRAIN_AREAS.map((a) => (
                      <label key={a} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={form.coverage_areas.includes(a)}
                          onCheckedChange={() => toggleArea(a)}
                        />
                        <span>{a}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <Label>{t("admin.agreement")}</Label>
                <Input type="file" accept="application/pdf,image/*"
                  onChange={(e) => setForm({ ...form, agreement: e.target.files?.[0] ?? null })} />
                <p className="mt-1 text-xs text-muted-foreground">{t("admin.agreementHint")}</p>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
              <Button disabled={saving} onClick={() => void addVendor()}>
                {saving ? t("common.saving") : t("common.save")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {loading && <p className="text-sm text-muted-foreground">{t("common.loading")}</p>}
      {!loading && vendors.length === 0 && (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">{t("admin.noVendors")}</CardContent></Card>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {vendors.map((v) => {
          const rate = v.custom_commission_rate ?? v.commission_rate;
          const isApproved = approved[v.id] ?? false;
          return (
            <Card key={v.id}>
              <CardHeader className="flex flex-row items-start justify-between pb-2">
                <div>
                  <CardTitle className="text-base">{v.company_name}</CardTitle>
                  <p className="text-xs text-muted-foreground capitalize">
                    {v.service_type.replace("_", " ")} · {v.full_name ?? "—"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-xs">{isApproved ? t("admin.approved") : t("admin.blocked")}</Label>
                  <Switch checked={isApproved} onCheckedChange={(c) => void toggleApproval(v.id, c)} />
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {v.invite_code && !v.profile_id && (
                  <div className="flex items-center justify-between rounded-md border border-dashed bg-muted/30 p-2">
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-3 w-3 text-primary" />
                      <span className="font-mono text-xs">{v.invite_code}</span>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2"
                      onClick={async () => {
                        await navigator.clipboard.writeText(v.invite_code ?? "");
                        toast.success(t("admin.inviteCopied"));
                      }}
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {v.profile_id && <Badge variant="secondary">{t("admin.vendorClaimed")}</Badge>}
                  {v.cr_number_v && <Badge variant="outline">CR {v.cr_number_v}</Badge>}
                  {v.merchant_id && <Badge variant="outline">MID {v.merchant_id}</Badge>}
                  {v.payout_iban && (
                    <Badge variant="secondary" className="font-mono">
                      {formatIBAN(v.payout_iban)}
                    </Badge>
                  )}
                  {!v.payout_iban && (
                    <Badge variant="destructive"><Lock className="mr-1 h-3 w-3" />{t("admin.ibanMissing")}</Badge>
                  )}
                  {v.agreement_path && (
                    <Badge variant="outline"><FileText className="mr-1 h-3 w-3" />{t("admin.agreementOn")}</Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1 text-[11px]">
                  <MapPin className="h-3 w-3 text-muted-foreground" />
                  {v.coverage_scope === "national"
                    ? <Badge variant="secondary">{t("admin.coverageNational")}</Badge>
                    : v.coverage_areas.length === 0
                      ? <span className="text-muted-foreground">—</span>
                      : v.coverage_areas.map((a) => <Badge key={a} variant="outline">{a}</Badge>)}
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <Label className="text-xs">{t("admin.commissionRate")}</Label>
                    <span className="font-mono text-sm">{rate.toFixed(2)}%</span>
                  </div>
                  <Slider
                    value={[rate]}
                    min={5}
                    max={30}
                    step={0.5}
                    onValueChange={(vals) => {
                      setVendors((arr) => arr.map((x) => x.id === v.id ? { ...x, custom_commission_rate: vals[0] } : x));
                    }}
                    onValueCommit={(vals) => void setCommission(v.id, vals[0])}
                  />
                  <p className="mt-1 text-[10px] text-muted-foreground">{t("admin.commissionHint")}</p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
