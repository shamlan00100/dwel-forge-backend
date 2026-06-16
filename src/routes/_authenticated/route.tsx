import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/lib/auth-context";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: AuthenticatedLayout,
});

function Shell({ roleClass, role, children }: { roleClass: string; role?: string | null; children: ReactNode }) {
  return (
    <SidebarProvider>
      <div className={`flex min-h-screen w-full ${roleClass}`}>
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header
            className="role-topbar sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-background px-3"
            style={{ paddingTop: "env(safe-area-inset-top)" }}
          >
            <SidebarTrigger
              aria-label="Open menu"
              className="role-trigger h-10 w-10 shrink-0 rounded-md hover:bg-accent"
            />
            <span className="text-sm font-medium text-muted-foreground sm:hidden">Menu</span>
            {role ? (
              <div className="ml-auto text-xs capitalize text-muted-foreground">
                {role.replace("_", " ")}
              </div>
            ) : null}
          </header>
          <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
        </div>
      </div>
    </SidebarProvider>
  );
}

function ContentSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-8 w-1/3" />
      <Skeleton className="h-4 w-1/2" />
      <div className="grid gap-3 md:grid-cols-2">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

function AuthenticatedLayout() {
  const { user, profile, loading } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (loading) return;
    if (!user) {
      if (pathname !== "/auth") navigate({ to: "/auth", replace: true });
      return;
    }
    if (profile && !profile.onboarding_completed && pathname !== "/onboarding") {
      navigate({ to: "/onboarding", replace: true });
    }
  }, [user, profile, loading, navigate, pathname]);

  // Keep the shell mounted while auth/profile resolves — only swap the main
  // body for a skeleton. Eliminates the full-screen "Loading…" flash between
  // route transitions.
  if (loading || !user || !profile) {
    return (
      <Shell roleClass="" role={null}>
        <ContentSkeleton />
      </Shell>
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
    <Shell roleClass={roleClass} role={profile.role}>
      <Outlet />
    </Shell>
  );
}
