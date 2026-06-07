import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Copy, Mail, CheckCircle2 } from "lucide-react";

interface Props {
  propertyId: string;
  unitLabel: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInvited?: () => void;
}

export function InviteOwnerDialog({ propertyId, unitLabel, open, onOpenChange, onInvited }: Props) {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  async function send() {
    if (!email.trim()) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("pm_invite_unit_owner", {
        p_property_id: propertyId,
        p_email: email.trim(),
        p_full_name: fullName.trim() || undefined,
        p_expires_days: 30,
      });
      if (error) throw error;
      const token = Array.isArray(data) ? (data[0] as { token?: string })?.token : (data as { token?: string } | null)?.token;
      if (!token) throw new Error("No token returned");
      const url = `${window.location.origin}/accept-invite?token=${token}`;
      setLink(url);
      toast.success("Invite created. Share the link below with the owner.");
      onInvited?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create invite");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setEmail("");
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-4 w-4" /> Invite owner to unit {unitLabel}
          </DialogTitle>
          <DialogDescription>
            The owner will be bound to this unit automatically when they accept — no
            self-service unit picker.
          </DialogDescription>
        </DialogHeader>

        {!link ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="inv-email">Owner email</Label>
              <Input
                id="inv-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@example.com"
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
                {busy ? "Creating…" : "Create invite"}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm text-emerald-600">
              <CheckCircle2 className="h-4 w-4" /> Invite ready. Share this link:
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
            <p className="text-xs text-muted-foreground">
              The owner must sign in (or sign up) with <span className="font-medium">{email}</span> before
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
