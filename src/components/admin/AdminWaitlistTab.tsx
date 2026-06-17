import { useEffect, useState, useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Copy, RefreshCw, ShieldCheck } from "lucide-react";
import { inviteWaitlistUser } from "@/lib/admin-invite.functions";

type WaitlistRow = {
  id: string;
  full_name: string | null;
  email: string;
  phone: string | null;
  company: string | null;
  role_interest: string | null;
  message: string | null;
  status: "new" | "sent" | "completed";
  invited_role: InviteRole | null;
  link_sent_at: string | null;
  created_at: string;
};

type InviteRole = "building_manager" | "landlord" | "vendor" | "tenant";
type WaitlistStatus = "new" | "sent" | "completed";

const ROLE_LABEL: Record<InviteRole, string> = {
  building_manager: "Property manager",
  landlord: "Owner / OA board",
  vendor: "Vendor",
  tenant: "Tenant",
};

const STATUS_LABEL: Record<WaitlistStatus, string> = {
  new: "Active",
  sent: "Sent",
  completed: "Completed",
};

function guessRole(roleInterest: string | null): InviteRole {
  const value = roleInterest?.toLowerCase() ?? "";
  if (value.includes("vendor") || value.includes("contractor") || value.includes("maintenance"))
    return "vendor";
  if (value.includes("tenant") || value.includes("resident")) return "tenant";
  if (
    value.includes("owner") ||
    value.includes("landlord") ||
    value.includes("board") ||
    value.includes("hoa") ||
    value.includes("oa")
  )
    return "landlord";
  return "building_manager";
}

export function AdminWaitlistTab() {
  const [rows, setRows] = useState<WaitlistRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleSel, setRoleSel] = useState<Record<string, InviteRole>>({});
  const [statusFilter, setStatusFilter] = useState<WaitlistStatus>("new");
  const [busyId, setBusyId] = useState<string | null>(null);
  const invite = useServerFn(inviteWaitlistUser);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("waitlist_signups")
      .select("*")
      .eq("status", statusFilter)
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    setRows((data ?? []) as WaitlistRow[]);
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const approveAndSend = async (row: WaitlistRow) => {
    const role = roleSel[row.id] ?? row.invited_role ?? guessRole(row.role_interest);
    setBusyId(row.id);
    try {
      const res = await invite({
        data: { email: row.email, fullName: row.full_name ?? undefined, role },
      });
      if (!res.ok) {
        toast.error(res.message ?? "Could not invite this email.");
        return;
      }
      // Trigger the magic link email via the public OTP flow (uses our role-aware template)
      const { error } = await supabase.auth.signInWithOtp({
        email: row.email,
        options: {
          shouldCreateUser: false,
          emailRedirectTo: `${window.location.origin}/post-auth`,
        },
      });
      if (error) {
        toast.error(`Account created, but magic-link send failed: ${error.message}`);
        return;
      }
      const { error: updateError } = await supabase
        .from("waitlist_signups")
        .update({
          status: "sent",
          invited_role: role,
          invited_user_id: res.userId,
          link_sent_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (updateError) {
        toast.error(`Magic link sent, but this item could not be moved: ${updateError.message}`);
        return;
      }
      setRows((current) => current.filter((item) => item.id !== row.id));
      toast.success(`Magic link sent to ${row.email} as ${ROLE_LABEL[role]}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Invite failed");
    } finally {
      setBusyId(null);
    }
  };

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    toast.success("Copied");
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>Waitlist / interest submissions</CardTitle>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as WaitlistStatus)}>
            <SelectTrigger className="h-9 w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="new">Active</SelectItem>
              <SelectItem value="sent">Sent</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className="h-4 w-4 me-2" /> Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!loading && rows.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No {STATUS_LABEL[statusFilter].toLowerCase()} submissions.
          </p>
        )}
        {rows.map((r) => {
          const role = roleSel[r.id] ?? r.invited_role ?? guessRole(r.role_interest);
          return (
            <div key={r.id} className="rounded-lg border p-3 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-medium">{r.full_name ?? "—"}</div>
                  <div className="text-sm text-muted-foreground">{r.email}</div>
                  {r.phone && <div className="text-xs text-muted-foreground">{r.phone}</div>}
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge variant={r.status === "new" ? "secondary" : "outline"} className="text-xs">
                    {STATUS_LABEL[r.status]}
                  </Badge>
                  {r.role_interest && (
                    <Badge variant="secondary" className="text-xs">
                      Said: {r.role_interest}
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {new Date(r.created_at).toLocaleString()}
                  </span>
                </div>
              </div>
              {r.company && (
                <div className="text-sm">
                  <span className="text-muted-foreground">Company:</span> {r.company}
                </div>
              )}
              {r.message && <div className="text-sm whitespace-pre-wrap">{r.message}</div>}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Select
                  value={role}
                  onValueChange={(v) =>
                    setRoleSel((prev) => ({ ...prev, [r.id]: v as InviteRole }))
                  }
                >
                  <SelectTrigger className="h-9 w-[200px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="building_manager">Property manager</SelectItem>
                    <SelectItem value="landlord">Owner / OA board</SelectItem>
                    <SelectItem value="vendor">Vendor</SelectItem>
                    <SelectItem value="tenant">Tenant</SelectItem>
                  </SelectContent>
                </Select>
                {r.status === "new" && (
                  <Button
                    size="sm"
                    onClick={() => void approveAndSend(r)}
                    disabled={busyId === r.id}
                  >
                    <ShieldCheck className="h-4 w-4 me-2" />
                    {busyId === r.id ? "Sending…" : "Approve & send magic link"}
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => void copy(r.email)}>
                  <Copy className="h-4 w-4 me-2" /> Copy email
                </Button>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
