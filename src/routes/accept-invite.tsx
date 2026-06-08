import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, CheckCircle2, AlertCircle, KeyRound } from "lucide-react";

const search = z.object({ token: z.string().optional() });

export const Route = createFileRoute("/accept-invite")({
  ssr: false,
  validateSearch: search,
  head: () => ({ meta: [{ title: "Accept unit invite — dwel.io" }] }),
  component: AcceptInvitePage,
});

function AcceptInvitePage() {
  const { token } = Route.useSearch();
  const { user, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState<"idle" | "working" | "ok" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!token) {
      setStatus("error");
      setError("This invite link is missing its token.");
      return;
    }
    if (!user) {
      // bounce to auth, remember where to return
      const ret = encodeURIComponent(`/accept-invite?token=${token}`);
      navigate({ to: "/auth", search: { mode: "signup" } as never });
      toast.info("Sign in or create an account with the invited email to accept.");
      sessionStorage.setItem("dwel_post_auth_redirect", `/accept-invite?token=${token}`);
      void ret;
      return;
    }
    void accept();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, token]);

  async function accept() {
    if (!token) return;
    setStatus("working");
    setError(null);
    try {
      const { data, error: rpcErr } = await supabase.rpc("accept_unit_invite", { p_token: token });
      if (rpcErr) throw rpcErr;
      await refresh();
      setStatus("ok");
      toast.success("Unit linked to your account.");
      const role = (data as { role?: string } | null)?.role;
      const dest = role === "tenant" ? "/tenant" : "/landlord";
      setTimeout(() => navigate({ to: dest }), 1200);
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Could not accept the invite.");
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background to-muted/40 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <KeyRound className="h-6 w-6 text-primary" />
          </div>
          <CardTitle className="mt-2">Accept your unit invite</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center text-sm">
          {status === "working" && (
            <p className="flex items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Linking your unit…
            </p>
          )}
          {status === "ok" && (
            <p className="flex items-center justify-center gap-2 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" /> All set! Redirecting to your dashboard…
            </p>
          )}
          {status === "error" && (
            <>
              <p className="flex items-center justify-center gap-2 text-destructive">
                <AlertCircle className="h-4 w-4" /> {error}
              </p>
              <Button variant="outline" onClick={() => navigate({ to: "/" })}>
                Back to home
              </Button>
            </>
          )}
          {status === "idle" && !user && (
            <p className="text-muted-foreground">Redirecting to sign in…</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
