import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BellOff, Check, X, Eye, FileText } from "lucide-react";
import { getSignedUrl } from "@/lib/storage";
import { formatBHD } from "@/lib/currency";
import { openInvoicePdf } from "@/lib/invoice-pdf";
import { MuteRemindersModal } from "./MuteRemindersModal";
import { RentInvoicesPanel } from "./RentInvoicesPanel";
import { toast } from "sonner";

type Receipt = {
  id: string;
  invoice_id: string;
  screenshot_url: string;
  reference_number: string | null;
  verified_status: "pending" | "approved" | "rejected";
  created_at: string;
  invoices: {
    amount: number;
    vat_amount: number;
    reference_code: string;
    status: string;
    type: string;
    due_date: string;
    leases: {
      tenant_id: string;
      property_id: string;
      properties: { unit_number: string; building_id: string; landlord_id: string } | null;
    } | null;
  } | null;
};

function errMsg(e: unknown): string {
  if (!e) return "Unknown error";
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  if (typeof e === "object" && e !== null) {
    const o = e as { message?: string; error?: string; error_description?: string };
    return o.message ?? o.error_description ?? o.error ?? JSON.stringify(e);
  }
  return String(e);
}

export function ReceiptApprovalTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [preview, setPreview] = useState<{ url: string | null; simulated: boolean } | null>(null);
  const [muteOpen, setMuteOpen] = useState(false);
  const [muteInvoice, setMuteInvoice] = useState<string | null>(null);

  const { data: receipts = [], isLoading } = useQuery<Receipt[]>({
    enabled: !!user,
    queryKey: ["landlord-receipts", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("receipt_uploads")
        .select(`
          id, invoice_id, screenshot_url, reference_number, verified_status, created_at,
          invoices:invoice_id (
            amount, vat_amount, reference_code, status, type, due_date,
            leases:lease_id ( tenant_id, property_id, properties:property_id ( unit_number, building_id, landlord_id ) )
          )
        `)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Receipt[];
    },
  });

  async function viewScreenshot(path: string) {
    if (!path || path.startsWith("simulated/")) {
      setPreview({ url: null, simulated: true });
      return;
    }
    try {
      const url = await getSignedUrl(path, 600);
      setPreview({ url, simulated: false });
    } catch (e) {
      toast.error(errMsg(e));
    }
  }

  async function openInvoice(r: Receipt) {
    if (!r.invoices) return;
    let landlordName: string | null = null;
    let landlordIban: string | null = null;
    let tenantName: string | null = null;
    try {
      const lid = r.invoices.leases?.properties?.landlord_id;
      const tid = r.invoices.leases?.tenant_id;
      if (lid) {
        const [{ data: ll }, { data: lp }] = await Promise.all([
          supabase.from("landlords").select("iban").eq("id", lid).maybeSingle(),
          supabase.from("profiles").select("full_name").eq("id", lid).maybeSingle(),
        ]);
        landlordIban = ll?.iban ?? null;
        landlordName = lp?.full_name ?? null;
      }
      if (tid) {
        const { data: tp } = await supabase.from("profiles").select("full_name").eq("id", tid).maybeSingle();
        tenantName = tp?.full_name ?? null;
      }
    } catch {
      // best-effort enrichment
    }
    openInvoicePdf({
      invoiceRef: r.invoices.reference_code,
      issuedOn: new Date(r.created_at).toISOString().slice(0, 10),
      dueDate: r.invoices.due_date,
      type: r.invoices.type.replace(/_/g, " "),
      amount: Number(r.invoices.amount),
      vatAmount: Number(r.invoices.vat_amount),
      landlordName,
      landlordIban,
      tenantName,
      propertyLabel: r.invoices.leases?.properties ? `Unit ${r.invoices.leases.properties.unit_number}` : null,
      paidOn: r.verified_status === "approved" ? new Date().toISOString().slice(0, 10) : null,
      paymentRef: r.reference_number,
    });
  }

  async function decide(r: Receipt, approve: boolean) {
    if (!user) return;
    let remarks: string | null = null;
    if (!approve) {
      const reason = typeof window !== "undefined" ? window.prompt(t("landlord_extra.rejectionReasonPrompt") ?? "Reason for rejection (shown to tenant):") : null;
      if (!reason || !reason.trim()) {
        toast.error(t("landlord_extra.rejectionReasonRequired"));
        return;
      }
      remarks = reason.trim();
    }
    const { data: updated, error } = await supabase
      .from("receipt_uploads")
      .update({
        verified_status: approve ? "approved" : "rejected",
        verified_at: new Date().toISOString(),
        verified_by: user.id,
        ...(remarks ? { landlord_remarks: remarks } : {}),
      })
      .eq("id", r.id)
      .select("id");
    if (error) return toast.error(errMsg(error));
    if (!updated || updated.length === 0) {
      return toast.error("Permission denied — could not update receipt");
    }
    if (approve) {
      const { data: invUpdated, error: invErr } = await supabase
        .from("invoices")
        .update({ status: "paid" })
        .eq("id", r.invoice_id)
        .select("id");
      if (invErr) toast.error(errMsg(invErr));
      else if (!invUpdated || invUpdated.length === 0) toast.error("Invoice could not be marked as paid");
    }
    toast.success(approve ? t("landlord.approved") : t("landlord.rejected"));
    qc.invalidateQueries({ queryKey: ["landlord-receipts"] });
    qc.invalidateQueries({ queryKey: ["tenant-invoices"] });
  }

  return (
    <div className="space-y-4">
      <RentInvoicesPanel />
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{t("landlord.verificationQueue")}</CardTitle>
          <Button variant="outline" size="sm" onClick={() => { setMuteInvoice(null); setMuteOpen(true); }}>
            <BellOff className="mr-2 h-4 w-4" /> {t("tenant.muteReminders")}
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
          ) : receipts.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("landlord.noReceipts")}</p>
          ) : (
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("landlord.uploaded")}</TableHead>
                  <TableHead>{t("tenant.reference")}</TableHead>
                  <TableHead>{t("landlord.tenantRef")}</TableHead>
                  <TableHead className="text-right">{t("tenant.amount")}</TableHead>
                  <TableHead>{t("tenant.status")}</TableHead>
                  <TableHead className="text-right">{t("common.continue")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipts.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-xs">{new Date(r.created_at).toLocaleString()}</TableCell>
                    <TableCell className="font-mono text-xs">{r.invoices?.reference_code ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{r.reference_number ?? "—"}</TableCell>
                    <TableCell className="text-right">{r.invoices ? formatBHD(Number(r.invoices.amount) + Number(r.invoices.vat_amount)) : "—"}</TableCell>
                    <TableCell><Badge variant={r.verified_status === "approved" ? "secondary" : r.verified_status === "rejected" ? "destructive" : "outline"}>{r.verified_status}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" onClick={() => viewScreenshot(r.screenshot_url)} aria-label="view receipt"><Eye className="h-4 w-4" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => openInvoice(r)} aria-label="view invoice"><FileText className="h-4 w-4" /></Button>
                        {r.verified_status === "pending" && (
                          <>
                            <Button size="icon" variant="ghost" onClick={() => decide(r, true)} aria-label="approve"><Check className="h-4 w-4 text-primary" /></Button>
                            <Button size="icon" variant="ghost" onClick={() => decide(r, false)} aria-label="reject"><X className="h-4 w-4 text-destructive" /></Button>
                          </>
                        )}
                        <Button size="icon" variant="ghost" onClick={() => { setMuteInvoice(r.invoice_id); setMuteOpen(true); }} aria-label="mute"><BellOff className="h-4 w-4" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!preview} onOpenChange={(v) => !v && setPreview(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>{t("landlord.receiptPreview")}</DialogTitle></DialogHeader>
          {preview?.simulated ? (
            <div className="rounded-md border bg-muted/40 p-8 text-center">
              <p className="text-sm font-medium">Simulated payment confirmation</p>
              <p className="mt-2 text-xs text-muted-foreground">
                No receipt was uploaded — the tenant confirmed the payment manually because no payment gateway is connected yet.
                Verify the funds in your bank statement before approving.
              </p>
            </div>
          ) : preview?.url ? (
            preview.url.toLowerCase().includes(".pdf") ? (
              <iframe src={preview.url} className="h-[70vh] w-full rounded-md border" title="receipt" />
            ) : (
              <img src={preview.url} alt="receipt" className="max-h-[70vh] w-full rounded-md border object-contain" />
            )
          ) : null}
        </DialogContent>
      </Dialog>

      <MuteRemindersModal open={muteOpen} onOpenChange={setMuteOpen} invoiceId={muteInvoice} />
    </div>
  );
}
