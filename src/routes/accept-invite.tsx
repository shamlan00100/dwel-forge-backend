import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, CheckCircle2, AlertCircle, KeyRound, Mail } from "lucide-react";

const search = z.object({ token: z.string().optional() });

export const Route = createFileRoute("/accept-invite")({
  ssr: false,
  validateSearch: search,
  head: () => ({ meta: [{ title: "Accept unit invite — dwel.io" }] }),
  component: AcceptInvitePage,
});

type PeekRow = {
  email: string;
  invited_role: string;
  expired: boolean;
  used: boolean;
  expires_at: string;
};

function friendlyError(msg: string): string {
  const m = msg.toLowerCase();
  if (m.includes("already used")) return "This invite has already been claimed.";
  if (m.includes("expired")) return "This invite has expired. Ask your property manager to resend it.";
  if (m.includes("not found")) return "Invite token not recognized. Check the link and try again.";
  if (m.includes("different email")) return "This invite was sent to a different email address.";
  if (m.includes("no longer available")) return "This unit has already been assigned to someone else.";
  if (m.includes("unsupported invite role")) return "This invite has an unsupported role. Contact support.";
  if (m.includes("not authenticated")) return "Please sign in to accept this invite.";
  return msg;
}

function AcceptInvitePage() {
  const { token } = Route.useSearch();
  const { user, loading, refresh, signOut } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState<"loading" | "needs-otp" | "otp-sent" | "working" | "ok" | "error" | "mismatch">("loading");
  const [error, setError] = useState<string | null>(null);
  const [peek, setPeek] = useState<PeekRow | null>(null);
  const [sending, setSending] = useState(false);
  const acceptedRef = useRef(false);

  // Initial: look up the invite (works without auth)
  useEffect(() => {
    if (!token) {
      setStatus("error");
      setError("This invite link is missing its token.");
      return;
    }
    void (async () => {
      const { data, error: peekErr } = await supabase.rpc("peek_unit_invite", { p_token: token });
      if (peekErr) {
        setStatus("error");
        setError(peekErr.message);
        return;
      }
      const row = (Array.isArray(data) ? data[0] : data) as PeekRow | undefined;
      if (!row) {
        setStatus("error");
        setError("Invite token not recognized. Check the link and try again.");
        return;
      }
      setPeek(row);
      if (row.used) {
        setStatus("error");
        setError("This invite has already been claimed.");
        return;
      }
      if (row.expired) {
        setStatus("error");
        setError("This invite has expired. Ask your property manager to resend it.");
        return;
      }
    })();
  }, [token]);

  // Once we know the invite + auth state, branch
  useEffect(() => {
    if (loading || !peek || !token) return;
    if (status === "ok" || status === "error" || status === "working" || status === "otp-sent") return;

    if (!user) {
      setStatus("needs-otp");
      return;
    }
    const userEmail = (user.email ?? "").toLowerCase();
    if (userEmail !== peek.email.toLowerCase()) {
      setStatus("mismatch");
      return;
    }
    if (!acceptedRef.current) {
      acceptedRef.current = true;
      void accept();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, loading, peek, token, status]);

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
      const raw = err instanceof Error ? err.message : "Could not accept the invite.";
      setError(friendlyError(raw));
    }
  }

  async function sendOtp() {
    if (!peek || !token) return;
    setSending(true);
    try {
      const redirectTo = `${window.location.origin}/accept-invite?token=${encodeURIComponent(token)}`;
      const { error: otpErr } = await supabase.auth.signInWithOtp({
        email: peek.email,
        options: { emailRedirectTo: redirectTo, shouldCreateUser: true },
      });
      if (otpErr) throw otpErr;
      setStatus("otp-sent");
      toast.success(`Magic link sent to ${peek.email}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send the sign-in link.");
    } finally {
      setSending(false);
    }
  }

  async function switchAccount() {
    await signOut();
    acceptedRef.current = false;
    setStatus("needs-otp");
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
          {status === "loading" && (
            <p className="flex items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" /> Checking invite…
            </p>
          )}

          {status === "needs-otp" && peek && (
            <div className="space-y-3">
              <p className="text-muted-foreground">
                This invite is for <span className="font-medium text-foreground">{peek.email}</span>.
                We&apos;ll email you a one-time sign-in link to continue.
              </p>
              <Button onClick={() => void sendOtp()} disabled={sending} className="w-full">
                {sending ? (
                  <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Sending…</>
                ) : (
                  <><Mail className="mr-2 h-4 w-4" /> Email me a sign-in link</>
                )}
              </Button>
            </div>
          )}

          {status === "otp-sent" && peek && (
            <p className="text-muted-foreground">
              Check <span className="font-medium text-foreground">{peek.email}</span> for a sign-in link.
              Open it on this device and your unit will be linked automatically.
            </p>
          )}

          {status === "mismatch" && peek && user && (
            <div className="space-y-3">
              <p className="flex items-center justify-center gap-2 text-destructive">
                <AlertCircle className="h-4 w-4" />
                This invite is for {peek.email}
              </p>
              <p className="text-muted-foreground">
                You&apos;re signed in as {user.email}. Sign out and open the link as {peek.email}.
              </p>
              <Button variant="outline" onClick={() => void switchAccount()} className="w-full">
                Sign out
              </Button>
            </div>
          )}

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
        </CardContent>
      </Card>
    </div>
  );
}
