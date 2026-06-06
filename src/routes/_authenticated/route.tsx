import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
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

  useEffect(() => {
    if (loading) return;
    if (!user) {
      navigate({ to: "/auth" });
      return;
    }
    if (profile && !profile.onboarding_completed) {
      navigate({ to: "/onboarding" });
    }
  }, [user, profile, loading, navigate]);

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
        <div className="flex flex-1 flex-col">
          <header className="role-topbar flex h-12 items-center border-b px-3">
            <SidebarTrigger className="role-trigger" />
          </header>
          <main className="flex-1 p-4 md:p-6">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
