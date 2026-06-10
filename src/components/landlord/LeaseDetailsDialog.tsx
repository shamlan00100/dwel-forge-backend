import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Upload, FileText } from "lucide-react";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  propertyId: string;
  unitLabel: string;
};

export function LeaseDetailsDialog({ open, onOpenChange, propertyId, unitLabel }: Props) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [rent, setRent] = useState("");
  const [mojRef, setMojRef] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [existingDoc, setExistingDoc] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !propertyId) return;
    void (async () => {
      const { data } = await supabase
        .from("leases")
        .select("start_date, end_date, monthly_rent, moj_registration_ref, document_path")
        .eq("property_id", propertyId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data) {
        setStartDate(data.start_date ?? "");
        setEndDate(data.end_date ?? "");
        setRent(data.monthly_rent != null ? String(data.monthly_rent) : "");
        setMojRef(data.moj_registration_ref ?? "");
        setExistingDoc(data.document_path ?? null);
      } else {
        const today = new Date().toISOString().slice(0, 10);
        const inYear = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
        setStartDate(today);
        setEndDate(inYear);
        setRent("");
        setMojRef("");
        setExistingDoc(null);
      }
      setFile(null);
    })();
  }, [open, propertyId]);

  const save = async () => {
    if (!user) return;
    if (!startDate || !endDate || !rent) {
      toast.error(t("landlord.leaseMissingFields"));
      return;
    }
    setSaving(true);
    try {
      let docPath: string | null = null;
      if (file) {
        const ext = file.name.split(".").pop() ?? "pdf";
        const path = `documents/${user.id}/leases/${propertyId}-${Date.now()}.${ext}`;
        const { error: upErr } = await supabase.storage.from("dwel-vault").upload(path, file, {
          contentType: file.type || "application/octet-stream",
        });
        if (upErr) throw upErr;
        docPath = path;
      }
      const { error } = await supabase.rpc("landlord_upsert_lease", {
        p_property_id: propertyId,
        p_start_date: startDate,
        p_end_date: endDate,
        p_monthly_rent: Number(rent),
        p_moj_ref: mojRef || "",
        p_document_path: docPath ?? "",
      });
      if (error) throw error;
      toast.success(t("landlord.leaseSaved"));
      await qc.invalidateQueries({ queryKey: ["landlord-properties"] });
      await qc.invalidateQueries({ queryKey: ["landlord-leases"] });
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("landlord.leaseDetailsTitle")}</DialogTitle>
          <DialogDescription>{unitLabel}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="lease-start">{t("landlord.leaseStart")}</Label>
              <Input id="lease-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="lease-end">{t("landlord.leaseEnd")}</Label>
              <Input id="lease-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lease-rent">{t("landlord.leaseRent")}</Label>
            <Input
              id="lease-rent"
              type="number"
              inputMode="decimal"
              step="0.001"
              min="0"
              placeholder="450.000"
              value={rent}
              onChange={(e) => setRent(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lease-moj">{t("landlord.leaseMojRef")}</Label>
            <Input
              id="lease-moj"
              placeholder={t("landlord.leaseMojPlaceholder")}
              value={mojRef}
              onChange={(e) => setMojRef(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lease-doc">{t("landlord.leaseDocument")}</Label>
            <Input
              id="lease-doc"
              type="file"
              accept="application/pdf,image/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {existingDoc && !file && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <FileText className="h-3.5 w-3.5" />
                {t("landlord.leaseDocumentExisting")}
              </p>
            )}
            <p className="text-xs text-muted-foreground">{t("landlord.leaseDocumentHint")}</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            <Upload className="mr-1.5 h-4 w-4" />
            {saving ? t("common.saving") : t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
