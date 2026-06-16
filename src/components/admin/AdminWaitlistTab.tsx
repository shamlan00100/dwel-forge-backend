import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Copy, RefreshCw, Mail } from "lucide-react";

type WaitlistRow = {
  id: string;
  full_name: string | null;
  email: string;
  phone: string | null;
  company: string | null;
  role_interest: string | null;
  message: string | null;
  created_at: string;
};

export function AdminWaitlistTab() {
  const [rows, setRows] = useState<WaitlistRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("waitlist_signups")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) toast.error(error.message);
    setRows((data ?? []) as WaitlistRow[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const sendMagicLink = async (email: string) => {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/post-auth` },
    });
    if (error) return toast.error(error.message);
    toast.success(`Magic link sent to ${email}`);
  };

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    toast.success("Copied");
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle>Waitlist / interest submissions</CardTitle>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className="h-4 w-4 me-2" /> Refresh
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {!loading && rows.length === 0 && (
          <p className="text-sm text-muted-foreground">No submissions yet.</p>
        )}
        {rows.map((r) => (
          <div key={r.id} className="rounded-lg border p-3 space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-medium">{r.full_name ?? "—"}</div>
                <div className="text-sm text-muted-foreground">{r.email}</div>
                {r.phone && <div className="text-xs text-muted-foreground">{r.phone}</div>}
              </div>
              <div className="flex flex-col items-end gap-1">
                {r.role_interest && <Badge variant="secondary">{r.role_interest}</Badge>}
                <span className="text-xs text-muted-foreground">
                  {new Date(r.created_at).toLocaleString()}
                </span>
              </div>
            </div>
            {r.company && <div className="text-sm"><span className="text-muted-foreground">Company:</span> {r.company}</div>}
            {r.message && <div className="text-sm whitespace-pre-wrap">{r.message}</div>}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button size="sm" onClick={() => void sendMagicLink(r.email)}>
                <Mail className="h-4 w-4 me-2" /> Send magic link
              </Button>
              <Button size="sm" variant="outline" onClick={() => void copy(r.email)}>
                <Copy className="h-4 w-4 me-2" /> Copy email
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
