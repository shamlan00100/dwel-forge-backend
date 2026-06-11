import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatBHD } from "@/lib/currency";
import { currentQuarter } from "@/lib/finance";
import { uploadToVault, getSignedUrl } from "@/lib/storage";
import { toast } from "sonner";
import { Download, TrendingUp, TrendingDown, Vault, FileText, Pencil } from "lucide-react";

type Building = {
  id: string;
  name: string;
  reserve_fund_balance: number;
  reserve_fund_notes: string | null;
  reserve_fund_statement_path: string | null;
  reserve_fund_updated_at: string | null;
};
type Sci = { building_id: string; total_amount: number; status: string; period_start: string };
type Opex = { building_id: string; amount: number; expense_date: string };
type CapexPay = { capex_project_id: string; amount: number; paid_on: string };
type CapexProj = { id: string; building_id: string };

export function BuildingPLPanel() {
  const { t } = useTranslation();
  const q = currentQuarter();
  const qc = useQueryClient();
  const [reserveOpen, setReserveOpen] = useState(false);

  const { data: buildings = [] } = useQuery<Building[]>({
    queryKey: ["pm-buildings-finance"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("buildings")
        .select("id, name, reserve_fund_balance, reserve_fund_notes, reserve_fund_statement_path, reserve_fund_updated_at")
        .order("name");
      if (error) throw error;
      return (data ?? []).map((b) => ({ ...b, reserve_fund_balance: Number(b.reserve_fund_balance) })) as Building[];
    },
  });

  useEffect(() => {
    const ch = supabase
      .channel("pm-pl-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "buildings" }, () => {
        qc.invalidateQueries({ queryKey: ["pm-buildings-finance"] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [qc]);

  const { data: sci = [] } = useQuery<Sci[]>({
    queryKey: ["pm-pl-sci", q.start],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("service_charge_invoices")
        .select("building_id, total_amount, status, period_start")
        .eq("period_start", q.start);
      if (error) throw error;
      return (data ?? []).map((r) => ({ ...r, total_amount: Number(r.total_amount) })) as Sci[];
    },
  });

  const { data: opex = [] } = useQuery<Opex[]>({
    queryKey: ["pm-pl-opex", q.start, q.end],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("operating_expenses")
        .select("building_id, amount, expense_date")
        .gte("expense_date", q.start)
        .lte("expense_date", q.end);
      if (error) throw error;
      return (data ?? []).map((r) => ({ ...r, amount: Number(r.amount) })) as Opex[];
    },
  });

  const { data: capexProjects = [] } = useQuery<CapexProj[]>({
    queryKey: ["pm-pl-capex-projects"],
    queryFn: async () => {
      const { data, error } = await supabase.from("capex_projects").select("id, building_id");
      if (error) throw error;
      return (data ?? []) as CapexProj[];
    },
  });

  const { data: capexPayments = [] } = useQuery<CapexPay[]>({
    queryKey: ["pm-pl-capex-pay", q.start, q.end],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("capex_payments")
        .select("capex_project_id, amount, paid_on")
        .gte("paid_on", q.start)
        .lte("paid_on", q.end);
      if (error) throw error;
      return (data ?? []).map((r) => ({ ...r, amount: Number(r.amount) })) as CapexPay[];
    },
  });

  const capexProjBuildings = new Map(capexProjects.map((p) => [p.id, p.building_id]));

  const rows = buildings.map((b) => {
    const bSci = sci.filter((s) => s.building_id === b.id);
    const billed = bSci.reduce((s, r) => s + r.total_amount, 0);
    const collected = bSci.filter((r) => r.status === "paid").reduce((s, r) => s + r.total_amount, 0);
    const opexSpent = opex.filter((o) => o.building_id === b.id).reduce((s, r) => s + r.amount, 0);
    const capexSpent = capexPayments
      .filter((p) => capexProjBuildings.get(p.capex_project_id) === b.id)
      .reduce((s, r) => s + r.amount, 0);
    const net = collected - opexSpent - capexSpent;
    const collectionRate = billed > 0 ? Math.round((collected / billed) * 100) : 0;
    return { ...b, billed, collected, opexSpent, capexSpent, net, collectionRate };
  });

  const totals = rows.reduce(
    (acc, r) => {
      acc.billed += r.billed; acc.collected += r.collected;
      acc.opex += r.opexSpent; acc.capex += r.capexSpent;
      acc.reserve += r.reserve_fund_balance; acc.net += r.net;
      return acc;
    },
    { billed: 0, collected: 0, opex: 0, capex: 0, reserve: 0, net: 0 },
  );

  function exportCsv() {
    const header = ["Building", "Billed", "Collected", "Opex spent", "Capex spent", "Net", "Reserve fund", "Collection %"];
    const lines = [
      header.join(","),
      ...rows.map((r) => [
        `"${r.name}"`, r.billed.toFixed(3), r.collected.toFixed(3),
        r.opexSpent.toFixed(3), r.capexSpent.toFixed(3), r.net.toFixed(3),
        r.reserve_fund_balance.toFixed(3), r.collectionRate,
      ].join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `building-pl-${q.label.replace(" ", "-")}.csv`;
    a.click(); URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{t("finance.plPeriod", { period: q.label })}</p>
        <Button variant="outline" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
          <Download className="mr-1.5 h-4 w-4" />CSV
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <StatCard label={t("finance.totalCollected")} value={formatBHD(totals.collected)} icon={<TrendingUp className="h-4 w-4 text-primary" />} />
        <StatCard label={t("finance.opexSpent")} value={formatBHD(totals.opex)} icon={<TrendingDown className="h-4 w-4 text-destructive" />} />
        <StatCard label={t("finance.capexSpent")} value={formatBHD(totals.capex)} icon={<TrendingDown className="h-4 w-4 text-destructive" />} />
        <button type="button" onClick={() => setReserveOpen(true)} className="text-left">
          <Card className="transition hover:border-primary/40 hover:shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between pb-1.5">
              <CardTitle className="text-xs font-normal text-muted-foreground">{t("finance.reserveBalance")}</CardTitle>
              <Vault className="h-4 w-4" />
            </CardHeader>
            <CardContent>
              <p className="text-lg font-semibold">{formatBHD(totals.reserve)}</p>
              {buildings.some((b) => !b.reserve_fund_updated_at) && (
                <p className="mt-1 text-[10px] text-amber-600">{t("finance.reserveNeedsUpdate", "Upload latest bank statement")}</p>
              )}
              <p className="mt-1 flex items-center gap-1 text-[10px] text-muted-foreground"><Pencil className="h-2.5 w-2.5" />{t("finance.tapToUpdate", "Tap to update")}</p>
            </CardContent>
          </Card>
        </button>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{t("finance.perBuilding")}</CardTitle></CardHeader>
        <CardContent>
          {rows.length === 0 ? <p className="text-sm text-muted-foreground">{t("finance.noBuildings")}</p> :
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.building")}</TableHead>
                  <TableHead className="text-right">{t("finance.billed")}</TableHead>
                  <TableHead className="text-right">{t("finance.collected")}</TableHead>
                  <TableHead className="text-right">{t("finance.opexSpent")}</TableHead>
                  <TableHead className="text-right">{t("finance.capexSpent")}</TableHead>
                  <TableHead className="text-right">{t("finance.net")}</TableHead>
                  <TableHead className="text-right">{t("finance.reserveBalance")}</TableHead>
                  <TableHead className="text-right">{t("finance.collection")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="text-right">{formatBHD(r.billed)}</TableCell>
                    <TableCell className="text-right">{formatBHD(r.collected)}</TableCell>
                    <TableCell className="text-right">{formatBHD(r.opexSpent)}</TableCell>
                    <TableCell className="text-right">{formatBHD(r.capexSpent)}</TableCell>
                    <TableCell className={`text-right font-medium ${r.net < 0 ? "text-destructive" : ""}`}>{formatBHD(r.net)}</TableCell>
                    <TableCell className="text-right">{formatBHD(r.reserve_fund_balance)}</TableCell>
                    <TableCell className="text-right">{r.collectionRate}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
        </CardContent>
      </Card>

      {buildings.some((b) => b.reserve_fund_notes || b.reserve_fund_statement_path) && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">{t("finance.reserveFundNotes", "Reserve fund notes")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {buildings.filter((b) => b.reserve_fund_notes || b.reserve_fund_statement_path).map((b) => (
              <div key={b.id} className="rounded-md border p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">{b.name}</p>
                  {b.reserve_fund_statement_path && (
                    <Button size="sm" variant="ghost" onClick={async () => {
                      try { window.open(await getSignedUrl(b.reserve_fund_statement_path!, 600), "_blank"); }
                      catch (e) { toast.error(e instanceof Error ? e.message : "Cannot open"); }
                    }}><FileText className="mr-1 h-3.5 w-3.5" />{t("finance.statement", "Statement")}</Button>
                  )}
                </div>
                {b.reserve_fund_notes && <p className="mt-1 whitespace-pre-wrap text-xs text-muted-foreground">{b.reserve_fund_notes}</p>}
                {b.reserve_fund_updated_at && <p className="mt-1 text-[10px] text-muted-foreground">{t("finance.updated", "Updated")}: {new Date(b.reserve_fund_updated_at).toLocaleString()}</p>}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {reserveOpen && (
        <ReserveFundDialog
          buildings={buildings}
          onClose={() => setReserveOpen(false)}
          onSaved={() => { qc.invalidateQueries({ queryKey: ["pm-buildings-finance"] }); setReserveOpen(false); }}
        />
      )}
    </div>
  );
}

function ReserveFundDialog({ buildings, onClose, onSaved }: {
  buildings: Building[]; onClose: () => void; onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [buildingId, setBuildingId] = useState(buildings[0]?.id ?? "");
  const current = buildings.find((b) => b.id === buildingId);
  const [balance, setBalance] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (current) {
      setBalance(String(current.reserve_fund_balance ?? ""));
      setNotes(current.reserve_fund_notes ?? "");
      setFile(null);
    }
  }, [buildingId, current]);

  async function save() {
    if (!buildingId || balance === "") {
      toast.error(t("finance.missingFields"));
      return;
    }
    setSaving(true);
    try {
      let statementPath: string | null | undefined = undefined;
      if (file) statementPath = await uploadToVault("documents", file);
      const patch = {
        reserve_fund_balance: Number(balance),
        reserve_fund_notes: notes || null,
        reserve_fund_updated_at: new Date().toISOString(),
        ...(statementPath !== undefined ? { reserve_fund_statement_path: statementPath } : {}),
      };
      const { error } = await supabase.from("buildings").update(patch).eq("id", buildingId);
      if (error) throw error;
      toast.success(t("common.saved"));
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("finance.updateReserve", "Update reserve fund")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>{t("finance.building")}</Label>
            <Select value={buildingId} onValueChange={setBuildingId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("finance.closingBalance", "Closing balance from bank statement")} (BHD)</Label>
            <Input type="number" step="0.001" min="0" value={balance} onChange={(e) => setBalance(e.target.value)} />
            <p className="text-xs text-muted-foreground">{t("finance.closingBalanceHint", "Use the latest bank statement closing balance for the reserve account.")}</p>
          </div>
          <div className="space-y-1.5">
            <Label>{t("finance.bankStatement", "Bank statement (PDF / image)")}</Label>
            <Input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            {current?.reserve_fund_statement_path && !file && (
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10px] text-muted-foreground">{t("finance.statementOnFile", "A statement is on file — upload a new one to replace it.")}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-destructive hover:text-destructive"
                  disabled={saving}
                  onClick={async () => {
                    if (!current) return;
                    if (!confirm(t("finance.removeStatementConfirm", "Remove the uploaded bank statement for this building?"))) return;
                    setSaving(true);
                    try {
                      const path = current.reserve_fund_statement_path!;
                      const { error } = await supabase.from("buildings")
                        .update({ reserve_fund_statement_path: null })
                        .eq("id", current.id);
                      if (error) throw error;
                      try { await supabase.storage.from("dwel-vault").remove([path]); } catch { /* ignore storage errors */ }
                      toast.success(t("finance.statementRemoved", "Statement removed"));
                      onSaved();
                    } catch (e) {
                      toast.error(e instanceof Error ? e.message : "Failed");
                    } finally {
                      setSaving(false);
                    }
                  }}
                >
                  {t("common.remove", "Remove")}
                </Button>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>{t("finance.notes")} ({t("finance.testingFreeText", "free text — for testing/context")})</Label>
            <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Closing balance as of 31-May-2026 from NBB statement #..." />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={saving}>{t("common.cancel")}</Button>
          <Button onClick={() => void save()} disabled={saving}>{saving ? t("common.saving") : t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function StatCard({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-1.5">
        <CardTitle className="text-xs font-normal text-muted-foreground">{label}</CardTitle>
        {icon}
      </CardHeader>
      <CardContent><p className="text-lg font-semibold">{value}</p></CardContent>
    </Card>
  );
}
