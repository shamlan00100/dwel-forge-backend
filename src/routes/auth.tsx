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
import { LangSwitcher } from "@/components/LangSwitcher";
import { BloomBackground } from "@/components/BloomBackground";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Database } from "@/integrations/supabase/types";

type AppRole = Database["public"]["Enums"]["app_role"];

const searchSchema = z.object({ mode: z.enum(["signin", "signup"]).optional() });

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({ meta: [{ title: "dwelbh — Sign in" }] }),
  component: AuthPage,
});

function AuthPage() {
  const { t } = useTranslation();
  const { mode = "signin" } = Route.useSearch();
  const isSignUp = mode === "signup";
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<AppRole>("tenant");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) navigate({ to: "/post-auth" });
  }, [user, loading, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/post-auth`,
            data: { full_name: fullName, role },
          },
        });
        if (error) throw error;
        // Auto-confirm is enabled — session should be present. If not (provider returns no session),
        // fall back to immediate password sign-in to skip the email-verification gate.
        if (!data.session) {
          const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
          if (signInErr) throw signInErr;
        }
        toast.success(t("auth.welcome"));
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : t("auth.invalidCreds");
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-background p-4">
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
            {isSignUp ? t("auth.signUpTitle") : t("auth.signInTitle")}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("tagline")}</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {isSignUp && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="fullName">{t("common.fullName")}</Label>
                  <Input
                    id="fullName"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="role">{t("common.role")}</Label>
                  <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
                    <SelectTrigger id="role">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="tenant">{t("roles.tenant")}</SelectItem>
                      <SelectItem value="landlord">{t("roles.landlord")}</SelectItem>
                      <SelectItem value="building_manager">
                        {t("roles.building_manager")}
                      </SelectItem>
                      <SelectItem value="vendor">{t("roles.vendor")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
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
                autoComplete={isSignUp ? "new-password" : "current-password"}
              />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? t("common.loading") : isSignUp ? t("common.signUp") : t("common.signIn")}
            </Button>
          </form>

          <div className="mt-4 text-center text-sm">
            <Link
              to="/auth"
              search={{ mode: isSignUp ? "signin" : "signup" }}
              className="text-muted-foreground hover:text-foreground"
            >
              {isSignUp ? t("auth.switchToSignIn") : t("auth.switchToSignUp")}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
