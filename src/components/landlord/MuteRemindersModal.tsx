import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { uploadToVault } from "@/lib/storage";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  invoiceId?: string | null;
}

export function MuteRemindersModal({ open, onOpenChange, invoiceId }: Props) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [comment, setComment] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!user) return;
    if (!comment && !file) {
      toast.error(t("landlord.muteNeedAudit"));
      return;
    }
    setBusy(true);
    try {
      let docPath: string | null = null;
      if (file) docPath = await uploadToVault("documents", file);
      const { error } = await supabase.from("rera_audit_logs").insert({
        action: "mute_reminders",
        performed_by: user.id,
        details: {
          invoice_id: invoiceId ?? null,
          comment: comment || null,
          document_path: docPath,
          muted_at: new Date().toISOString(),
        },
      });
      if (error) throw error;
      toast.success(t("landlord.muteRecorded"));
      onOpenChange(false);
      setComment(""); setFile(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("landlord.muteRemindersTitle")}</DialogTitle>
          <DialogDescription>{t("landlord.muteRemindersBody")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label>{t("landlord.muteComment")}</Label>
            <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={500} />
          </div>
          <div className="space-y-2">
            <Label>{t("landlord.muteDoc")}</Label>
            <Input type="file" accept="image/*,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>{t("common.cancel")}</Button>
          <Button onClick={submit} disabled={busy}>{busy ? t("common.loading") : t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
