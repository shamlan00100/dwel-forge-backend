import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Copy, Mail, CheckCircle2, MessageCircle } from "lucide-react";

type InviteRole = "landlord" | "tenant";

interface Props {
  propertyId: string;
  unitLabel: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInvited?: () => void;
  role?: InviteRole; // defaults to landlord for backward compat
}

export function InviteOwnerDialog({
  propertyId,
  unitLabel,
  open,
  onOpenChange,
  onInvited,
  role = "landlord",
}: Props) {
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [sentPhone, setSentPhone] = useState<string | null>(null);

  const roleLabel = role === "tenant" ? "tenant" : "owner";
  const rpcName = role === "tenant" ? "landlord_invite_tenant" : "pm_invite_unit_owner";

  async function send() {
    if (!email.trim()) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc(rpcName, {
        p_property_id: propertyId,
        p_email: email.trim(),
        p_full_name: fullName.trim() || undefined,
        p_phone: phone.trim() || undefined,
        p_expires_days: 30,
      });
      if (error) throw error;
      const token = Array.isArray(data)
        ? (data[0] as { token?: string })?.token
        : (data as { token?: string } | null)?.token;
      if (!token) throw new Error("No token returned");
      const url = `${window.location.origin}/accept-invite?token=${token}`;
      setLink(url);

      // Fire-and-forget magic link email so the recipient can sign in directly.
      let emailSent = false;
      try {
        const { error: otpErr } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: url, shouldCreateUser: true },
        });
        emailSent = !otpErr;
      } catch {
        emailSent = false;
      }

      // WhatsApp deep link
      const cleanedPhone = phone.replace(/[^\d]/g, "");
      if (cleanedPhone) {
        const text = encodeURIComponent(
          `You've been invited to manage your unit on dwel.io. Tap the link to get started: ${url}`,
        );
        window.open(`https://wa.me/${cleanedPhone}?text=${text}`, "_blank", "noopener,noreferrer");
        setSentPhone(cleanedPhone);
      }

      toast.success(
        cleanedPhone
          ? emailSent
            ? "Invite sent via email and WhatsApp"
            : "WhatsApp opened — share the link manually with the email recipient"
          : emailSent
            ? "Invite email sent"
            : "Invite created — share the link below",
      );
      onInvited?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create invite");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setEmail("");
    setPhone("");
    setFullName("");
    setLink(null);
    setSentPhone(null);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-4 w-4" /> Invite {roleLabel} to unit {unitLabel}
          </DialogTitle>
          <DialogDescription>
            The {roleLabel} will be bound to this unit automatically when they accept the
            invite from their email.
          </DialogDescription>
        </DialogHeader>

        {!link ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="inv-email">{roleLabel === "tenant" ? "Tenant" : "Owner"} email</Label>
              <Input
                id="inv-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={`${roleLabel}@example.com`}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-phone">WhatsApp phone (optional)</Label>
              <Input
                id="inv-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+973 3xxx xxxx"
              />
              <p className="text-[11px] text-muted-foreground">
                Include country code (e.g. +973 for Bahrain). We'll open WhatsApp with a pre-filled message.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="inv-name">Full name (optional)</Label>
              <Input
                id="inv-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Jane Doe"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button onClick={() => void send()} disabled={busy || !email.trim()}>
                {busy ? "Sending…" : "Send invite"}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm text-emerald-600">
              <CheckCircle2 className="h-4 w-4" /> Invite sent. Backup link below:
            </p>
            <div className="flex items-center gap-2 rounded-md border bg-muted/50 p-2">
              <code className="flex-1 overflow-x-auto text-xs">{link}</code>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => {
                  navigator.clipboard.writeText(link);
                  toast.success("Link copied");
                }}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            {sentPhone && (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <MessageCircle className="h-3.5 w-3.5" /> WhatsApp opened for +{sentPhone}.
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              They must sign in with <span className="font-medium">{email}</span> before
              the link will work. Link expires in 30 days.
            </p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
