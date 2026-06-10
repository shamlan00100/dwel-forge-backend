import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (loading) return;
    if (!user) {
      if (pathname !== "/auth") navigate({ to: "/auth" });
      return;
    }
    if (profile && !profile.onboarding_completed && pathname !== "/onboarding") {
      navigate({ to: "/onboarding" });
    }
  }, [user, profile, loading, navigate, pathname]);

  if (loading || !user || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
        Loading…
      </div>
    );
  }

  const roleClass =
    profile.role === "tenant"
      ? "role-tenant"
      : profile.role === "landlord"
        ? "role-owner"
        : profile.role === "building_manager"
          ? "role-manager"
          : profile.role === "vendor"
            ? "role-vendor"
            : "";

  return (
    <SidebarProvider>
      <div className={`flex min-h-screen w-full ${roleClass}`}>
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header
            className="role-topbar sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/75"
            style={{ paddingTop: "env(safe-area-inset-top)" }}
          >
            <SidebarTrigger
              aria-label="Open menu"
              className="role-trigger h-10 w-10 shrink-0 rounded-md hover:bg-accent"
            />
            <span className="text-sm font-medium text-muted-foreground sm:hidden">Menu</span>
            <div className="ml-auto text-xs capitalize text-muted-foreground">
              {profile.role?.replace("_", " ")}
            </div>
          </header>
          <main className="min-w-0 flex-1 p-4 md:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
