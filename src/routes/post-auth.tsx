import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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
  const [profileTimedOut, setProfileTimedOut] = useState(false);

  // If the profile row hasn't shown up after 3s, treat the user as needing onboarding.
  useEffect(() => {
    if (loading || !user || profile) return;
    const id = setTimeout(() => setProfileTimedOut(true), 3000);
    return () => clearTimeout(id);
  }, [loading, user, profile]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate({ to: "/auth" });
      return;
    }
    if (!profile) {
      if (profileTimedOut) navigate({ to: "/onboarding" });
      return;
    }
    if (!profile.onboarding_completed) {
      navigate({ to: "/onboarding" });
      return;
    }
    // Honor a pending invite-acceptance redirect
    if (typeof window !== "undefined") {
      const ret = sessionStorage.getItem("dwel_post_auth_redirect");
      if (ret) {
        sessionStorage.removeItem("dwel_post_auth_redirect");
        window.location.replace(ret);
        return;
      }
    }
    navigate({ to: HOME[profile.role] });
  }, [user, profile, loading, profileTimedOut, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
      Loading your workspace…
    </div>
  );
}
