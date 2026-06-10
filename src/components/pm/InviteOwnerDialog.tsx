import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Copy, Mail, CheckCircle2, FlaskConical } from "lucide-react";

type InviteRole = "landlord" | "tenant";

interface Props {
  propertyId: string;
  unitLabel: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInvited?: () => void;
  role?: InviteRole;
}

const TEST_PASSWORD = "210603810";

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
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);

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

      // Test-mode auto-accept
      const { data: sess } = await supabase.auth.getSession();
      const access = sess.session?.access_token;
      if (access) {
        try {
          const res = await fetch("/api/dev/auto-accept-invite", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${access}`,
            },
            body: JSON.stringify({ token }),
          });
          const json = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            email?: string;
            password?: string;
            error?: string;
          };
          if (res.ok && json.ok && json.email && json.password) {
            setCredentials({ email: json.email, password: json.password });
            toast.success(`${roleLabel === "tenant" ? "Tenant" : "Owner"} auto-linked (test mode)`);
          } else {
            toast.message("Invite created", {
              description: json.error ?? "Share the link below to complete signup.",
            });
          }
        } catch {
          toast.message("Invite created", { description: "Share the link below." });
        }
      }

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
    setCredentials(null);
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
          <DialogDescription className="flex items-center gap-2">
            <Badge variant="secondary" className="gap-1">
              <FlaskConical className="h-3 w-3" /> Test mode
            </Badge>
            <span>
              Invite is auto-accepted. The {roleLabel} can sign in immediately with the password below.
            </span>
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
                {busy ? "Sending…" : "Send & auto-accept"}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3">
            {credentials ? (
              <div className="space-y-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/30">
                <p className="flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" /> Account ready
                </p>
                <div className="grid gap-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Email</span>
                    <code className="font-mono">{credentials.email}</code>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Password</span>
                    <div className="flex items-center gap-1">
                      <code className="font-mono">{credentials.password}</code>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6"
                        onClick={() => {
                          navigator.clipboard.writeText(credentials.password);
                          toast.success("Password copied");
                        }}
                      >
                        <Copy className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  The unit is already linked to this account. Sign in at /auth to verify.
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Invite created. Share the link below to complete signup manually.
              </p>
            )}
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
