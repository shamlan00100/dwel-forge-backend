import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import type { Database } from "@/integrations/supabase/types";

const HOME: Record<Database["public"]["Enums"]["app_role"], string> = {
  tenant: "/tenant",
  landlord: "/landlord",
  building_manager: "/pm",
  vendor: "/vendor",
  super_admin: "/admin",
};

export const Route = createFileRoute("/post-auth")({
  head: () => ({ meta: [{ title: "dwel.io" }] }),
  component: PostAuth,
});

function PostAuth() {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate({ to: "/auth" });
      return;
    }
    if (!profile) return; // still loading profile row
    if (!profile.onboarding_completed) {
      navigate({ to: "/onboarding" });
      return;
    }
    navigate({ to: HOME[profile.role] });
  }, [user, profile, loading, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
      Loading your workspace…
    </div>
  );
}
