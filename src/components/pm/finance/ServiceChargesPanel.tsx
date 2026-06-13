import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatBHD } from "@/lib/currency";
import { listRecentQuarters } from "@/lib/finance";
import { getSignedUrl } from "@/lib/storage";
import { toast } from "sonner";
import { Calculator, Eye, Check, X, AlertTriangle, Settings2, Receipt } from "lucide-react";

type Building = {
  id: string;
  name: string;
  service_charge_rate_per_sqm: number;
  capex_contribution_percent: number;
  billing_frequency: string;
  reserve_fund_balance: number;
};

type Invoice = {
  id: string;
  building_id: string;
  property_id: string;
  landlord_id: string | null;
  period_start: string;
  period_end: string;
  due_date: string;
  area_sqm: number;
  opex_amount: number;
  capex_amount: number;
  total_amount: number;
  status: "pending" | "submitted" | "paid" | "overdue" | "waived";
  paid_at: string | null;
  paid_via: string | null;
  receipt_path: string | null;
  billed_to: "owner" | "unassigned";
  is_opening_balance: boolean;
};

export function ServiceChargesPanel() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [buildingId, setBuildingId] = useState<string>("");
  const quarters = listRecentQuarters(6);
  const [period, setPeriod] = useState<string>(quarters[0].start);
  const [generating, setGenerating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const { data: buildings = [] } = useQuery<Building[]>({
    queryKey: ["pm-buildings-finance"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("buildings")
        .select("id, name, service_charge_rate_per_sqm, capex_contribution_percent, billing_frequency, reserve_fund_balance")
        .order("name");
      if (error) throw error;
      return (data ?? []).map((b) => {
        const row = b as typeof b & { capex_contribution_percent: number | null };
        return {
          ...b,
          service_charge_rate_per_sqm: Number(row.service_charge_rate_per_sqm),
          capex_contribution_percent: Number(row.capex_contribution_percent ?? 0),
          reserve_fund_balance: Number(row.reserve_fund_balance),
        };
      }) as Building[];
    },
  });

  const activeBuilding = buildings.find((b) => b.id === buildingId) ?? buildings[0] ?? null;
  const activeId = activeBuilding?.id ?? "";

  const { data: invoices = [], isLoading } = useQuery<Invoice[]>({
    enabled: !!activeId,
    queryKey: ["pm-sci", activeId, period],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("service_charge_invoices")
        .select("id, building_id, property_id, landlord_id, period_start, period_end, due_date, area_sqm, opex_amount, capex_amount, total_amount, status, paid_at, paid_via, receipt_path, billed_to, is_opening_balance")
        .eq("building_id", activeId)
        .eq("period_start", period)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        ...r,
        area_sqm: Number(r.area_sqm),
        opex_amount: Number(r.opex_amount),
        capex_amount: Number(r.capex_amount),
        total_amount: Number(r.total_amount),
      })) as unknown as Invoice[];
    },
  });

  useEffect(() => {
    if (!activeId) return;
    const channel = supabase
      .channel(`pm-service-charges-${activeId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "service_charge_invoices", filter: `building_id=eq.${activeId}` },
        () => {
          void qc.invalidateQueries({ queryKey: ["pm-sci"] });
          void qc.invalidateQueries({ queryKey: ["pm-buildings-finance"] });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [activeId, qc]);

  // Collection % excludes opening balances and ownerless invoices
  const totals = invoices.reduce(
    (acc, i) => {
      acc.billed += i.total_amount;
      if (i.status === "paid") acc.collected += i.total_amount;
      else acc.outstanding += i.total_amount;
      if (!i.is_opening_balance && i.billed_to === "owner") {
        acc.collectionBilled += i.total_amount;
        if (i.status === "paid") acc.collectionPaid += i.total_amount;
      }
      return acc;
    },
    { billed: 0, collected: 0, outstanding: 0, collectionBilled: 0, collectionPaid: 0 },
  );
  const collectionPct = totals.collectionBilled > 0
    ? Math.round((totals.collectionPaid / totals.collectionBilled) * 100)
    : null;

  async function generate() {
    if (!activeId) return;
    if (!activeBuilding || activeBuilding.service_charge_rate_per_sqm === 0) {
      toast.error(t("finance.setRatesFirst"));
      setSettingsOpen(true);
      return;
    }
    setGenerating(true);
    try {
      const { data, error } = await supabase.rpc("pm_generate_service_charges", {
        p_building_id: activeId,
        p_period_start: period,
      });
      if (error) throw error;
      const n = Number(data ?? 0);
      toast.success(n > 0 ? t("finance.generatedN", { n }) : t("finance.noNewInvoices"));
      await qc.invalidateQueries({ queryKey: ["pm-sci"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setGenerating(false);
    }
  }

  async function verify(inv: Invoice, approve: boolean) {
    const { error } = await supabase.rpc("pm_verify_service_charge", {
      p_invoice_id: inv.id,
      p_approve: approve,
      p_remarks: "",
    });
    if (error) return toast.error(error.message);
    toast.success(approve ? t("finance.verified") : t("finance.rejected"));
    await qc.invalidateQueries({ queryKey: ["pm-sci"] });
    await qc.invalidateQueries({ queryKey: ["pm-buildings-finance"] });
  }

  async function viewReceipt(path: string | null) {
    if (!path) return;
    if (path.startsWith("simulated/")) {
      toast.info("Simulated payment confirmation — verify funds manually before approving");
      return;
    }
    try {
      const url = await getSignedUrl(path, 600);
      window.open(url, "_blank");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Cannot open");
    }
  }

  if (buildings.length === 0) {
    return <Alert><AlertTitle>{t("finance.noBuildings")}</AlertTitle><AlertDescription>{t("finance.noBuildingsDesc")}</AlertDescription></Alert>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5 min-w-[200px]">
          <Label>{t("finance.building")}</Label>
          <Select value={activeId} onValueChange={setBuildingId}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 min-w-[160px]">
          <Label>{t("finance.period")}</Label>
          <Select value={period} onValueChange={setPeriod}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {quarters.map((q) => <SelectItem key={q.start} value={q.start}>{q.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <Button onClick={() => void generate()} disabled={generating || !activeId}>
          <Calculator className="mr-1.5 h-4 w-4" />
          {generating ? t("common.saving") : t("finance.generateInvoices")}
        </Button>
        <Button variant="outline" onClick={() => setSettingsOpen(true)} disabled={!activeBuilding}>
          <Settings2 className="mr-1.5 h-4 w-4" />
          {t("finance.editRates")}
        </Button>
      </div>

      {activeBuilding && (
        <>
          <div className="grid gap-3 md:grid-cols-4">
            <RateCard label={t("finance.rateLabel")} value={`${formatBHD(activeBuilding.service_charge_rate_per_sqm)}/m²`} />
            <RateCard label={t("finance.capexShare")} value={`${activeBuilding.capex_contribution_percent}%`} />
            <RateCard label={t("finance.billed")} value={formatBHD(totals.billed)} />
            <RateCard
              label="Collection"
              value={collectionPct !== null ? `${collectionPct}%` : "—"}
              highlight={collectionPct !== null && collectionPct < 80}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {activeBuilding.capex_contribution_percent}% of each charge is allocated to the reserve fund.
          </p>
        </>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Receipt className="h-4 w-4" />{t("finance.quarterlyInvoices")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
          ) : invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("finance.noInvoicesYet")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.unitArea")}</TableHead>
                  <TableHead className="text-right">{t("finance.opexAmount")}</TableHead>
                  <TableHead className="text-right">{t("finance.capexAmount")}</TableHead>
                  <TableHead className="text-right">{t("finance.total")}</TableHead>
                  <TableHead>{t("tenant.status")}</TableHead>
                  <TableHead>{t("finance.due")}</TableHead>
                  <TableHead className="text-right">{t("common.continue")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="text-sm">
                      {inv.area_sqm} m²
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {inv.billed_to === "unassigned" && (
                          <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400">no owner linked</Badge>
                        )}
                        {inv.is_opening_balance && (
                          <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400">Opening balance</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">{formatBHD(inv.opex_amount)}</TableCell>
                    <TableCell className="text-right">{formatBHD(inv.capex_amount)}</TableCell>
                    <TableCell className="text-right font-medium">{formatBHD(inv.total_amount)}</TableCell>
                    <TableCell><StatusBadge status={inv.status} /></TableCell>
                    <TableCell className="text-xs">{inv.due_date}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {inv.receipt_path && (
                          <Button size="icon" variant="ghost" onClick={() => void viewReceipt(inv.receipt_path)} aria-label="view"><Eye className="h-4 w-4" /></Button>
                        )}
                        {inv.status === "submitted" && (
                          <>
                            <Button size="icon" variant="ghost" onClick={() => void verify(inv, true)} aria-label="approve"><Check className="h-4 w-4 text-primary" /></Button>
                            <Button size="icon" variant="ghost" onClick={() => void verify(inv, false)} aria-label="reject"><X className="h-4 w-4 text-destructive" /></Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        <AlertTriangle className="inline h-3 w-3 mr-1" />
        {t("finance.areaRequiredHint")}
      </p>

      {activeBuilding && (
        <BuildingRatesDialog
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          building={activeBuilding}
          onSaved={() => qc.invalidateQueries({ queryKey: ["pm-buildings-finance"] })}
        />
      )}
    </div>
  );
}

function RateCard({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <Card>
      <CardHeader className="pb-1.5"><CardTitle className="text-xs font-normal text-muted-foreground">{label}</CardTitle></CardHeader>
      <CardContent><p className={`text-lg font-semibold ${highlight ? "text-destructive" : ""}`}>{value}</p></CardContent>
    </Card>
  );
}

function StatusBadge({ status }: { status: Invoice["status"] }) {
  const map: Record<Invoice["status"], "default" | "secondary" | "destructive" | "outline"> = {
    pending: "outline", submitted: "default", paid: "secondary", overdue: "destructive", waived: "outline",
  };
  return <Badge variant={map[status]}>{status}</Badge>;
}

function BuildingRatesDialog({ open, onOpenChange, building, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; building: Building; onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [rate, setRate] = useState(String(building.service_charge_rate_per_sqm));
  const [capexPct, setCapexPct] = useState(String(building.capex_contribution_percent));
  const [saving, setSaving] = useState(false);

  const rateNum = Number(rate) || 0;
  const pctNum = Math.min(100, Math.max(0, Number(capexPct) || 0));
  const capexPortion = (rateNum * pctNum) / 100;
  const opexPortion = rateNum - capexPortion;

  async function save() {
    setSaving(true);
    const { error } = await supabase
      .from("buildings")
      .update({
        service_charge_rate_per_sqm: rateNum,
        capex_contribution_percent: pctNum,
      } as never)
      .eq("id", building.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(t("common.saved"));
    onSaved();
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("finance.editRates")} — {building.name}</DialogTitle>
          <DialogDescription>{t("finance.editRatesDesc")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>{t("finance.rateLabel")} (BHD/m²/month)</Label>
            <Input type="number" step="0.001" min="0" value={rate} onChange={(e) => setRate(e.target.value)} />
            <p className="text-xs text-muted-foreground">{t("finance.rateHint")}</p>
          </div>
          <div className="space-y-1.5">
            <Label>{t("finance.capexShare")} (%)</Label>
            <Input type="number" step="0.01" min="0" max="100" value={capexPct} onChange={(e) => setCapexPct(e.target.value)} />
            <p className="text-xs text-muted-foreground">{t("finance.capexShareHint")}</p>
          </div>
          <div className="rounded-md bg-muted p-3 text-xs space-y-1">
            <div className="flex justify-between"><span className="text-muted-foreground">Opex portion</span><span>{formatBHD(opexPortion)}/m²</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Capex portion</span><span>{formatBHD(capexPortion)}/m²</span></div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>{t("common.cancel")}</Button>
          <Button onClick={() => void save()} disabled={saving}>{saving ? t("common.saving") : t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
