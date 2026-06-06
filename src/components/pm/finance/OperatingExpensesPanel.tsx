import { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatBHD } from "@/lib/currency";
import { EXPENSE_CATEGORIES } from "@/lib/finance";
import { uploadToVault, getSignedUrl } from "@/lib/storage";
import { toast } from "sonner";
import { Plus, FileText, Wallet } from "lucide-react";

type Building = { id: string; name: string };
type Expense = {
  id: string;
  building_id: string;
  category: string;
  vendor_name: string;
  description: string | null;
  amount: number;
  expense_date: string;
  invoice_no: string | null;
  invoice_path: string | null;
  is_recurring: boolean;
  recurrence_months: number | null;
  funded_from: string;
};

export function OperatingExpensesPanel() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [buildingId, setBuildingId] = useState<string>("all");
  const [category, setCategory] = useState<string>("all");
  const [open, setOpen] = useState(false);

  const { data: buildings = [] } = useQuery<Building[]>({
    queryKey: ["pm-buildings-list"],
    queryFn: async () => {
      const { data, error } = await supabase.from("buildings").select("id, name").order("name");
      if (error) throw error;
      return (data ?? []) as Building[];
    },
  });

  const { data: expenses = [], isLoading } = useQuery<Expense[]>({
    queryKey: ["pm-opex", buildingId, category],
    queryFn: async () => {
      let q = supabase.from("operating_expenses")
        .select("id, building_id, category, vendor_name, description, amount, expense_date, invoice_no, invoice_path, is_recurring, recurrence_months, funded_from")
        .order("expense_date", { ascending: false });
      if (buildingId !== "all") q = q.eq("building_id", buildingId);
      if (category !== "all") q = q.eq("category", category);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []).map((r) => ({ ...r, amount: Number(r.amount) })) as Expense[];
    },
  });

  useEffect(() => {
    const ch = supabase
      .channel("pm-opex-rt")
      .on("postgres_changes", { event: "*", schema: "public", table: "operating_expenses" }, () => {
        qc.invalidateQueries({ queryKey: ["pm-opex"] });
        qc.invalidateQueries({ queryKey: ["pm-pl-opex"] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [qc]);

  const total = expenses.reduce((s, e) => s + e.amount, 0);

  async function viewInvoice(path: string | null) {
    if (!path) return;
    try {
      const url = await getSignedUrl(path, 600);
      window.open(url, "_blank");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Cannot open");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <div className="space-y-1.5 min-w-[180px]">
            <Label>{t("finance.building")}</Label>
            <Select value={buildingId} onValueChange={setBuildingId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("finance.allBuildings")}</SelectItem>
                {buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 min-w-[180px]">
            <Label>{t("finance.category")}</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("finance.allCategories")}</SelectItem>
                {EXPENSE_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{t(`finance.cat.${c}`, c)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="mr-1.5 h-4 w-4" />{t("finance.logExpense")}</Button>
          </DialogTrigger>
          <LogExpenseDialog buildings={buildings} onClose={() => setOpen(false)} onSaved={() => { qc.invalidateQueries({ queryKey: ["pm-opex"] }); setOpen(false); }} userId={user?.id ?? ""} />
        </Dialog>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-base"><Wallet className="h-4 w-4" />{t("finance.opexLedger")}</CardTitle>
          <p className="text-sm">{t("finance.total")}: <strong>{formatBHD(total)}</strong></p>
        </CardHeader>
        <CardContent>
          {isLoading ? <p className="text-sm text-muted-foreground">{t("common.loading")}</p> :
           expenses.length === 0 ? <p className="text-sm text-muted-foreground">{t("finance.noExpenses")}</p> :
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.date")}</TableHead>
                  <TableHead>{t("finance.category")}</TableHead>
                  <TableHead>{t("finance.vendor")}</TableHead>
                  <TableHead>{t("finance.invoiceNo")}</TableHead>
                  <TableHead>{t("finance.fundedFrom")}</TableHead>
                  <TableHead className="text-right">{t("finance.amount")}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenses.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="text-xs">{e.expense_date}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{t(`finance.cat.${e.category}`, e.category)}</Badge>
                      {e.is_recurring && <Badge variant="outline" className="ml-1 text-[10px]">↻ {e.recurrence_months}m</Badge>}
                    </TableCell>
                    <TableCell>{e.vendor_name}</TableCell>
                    <TableCell className="font-mono text-xs">{e.invoice_no ?? "—"}</TableCell>
                    <TableCell className="text-xs capitalize">{e.funded_from}</TableCell>
                    <TableCell className="text-right font-medium">{formatBHD(e.amount)}</TableCell>
                    <TableCell>
                      {e.invoice_path && (
                        <Button size="icon" variant="ghost" onClick={() => void viewInvoice(e.invoice_path)} aria-label="invoice"><FileText className="h-4 w-4" /></Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          }
        </CardContent>
      </Card>
    </div>
  );
}

function LogExpenseDialog({ buildings, onClose, onSaved, userId }: {
  buildings: Building[]; onClose: () => void; onSaved: () => void; userId: string;
}) {
  const { t } = useTranslation();
  const [buildingId, setBuildingId] = useState(buildings[0]?.id ?? "");
  const [category, setCategory] = useState<string>("security");
  const [vendorName, setVendorName] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [invoiceNo, setInvoiceNo] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [recurring, setRecurring] = useState(false);
  const [months, setMonths] = useState("1");
  const [fundedFrom, setFundedFrom] = useState<"operating" | "reserve">("operating");
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!buildingId || !vendorName || !amount) {
      toast.error(t("finance.missingFields"));
      return;
    }
    setSaving(true);
    try {
      let invoicePath: string | null = null;
      if (file) {
        invoicePath = await uploadToVault("documents", file);
      }
      const { error } = await supabase.from("operating_expenses").insert({
        building_id: buildingId,
        category,
        vendor_name: vendorName,
        description: description || null,
        amount: Number(amount),
        expense_date: date,
        invoice_no: invoiceNo || null,
        invoice_path: invoicePath,
        is_recurring: recurring,
        recurrence_months: recurring ? Number(months) : null,
        funded_from: fundedFrom,
        created_by: userId,
      });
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
    <DialogContent className="max-w-lg">
      <DialogHeader><DialogTitle>{t("finance.logExpense")}</DialogTitle></DialogHeader>
      <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>{t("finance.building")}</Label>
            <Select value={buildingId} onValueChange={setBuildingId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("finance.category")}</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{EXPENSE_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{t(`finance.cat.${c}`, c)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>{t("finance.vendor")}</Label>
          <Input value={vendorName} onChange={(e) => setVendorName(e.target.value)} placeholder="e.g. Bahrain Security Co." />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>{t("finance.amount")} (BHD)</Label>
            <Input type="number" step="0.001" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{t("finance.date")}</Label>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>{t("finance.invoiceNo")}</Label>
            <Input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{t("finance.fundedFrom")}</Label>
            <Select value={fundedFrom} onValueChange={(v) => setFundedFrom(v as "operating" | "reserve")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="operating">{t("finance.operating")}</SelectItem>
                <SelectItem value="reserve">{t("finance.reserveFund")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>{t("finance.description")}</Label>
          <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>{t("finance.invoiceFile")}</Label>
          <Input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
        <div className="flex items-center justify-between rounded-md border p-3">
          <div>
            <Label className="cursor-pointer" htmlFor="recurring">{t("finance.recurring")}</Label>
            <p className="text-xs text-muted-foreground">{t("finance.recurringHint")}</p>
          </div>
          <Switch id="recurring" checked={recurring} onCheckedChange={setRecurring} />
        </div>
        {recurring && (
          <div className="space-y-1.5">
            <Label>{t("finance.everyMonths")}</Label>
            <Input type="number" min="1" max="24" value={months} onChange={(e) => setMonths(e.target.value)} />
          </div>
        )}
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={saving}>{t("common.cancel")}</Button>
        <Button onClick={() => void save()} disabled={saving}>{saving ? t("common.saving") : t("common.save")}</Button>
      </DialogFooter>
    </DialogContent>
  );
}
