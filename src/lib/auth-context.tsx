import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

type Profile = Database["public"]["Tables"]["profiles"]["Row"];
type AppRole = Database["public"]["Enums"]["app_role"];

interface AuthState {
  user: User | null;
  profile: Profile | null;
  role: AppRole | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (u: User | null) => {
    if (!u) {
      setProfile(null);
      return;
    }
    const { data } = await supabase.from("profiles").select("*").eq("id", u.id).maybeSingle();
    setProfile(data ?? null);
  };

  useEffect(() => {
    let mounted = true;
    let currentUserId: string | null = null;
    let bootstrapped = false;

    const finishBootstrap = () => {
      if (mounted && !bootstrapped) {
        bootstrapped = true;
        setLoading(false);
      }
    };

    const handleUser = (u: User | null) => {
      if (!mounted) return;
      const sameUser = (u?.id ?? null) === currentUserId;
      currentUserId = u?.id ?? null;
      setUser(u);
      if (!sameUser) {
        // Defer to avoid Supabase deadlock inside the auth callback.
        setTimeout(() => {
          if (!mounted) return;
          void loadProfile(u).finally(finishBootstrap);
        }, 0);
      } else {
        // Same user (or still null) — bootstrap can finish immediately on
        // the initial session check without a second paint.
        finishBootstrap();
      }
    };

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      handleUser(session?.user ?? null);
    });
    void supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user ?? null;
      if (!u) {
        // No session — settle loading without waiting for a profile fetch.
        if (mounted) {
          setUser(null);
          finishBootstrap();
        }
        return;
      }
      handleUser(u);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return (
    <Ctx.Provider
      value={{
        user,
        profile,
        role: profile?.role ?? null,
        loading,
        refresh: () => loadProfile(user),
        signOut: async () => {
          await supabase.auth.signOut();
        },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
