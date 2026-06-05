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
import { BellOff, Check, X, Eye } from "lucide-react";
import { getSignedUrl } from "@/lib/storage";
import { formatBHD } from "@/lib/currency";
import { MuteRemindersModal } from "./MuteRemindersModal";
import { toast } from "sonner";

type Receipt = {
  id: string;
  invoice_id: string;
  screenshot_url: string;
  reference_number: string | null;
  verified_status: "pending" | "approved" | "rejected";
  created_at: string;
  invoices: { amount: number; vat_amount: number; reference_code: string; status: string } | null;
};

export function ReceiptApprovalTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [preview, setPreview] = useState<string | null>(null);
  const [muteOpen, setMuteOpen] = useState(false);
  const [muteInvoice, setMuteInvoice] = useState<string | null>(null);

  const { data: receipts = [], isLoading } = useQuery<Receipt[]>({
    enabled: !!user,
    queryKey: ["landlord-receipts", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("receipt_uploads")
        .select("id, invoice_id, screenshot_url, reference_number, verified_status, created_at, invoices:invoice_id ( amount, vat_amount, reference_code, status )")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Receipt[];
    },
  });

  async function viewScreenshot(path: string) {
    try {
      const url = await getSignedUrl(path, 600);
      setPreview(url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Cannot open file");
    }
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
    const { error } = await supabase
      .from("receipt_uploads")
      .update({
        verified_status: approve ? "approved" : "rejected",
        verified_at: new Date().toISOString(),
        verified_by: user.id,
        ...(remarks ? { landlord_remarks: remarks } : {}),
      })
      .eq("id", r.id);
    if (error) return toast.error(error.message);
    if (approve) {
      const { error: invErr } = await supabase.from("invoices").update({ status: "paid" }).eq("id", r.invoice_id);
      if (invErr) toast.error(invErr.message);
    }
    toast.success(approve ? t("landlord.approved") : t("landlord.rejected"));
    qc.invalidateQueries({ queryKey: ["landlord-receipts"] });
  }

  return (
    <div className="space-y-4">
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
                        <Button size="icon" variant="ghost" onClick={() => viewScreenshot(r.screenshot_url)} aria-label="view"><Eye className="h-4 w-4" /></Button>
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
          )}
        </CardContent>
      </Card>

      <Dialog open={!!preview} onOpenChange={(v) => !v && setPreview(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader><DialogTitle>{t("landlord.receiptPreview")}</DialogTitle></DialogHeader>
          {preview && (
            preview.toLowerCase().includes(".pdf") ? (
              <iframe src={preview} className="h-[70vh] w-full rounded-md border" title="receipt" />
            ) : (
              <img src={preview} alt="receipt" className="max-h-[70vh] w-full rounded-md border object-contain" />
            )
          )}
        </DialogContent>
      </Dialog>

      <MuteRemindersModal open={muteOpen} onOpenChange={setMuteOpen} invoiceId={muteInvoice} />
    </div>
  );
}
