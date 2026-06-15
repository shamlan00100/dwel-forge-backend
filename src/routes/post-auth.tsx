import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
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
  head: () => ({ meta: [{ title: "dwelbh" }] }),
  component: PostAuth,
});

function PostAuth() {
  const { user, profile, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const attemptsRef = useRef(0);

  // If we have a session but no profile yet, retry the profile fetch a few
  // times (covers transient first-load races) instead of pushing the user to onboarding.
  useEffect(() => {
    if (loading || !user || profile) return;
    if (attemptsRef.current >= 5) return;
    const id = setTimeout(() => {
      attemptsRef.current += 1;
      void refresh();
    }, 800);
    return () => clearTimeout(id);
  }, [loading, user, profile, refresh]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate({ to: "/auth" });
      return;
    }
    if (!profile) return; // keep showing the loader; refresh effect will retry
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
  }, [user, profile, loading, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
      Loading your workspace…
    </div>
  );
}
