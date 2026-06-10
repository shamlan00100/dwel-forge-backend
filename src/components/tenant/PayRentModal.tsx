import { useState } from "react";
import { useTranslation } from "react-i18next";
import { QRCodeSVG } from "qrcode.react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Copy, Upload } from "lucide-react";
import { formatIBAN, buildFawriQrPayload } from "@/lib/iban";
import { formatBHD } from "@/lib/currency";
import { uploadToVault } from "@/lib/storage";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  invoice: {
    id: string;
    amount: number;
    reference_code: string;
    landlord_iban: string;
    landlord_name?: string | null;
  } | null;
  onUploaded?: () => void;
}

export function PayRentModal({ open, onOpenChange, invoice, onUploaded }: Props) {
  const { t } = useTranslation();
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  if (!invoice) return null;
  const iban = invoice.landlord_iban;
  const hasIban = !!iban;
  const payload = hasIban
    ? buildFawriQrPayload({
        iban,
        amountBHD: Number(invoice.amount),
        ref: invoice.reference_code,
        payeeName: invoice.landlord_name ?? undefined,
      })
    : "";

  async function submitReceipt(opts: { simulated: boolean }) {
    if (!invoice) return;
    if (!opts.simulated && !file) {
      toast.error(t("tenant.uploadReceipt"));
      return;
    }
    setBusy(true);
    try {
      const path = opts.simulated
        ? `simulated/${invoice.id}-${Date.now()}.txt`
        : await uploadToVault("receipts", file!);
      const { error } = await supabase.from("receipt_uploads").insert({
        invoice_id: invoice.id,
        screenshot_url: path,
        reference_number: reference || invoice.reference_code,
        uploaded_by: (await supabase.auth.getUser()).data.user!.id,
      });
      if (error) throw error;
      toast.success(opts.simulated ? "Payment confirmation sent — awaiting landlord review" : "Receipt submitted for verification");
      onOpenChange(false);
      setFile(null);
      setReference("");
      onUploaded?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  const copy = (txt: string) => {
    void navigator.clipboard.writeText(txt);
    toast.success("Copied");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("tenant.payRent")}</DialogTitle>
          <DialogDescription>{t("tenant.scanQR")}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          {hasIban ? (
            <div className="flex justify-center rounded-lg border bg-white p-4">
              <QRCodeSVG value={payload} size={180} includeMargin />
            </div>
          ) : (
            <Alert>
              <AlertTitle>Payment gateway not connected</AlertTitle>
              <AlertDescription>
                Your landlord hasn't added an IBAN yet. You can still confirm payment below — the landlord will be notified to review and approve it.
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-2 text-sm">
            {hasIban && (
              <div className="flex items-center justify-between gap-2">
                <Label className="text-muted-foreground">{t("tenant.iban")}</Label>
                <div className="flex items-center gap-1 font-mono text-xs">
                  <span>{formatIBAN(iban)}</span>
                  <Button size="icon" variant="ghost" onClick={() => copy(iban)} aria-label="copy iban">
                    <Copy className="h-3 w-3" />
                  </Button>
                </div>
              </div>
            )}
            <div className="flex items-center justify-between">
              <Label className="text-muted-foreground">{t("tenant.amount")}</Label>
              <span className="font-semibold">{formatBHD(invoice.amount)}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Label className="text-muted-foreground">{t("tenant.reference")}</Label>
              <div className="flex items-center gap-1 font-mono text-xs">
                <span>{invoice.reference_code}</span>
                <Button size="icon" variant="ghost" onClick={() => copy(invoice.reference_code)} aria-label="copy ref">
                  <Copy className="h-3 w-3" />
                </Button>
              </div>
            </div>
          </div>

          {hasIban && (
            <Alert>
              <AlertTitle>{t("tenant.zeroFee")}</AlertTitle>
              <AlertDescription>{t("tenant.zeroFeeBody")}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="ref">{t("tenant.bankRef")}</Label>
            <Input id="ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder={invoice.reference_code} maxLength={64} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="file">{t("tenant.uploadReceipt")} <span className="text-muted-foreground">(optional)</span></Label>
            <Input id="file" type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button variant="secondary" onClick={() => void submitReceipt({ simulated: true })} disabled={busy}>
            Confirm payment (simulated)
          </Button>
          <Button onClick={() => void submitReceipt({ simulated: false })} disabled={busy || !file}>
            <Upload className="mr-2 h-4 w-4" />
            {busy ? t("common.loading") : t("tenant.submitReceipt")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
