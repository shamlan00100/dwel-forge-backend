import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Copy, Mail } from "lucide-react";

type InviteRole = "landlord" | "tenant";

interface Props {
  propertyId: string;
  unitLabel: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInvited?: () => void;
  role?: InviteRole;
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

      toast.success("Invite created — share the link below.");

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
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-4 w-4" /> Invite {roleLabel} to unit {unitLabel}
          </DialogTitle>
          <DialogDescription>
            The {roleLabel} accepts the invite by opening the link and signing in with this email.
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
              <Label htmlFor="inv-phone">Phone (optional)</Label>
              <Input
                id="inv-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+973 3xxx xxxx"
              />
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
                {busy ? "Sending…" : "Create invite"}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Invite created. Share the link below with the {roleLabel}.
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
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
