import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";

const TEST_PASSWORD = "210603810";

const BodySchema = z.object({
  token: z.string().min(8).max(200),
});

export const Route = createFileRoute("/api/dev/auto-accept-invite")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (process.env.DEV_AUTO_ACCEPT_ENABLED === "false") {
          return new Response("disabled", { status: 404 });
        }

        const authHeader = request.headers.get("authorization") ?? "";
        if (!authHeader.toLowerCase().startsWith("bearer ")) {
          return new Response("Unauthorized", { status: 401 });
        }
        const accessToken = authHeader.slice(7).trim();

        const SUPABASE_URL = process.env.SUPABASE_URL!;
        const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY!;
        const userClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
          global: { headers: { Authorization: `Bearer ${accessToken}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: userRes, error: userErr } = await userClient.auth.getUser();
        if (userErr || !userRes?.user) {
          return new Response("Unauthorized", { status: 401 });
        }
        const callerId = userRes.user.id;

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Invalid JSON" }, { status: 400 });
        }
        const parsed = BodySchema.safeParse(body);
        if (!parsed.success) {
          return Response.json({ error: "Invalid input" }, { status: 400 });
        }
        const token = parsed.data.token.trim();

        // Load invite + verify caller is the inviter (PM of building or owner of unit)
        const { data: invite, error: invErr } = await supabaseAdmin
          .from("unit_invites")
          .select("id, email, full_name, invited_role, property_id, building_id, used_at, expires_at, created_by")
          .eq("token", token)
          .maybeSingle();
        if (invErr || !invite) {
          return Response.json({ error: "Invite not found" }, { status: 404 });
        }
        if (invite.used_at) {
          return Response.json({ error: "Invite already used" }, { status: 409 });
        }

        // Authorize: caller must be the creator, the PM of the building, or owner of the unit
        let authorized = invite.created_by === callerId;
        if (!authorized) {
          const { data: bm } = await supabaseAdmin
            .from("building_manager_pm")
            .select("pm_id")
            .eq("profile_id", callerId)
            .maybeSingle();
          if (bm?.pm_id) {
            const { data: b } = await supabaseAdmin
              .from("buildings")
              .select("id")
              .eq("id", invite.building_id)
              .eq("pm_id", bm.pm_id)
              .maybeSingle();
            if (b) authorized = true;
          }
          if (!authorized) {
            const { data: prop } = await supabaseAdmin
              .from("properties")
              .select("landlord_id")
              .eq("id", invite.property_id)
              .maybeSingle();
            if (prop?.landlord_id === callerId) authorized = true;
          }
        }
        if (!authorized) {
          return new Response("Forbidden", { status: 403 });
        }

        const email = invite.email.toLowerCase();

        // Find or create the auth user
        let userId: string | null = null;
        {
          const { data: list, error: listErr } =
            await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
          if (listErr) {
            return Response.json({ error: listErr.message }, { status: 500 });
          }
          const found = list.users.find((u) => (u.email ?? "").toLowerCase() === email);
          if (found) {
            userId = found.id;
            // Reset to known test password so the user can log in
            await supabaseAdmin.auth.admin.updateUserById(found.id, {
              password: TEST_PASSWORD,
              email_confirm: true,
            });
          }
        }
        if (!userId) {
          const { data: created, error: createErr } =
            await supabaseAdmin.auth.admin.createUser({
              email,
              password: TEST_PASSWORD,
              email_confirm: true,
              user_metadata: {
                full_name: invite.full_name ?? email,
                role: invite.invited_role,
              },
            });
          if (createErr || !created?.user) {
            return Response.json(
              { error: createErr?.message ?? "Failed to create user" },
              { status: 500 },
            );
          }
          userId = created.user.id;
        }

        const { data: accepted, error: acceptErr } = await supabaseAdmin.rpc(
          "admin_accept_invite_for",
          { p_token: token, p_user_id: userId },
        );
        if (acceptErr) {
          return Response.json({ error: acceptErr.message }, { status: 500 });
        }

        return Response.json({
          ok: true,
          email,
          password: TEST_PASSWORD,
          result: accepted,
        });
      },
    },
  },
});
