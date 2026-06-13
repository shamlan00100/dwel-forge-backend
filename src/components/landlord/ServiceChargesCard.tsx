import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatBHD, bhd } from "@/lib/currency";
import { uploadToVault, getSignedUrl } from "@/lib/storage";
import { toast } from "sonner";
import { Building2, Upload, Eye, AlertCircle, FileText, History } from "lucide-react";
import { openInvoicePdf } from "@/lib/invoice-pdf";

type Backlog = {
  id: string; building_id: string; total_backlog_amount: number;
  suggested_monthly_add_on: number; plan_duration_months: number; is_active: boolean;
  direct_debit_status: string;
};

type Invoice = {
  id: string;
  building_id: string;
  property_id: string;
  period_start: string;
  period_end: string;
  due_date: string;
  area_sqm: number;
  opex_amount: number;
  capex_amount: number;
  total_amount: number;
  status: "pending" | "submitted" | "paid" | "overdue" | "waived";
  paid_at: string | null;
  receipt_path: string | null;
  is_opening_balance: boolean;
  note: string | null;
  properties: { unit_number: string; buildings: { name: string } | null } | null;
};

export function ServiceChargesCard() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [payFor, setPayFor] = useState<Invoice | null>(null);

  const { data: backlogs = [] } = useQuery<Backlog[]>({
    enabled: !!user,
    queryKey: ["sc-backlog", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("hoa_backlog_plans").select("*").eq("is_active", true);
      if (error) throw error;
      return (data ?? []) as Backlog[];
    },
  });

  const { data: invoices = [], isLoading } = useQuery<Invoice[]>({
    enabled: !!user,
    queryKey: ["landlord-sci", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("service_charge_invoices")
        .select(
          "id, building_id, property_id, period_start, period_end, due_date, area_sqm, opex_amount, capex_amount, total_amount, status, paid_at, receipt_path, is_opening_balance, note, properties:property_id ( unit_number, buildings:building_id ( name ) )",
        )
        .order("due_date", { ascending: false });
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
    if (!user) return;
    const channel = supabase
      .channel(`landlord-service-charges-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "service_charge_invoices",
          filter: `landlord_id=eq.${user.id}`,
        },
        () => void qc.invalidateQueries({ queryKey: ["landlord-sci"] }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc, user]);

  const outstanding = invoices.filter((i) => i.status === "pending" || i.status === "overdue");
  const totalDue = outstanding.reduce((s, i) => s + i.total_amount, 0);

  async function viewReceipt(path: string | null) {
    if (!path) return;
    if (path.startsWith("simulated/")) {
      toast.info("Simulated payment confirmation — awaiting PM verification");
      return;
    }
    try {
      const url = await getSignedUrl(path, 600);
      window.open(url, "_blank");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Cannot open");
    }
  }

  function renderBacklog() {
    if (backlogs.length === 0) return null;
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4" />Service charge backlog
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3">
            {backlogs.map((b) => (
              <li key={b.id} className="rounded-md border p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-medium">{formatBHD(Number(b.total_backlog_amount))} outstanding</p>
                    <p className="text-xs text-muted-foreground">
                      Add {bhd(Number(b.suggested_monthly_add_on)).toFixed(3)} BHD per month for {b.plan_duration_months} months to clear it.
                    </p>
                  </div>
                  <Badge variant="outline">{b.direct_debit_status}</Badge>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    );
  }

  if (isLoading) return <p className="text-sm text-muted-foreground">{t("common.loading")}</p>;
  if (invoices.length === 0) {
    return (
      <div className="space-y-4">
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {t("finance.noServiceCharges")}
          </CardContent>
        </Card>
        {renderBacklog()}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {totalDue > 0 && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{t("finance.serviceChargesDue")}</AlertTitle>
          <AlertDescription>{t("finance.serviceChargesDueDesc", { amount: formatBHD(totalDue) })}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="h-4 w-4" />{t("finance.myServiceCharges")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("finance.unit")}</TableHead>
                <TableHead>{t("finance.period")}</TableHead>
                <TableHead className="text-right">{t("finance.total")}</TableHead>
                <TableHead>{t("tenant.status")}</TableHead>
                <TableHead>{t("finance.due")}</TableHead>
                <TableHead className="text-right">{t("common.continue")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invoices.map((inv) => (
                <TableRow key={inv.id}>
                  <TableCell className="text-sm">{inv.properties?.buildings?.name} · {inv.properties?.unit_number}</TableCell>
                  <TableCell className="text-xs">
                    {inv.is_opening_balance ? (
                      <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400">Opening balance</Badge>
                    ) : (
                      <span>{inv.period_start} → {inv.period_end}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="font-medium">{formatBHD(inv.total_amount)}</div>
                    {!inv.is_opening_balance && inv.capex_amount > 0 && (
                      <div className="text-[10px] text-muted-foreground">
                        includes {formatBHD(inv.capex_amount)} reserve contribution
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={inv.status === "paid" ? "secondary" : inv.status === "submitted" ? "default" : inv.status === "overdue" ? "destructive" : "outline"}>
                      {inv.status === "submitted" ? "Awaiting approval" : inv.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">{inv.due_date}</TableCell>
                  <TableCell className="text-right space-x-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label="invoice"
                      onClick={() =>
                        openInvoicePdf({
                          invoiceRef: `SC-${inv.id.slice(0, 8).toUpperCase()}`,
                          issuedOn: inv.period_start,
                          dueDate: inv.due_date,
                          type: inv.is_opening_balance ? "Opening balance" : `Service charge ${inv.period_start} → ${inv.period_end}`,
                          amount: inv.opex_amount + inv.capex_amount,
                          vatAmount: 0,
                          landlordName: "Building Manager",
                          tenantName: "Unit owner",
                          propertyLabel: `${inv.properties?.buildings?.name ?? ""} · ${inv.properties?.unit_number ?? ""} (${inv.area_sqm} m²)`,
                          paidOn: inv.paid_at ? new Date(inv.paid_at).toISOString().slice(0, 10) : null,
                        })
                      }
                    >
                      <FileText className="h-4 w-4" />
                    </Button>
                    {inv.receipt_path && (
                      <Button size="icon" variant="ghost" onClick={() => void viewReceipt(inv.receipt_path)} aria-label="receipt"><Eye className="h-4 w-4" /></Button>
                    )}
                    {(inv.status === "pending" || inv.status === "overdue") && (
                      <Button size="sm" onClick={() => setPayFor(inv)}>
                        <Upload className="mr-1 h-3 w-3" />{t("finance.pay")}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          </div>
        </CardContent>
      </Card>

      {renderBacklog()}


      {payFor && (
        <PayDialog
          invoice={payFor}
          onClose={() => setPayFor(null)}
          onPaid={() => { void qc.invalidateQueries({ queryKey: ["landlord-sci"] }); setPayFor(null); }}
        />
      )}
    </div>
  );
}

function PayDialog({ invoice, onClose, onPaid }: { invoice: Invoice; onClose: () => void; onPaid: () => void }) {
  const { t } = useTranslation();
  const [method, setMethod] = useState("fawri");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(opts: { simulated: boolean }) {
    if (!opts.simulated && !file) { toast.error(t("finance.receiptRequired")); return; }
    setSaving(true);
    try {
      const path = opts.simulated ? `simulated/service-charge-${invoice.id}-${Date.now()}.txt` : await uploadToVault("receipts", file!);
      const { error } = await supabase.rpc("landlord_pay_service_charge", {
        p_invoice_id: invoice.id,
        p_paid_via: method,
        p_receipt_path: path,
      });
      if (error) throw error;
      toast.success(opts.simulated ? "Payment confirmation sent — awaiting PM verification" : t("finance.paymentSubmitted"));
      onPaid();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally { setSaving(false); }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{t("finance.payServiceCharge")}</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="rounded-md border bg-muted/40 p-3 text-sm space-y-1">
            <p><strong>{t("finance.unit")}:</strong> {invoice.properties?.buildings?.name} · {invoice.properties?.unit_number}</p>
            <p><strong>{t("finance.period")}:</strong> {invoice.period_start} → {invoice.period_end}</p>
            <p><strong>{t("finance.opex")}:</strong> {formatBHD(invoice.opex_amount)}</p>
            <p><strong>{t("finance.capex")}:</strong> {formatBHD(invoice.capex_amount)}</p>
            <p className="text-base"><strong>{t("finance.total")}:</strong> {formatBHD(invoice.total_amount)}</p>
          </div>
          <div className="space-y-1.5">
            <Label>{t("finance.paymentMethod")}</Label>
            <Input value={method} onChange={(e) => setMethod(e.target.value)} placeholder="Fawri+, BenefitPay, bank transfer…" />
          </div>
          <div className="space-y-1.5">
            <Label>{t("finance.uploadReceipt")}</Label>
            <Input type="file" accept="application/pdf,image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <p className="text-xs text-muted-foreground">{t("finance.uploadReceiptHint")}</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={saving}>{t("common.cancel")}</Button>
          <Button variant="secondary" onClick={() => void save({ simulated: true })} disabled={saving}>Confirm payment (simulated)</Button>
          <Button onClick={() => void save({ simulated: false })} disabled={saving || !file}>{saving ? t("common.saving") : t("finance.submitPayment")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
