import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LangSwitcher } from "@/components/LangSwitcher";
import { BloomBackground } from "@/components/BloomBackground";

const searchSchema = z.object({
  mode: z.enum(["signin", "interest", "signup"]).optional(),
  plan: z.string().optional(),
  next: z.string().optional(),
});

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({ meta: [{ title: "dwelbh — Sign in" }] }),
  component: AuthPage,
});

// Only allow same-origin relative paths as post-auth redirect targets so
// `?next=` can't be abused for open-redirects. Consent lives at
// /.lovable/oauth/consent.
function safeNext(next: string | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return null;
  return next;
}

function AuthPage() {
  const { t } = useTranslation();
  const { mode = "signin", next } = Route.useSearch();
  const isInterest = mode === "interest" || mode === "signup";
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  // Sign-in state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  // Waitlist / interest state
  const [wlName, setWlName] = useState("");
  const [wlEmail, setWlEmail] = useState("");
  const [wlPhone, setWlPhone] = useState("");
  const [wlCompany, setWlCompany] = useState("");
  const wlRole = "";
  const [wlMessage, setWlMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      const target = safeNext(next);
      if (target) {
        window.location.replace(target);
      } else {
        navigate({ to: "/post-auth" });
      }
    }
  }, [user, loading, navigate, next]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("auth.invalidCreds"));
    } finally {
      setBusy(false);
    }
  };

  const handleInterest = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.from("waitlist_signups").insert({
        full_name: wlName,
        email: wlEmail,
        phone: wlPhone || null,
        company: wlCompany || null,
        role_interest: wlRole || null,
        message: wlMessage || null,
      });
      if (error) throw error;
      setSubmitted(true);
      toast.success(t("auth.interestThanksToast"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("auth.interestError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center p-4">
      <BloomBackground />
      <div className="relative z-10 w-full max-w-md">
        <div className="mb-4 flex items-center justify-between">
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">
            ← {t("brand")}
          </Link>
          <LangSwitcher />
        </div>

        <div className="rounded-2xl border border-border bg-card/85 p-8 shadow-xl backdrop-blur-xl">
          <h1 className="text-2xl font-semibold">
            {isInterest ? t("auth.interestTitle") : t("auth.signInTitle")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isInterest ? t("auth.interestSubtitle") : t("tagline")}
          </p>

          {isInterest ? (
            submitted ? (
              <div className="mt-6 space-y-4 text-center">
                <div className="rounded-lg border border-border bg-muted/40 p-6 text-sm text-muted-foreground">
                  {t("auth.interestThanks")}
                </div>
                <Link to="/" className="inline-block text-sm text-muted-foreground hover:text-foreground">
                  ← {t("auth.backHome")}
                </Link>
              </div>
            ) : (
              <form onSubmit={handleInterest} className="mt-6 space-y-4">
                <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                  {t("auth.interestNote")}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wlName">{t("common.fullName")}</Label>
                  <Input id="wlName" value={wlName} onChange={(e) => setWlName(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wlEmail">{t("common.email")}</Label>
                  <Input id="wlEmail" type="email" value={wlEmail} onChange={(e) => setWlEmail(e.target.value)} required />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="wlPhone">{t("common.phone")}</Label>
                    <Input id="wlPhone" value={wlPhone} onChange={(e) => setWlPhone(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="wlCompany">{t("auth.company")}</Label>
                    <Input id="wlCompany" value={wlCompany} onChange={(e) => setWlCompany(e.target.value)} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wlMessage">{t("auth.message")}</Label>
                  <Textarea
                    id="wlMessage"
                    value={wlMessage}
                    onChange={(e) => setWlMessage(e.target.value)}
                    rows={3}
                    placeholder={t("auth.messagePlaceholder")}
                  />
                </div>
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? t("common.loading") : t("auth.submitInterest")}
                </Button>
              </form>
            )
          ) : (
            <form onSubmit={handleSignIn} className="mt-6 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">{t("common.email")}</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">{t("common.password")}</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="current-password"
                />
              </div>
              <Button type="submit" disabled={busy} className="w-full">
                {busy ? t("common.loading") : t("common.signIn")}
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                {t("auth.inviteOnly")}
              </p>
            </form>
          )}

          <div className="mt-4 text-center text-sm">
            <Link
              to="/auth"
              search={{ mode: isInterest ? "signin" : "interest" }}
              className="text-muted-foreground hover:text-foreground"
            >
              {isInterest ? t("auth.switchToSignIn") : t("auth.switchToInterest")}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
