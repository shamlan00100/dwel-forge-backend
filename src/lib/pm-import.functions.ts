import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const RowSchema = z.object({
  unit_number: z.string().min(1).max(64),
  area_sqm: z.number().positive(),
  unit_mode: z.enum(["investor", "resident"]).default("investor"),
  owner_full_name: z.string().max(255).optional().nullable(),
  owner_email: z.string().email().max(255).optional().nullable(),
  owner_phone: z.string().max(64).optional().nullable(),
  owner_cpr: z.string().regex(/^[0-9]{9}$/).optional().nullable(),
  owner_iban: z
    .string()
    .regex(/^BH[0-9]{2}[A-Z0-9]{18}$/)
    .optional()
    .nullable(),
  tenant_full_name: z.string().max(255).optional().nullable(),
  tenant_email: z.string().email().max(255).optional().nullable(),
  tenant_phone: z.string().max(64).optional().nullable(),
  tenant_cpr: z.string().regex(/^[0-9]{9}$/).optional().nullable(),
  lease_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  lease_end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  monthly_rent_bhd: z.number().min(0).optional().nullable(),
  moj_registration_ref: z.string().max(64).optional().nullable(),
  owner_opening_balance_bhd: z.number().min(0).optional().nullable(),
});

const InputSchema = z.object({
  building_id: z.string().uuid(),
  rows: z.array(RowSchema).min(1).max(1000),
});

export type ImportRowInput = z.infer<typeof RowSchema>;

export type ImportRowResult = {
  unit_number: string;
  ok: boolean;
  property_id?: string;
  lease_id?: string | null;
  owner_invite_token?: string | null;
  tenant_invite_token?: string | null;
  error?: string;
};

export type ImportSummary = {
  total: number;
  succeeded: number;
  failed: number;
  units_touched: number;
  owners_pending: number;
  tenants_pending: number;
  leases_imported: number;
  opening_balances_recorded: number;
  results: ImportRowResult[];
};

function randPwd(): string {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(36)).join("").slice(0, 32) + "Aa1!";
}

function randToken(): string {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export const pmImportBuilding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => InputSchema.parse(data))
  .handler(async ({ data, context }): Promise<ImportSummary> => {
    const { supabase, userId } = context;
    // Verify caller is PM of building
    const { data: bm } = await supabase
      .from("building_manager_pm")
      .select("pm_id")
      .eq("profile_id", userId)
      .maybeSingle();
    if (!bm?.pm_id) throw new Error("Not a building manager");
    const { data: bld } = await supabase
      .from("buildings")
      .select("id")
      .eq("id", data.building_id)
      .eq("pm_id", bm.pm_id)
      .maybeSingle();
    if (!bld) throw new Error("Not your building");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Cache email → auth user id
    const emailToId = new Map<string, string>();
    const ensureUser = async (
      email: string,
      fullName: string | null | undefined,
      role: "landlord" | "tenant",
    ): Promise<string> => {
      const key = email.toLowerCase().trim();
      const cached = emailToId.get(key);
      if (cached) return cached;
      // Try find existing
      const { data: list, error: listErr } =
        await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (listErr) throw new Error(listErr.message);
      const found = list.users.find((u) => (u.email ?? "").toLowerCase() === key);
      if (found) {
        emailToId.set(key, found.id);
        return found.id;
      }
      const { data: created, error: createErr } =
        await supabaseAdmin.auth.admin.createUser({
          email: key,
          password: randPwd(),
          email_confirm: true,
          user_metadata: {
            full_name: fullName ?? key,
            role,
          },
        });
      if (createErr || !created?.user) {
        throw new Error(createErr?.message ?? "Failed to create user");
      }
      emailToId.set(key, created.user.id);
      return created.user.id;
    };

    const results: ImportRowResult[] = [];
    let units = 0;
    let owners = 0;
    let tenants = 0;
    let leases = 0;
    let openingBalances = 0;

    for (const row of data.rows) {
      const unitNumber = row.unit_number.trim();
      try {
        let ownerId: string | null = null;
        let tenantId: string | null = null;

        if (row.owner_email) {
          ownerId = await ensureUser(row.owner_email, row.owner_full_name ?? null, "landlord");
        }
        if (row.tenant_email) {
          tenantId = await ensureUser(row.tenant_email, row.tenant_full_name ?? null, "tenant");
        }

        const rpcArgs = {
          p_building_id: data.building_id,
          p_unit_number: unitNumber,
          p_area_sqm: row.area_sqm,
          p_unit_mode: row.unit_mode,
          p_owner_id: ownerId,
          p_owner_full_name: row.owner_full_name ?? null,
          p_owner_phone: row.owner_phone ?? null,
          p_owner_cpr: row.owner_cpr ?? null,
          p_owner_iban: row.owner_iban ?? null,
          p_tenant_id: tenantId,
          p_tenant_full_name: row.tenant_full_name ?? null,
          p_tenant_phone: row.tenant_phone ?? null,
          p_tenant_cpr: row.tenant_cpr ?? null,
          p_lease_start: row.lease_start ?? null,
          p_lease_end: row.lease_end ?? null,
          p_monthly_rent: row.monthly_rent_bhd ?? null,
          p_moj_ref: row.moj_registration_ref ?? null,
        } as never;
        const { data: rpcData, error: rpcErr } = await supabase.rpc("pm_import_unit_row", rpcArgs);
        if (rpcErr) throw new Error(rpcErr.message);
        const payload = (rpcData ?? {}) as { property_id?: string; lease_id?: string | null };
        const propertyId = payload.property_id!;
        const leaseId = payload.lease_id ?? null;

        // Create / refresh invites (idempotent: replace unused).
        // Pre-provisioning the auth.users row does NOT count as claimed —
        // the user is "Pending claim" until they actually accept the invite.
        let ownerToken: string | null = null;
        let tenantToken: string | null = null;
        if (row.owner_email && ownerId) {
          await supabaseAdmin
            .from("unit_invites")
            .delete()
            .eq("property_id", propertyId)
            .eq("invited_role", "landlord")
            .is("used_at", null);
          ownerToken = randToken();
          const { error: invErr } = await supabaseAdmin.from("unit_invites").insert({
            property_id: propertyId,
            building_id: data.building_id,
            email: row.owner_email.toLowerCase().trim(),
            full_name: row.owner_full_name ?? null,
            invited_phone: row.owner_phone ?? null,
            invited_role: "landlord",
            token: ownerToken,
            created_by: userId,
            expires_at: new Date(Date.now() + 30 * 86400_000).toISOString(),
          });
          if (invErr) throw new Error(invErr.message);
          owners += 1;
        }

        if (row.tenant_email && tenantId) {
          await supabaseAdmin
            .from("unit_invites")
            .delete()
            .eq("property_id", propertyId)
            .eq("invited_role", "tenant")
            .is("used_at", null);
          tenantToken = randToken();
          const { error: invErr } = await supabaseAdmin.from("unit_invites").insert({
            property_id: propertyId,
            building_id: data.building_id,
            email: row.tenant_email.toLowerCase().trim(),
            full_name: row.tenant_full_name ?? null,
            invited_phone: row.tenant_phone ?? null,
            invited_role: "tenant",
            token: tenantToken,
            created_by: userId,
            expires_at: new Date(Date.now() + 30 * 86400_000).toISOString(),
          });
          if (invErr) throw new Error(invErr.message);
          tenants += 1;
        }

        units += 1;
        if (leaseId) leases += 1;

        // Opening balance (Part C). Idempotent: pm_set_opening_balance is upsert
        // on pending rows only and rejects negative values.
        if (row.owner_opening_balance_bhd && row.owner_opening_balance_bhd > 0) {
          const { error: obErr } = await supabase.rpc("pm_set_opening_balance", {
            p_property: propertyId,
            p_amount: row.owner_opening_balance_bhd,
          });
          if (obErr) throw new Error(`opening balance: ${obErr.message}`);
          openingBalances += 1;
        }

        results.push({
          unit_number: unitNumber,
          ok: true,
          property_id: propertyId,
          lease_id: leaseId,
          owner_invite_token: ownerToken,
          tenant_invite_token: tenantToken,
        });
      } catch (err) {
        results.push({
          unit_number: unitNumber,
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    return {
      total: data.rows.length,
      succeeded: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      units_touched: units,
      owners_pending: owners,
      tenants_pending: tenants,
      leases_imported: leases,
      opening_balances_recorded: openingBalances,
      results,
    };
  });

// ---------- Resend invite for an existing unit (reuses unused token if present) ----------

const ResendInputSchema = z.object({
  property_id: z.string().uuid(),
  role: z.enum(["landlord", "tenant"]),
});

export type ResendInviteResult = {
  token: string;
  email: string;
  full_name: string | null;
  invited_phone: string | null;
  reused: boolean;
};

export const pmResendUnitInvite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => ResendInputSchema.parse(data))
  .handler(async ({ data, context }): Promise<ResendInviteResult> => {
    const { supabase, userId } = context;
    // Authorize: caller must be PM of the building this property belongs to.
    const { data: prop, error: propErr } = await supabase
      .from("properties")
      .select("id, building_id")
      .eq("id", data.property_id)
      .maybeSingle();
    if (propErr) throw new Error(propErr.message);
    if (!prop) throw new Error("Property not found");

    const { data: bm } = await supabase
      .from("building_manager_pm")
      .select("pm_id")
      .eq("profile_id", userId)
      .maybeSingle();
    if (!bm?.pm_id) throw new Error("Not a building manager");

    const { data: bld } = await supabase
      .from("buildings")
      .select("id")
      .eq("id", prop.building_id)
      .eq("pm_id", bm.pm_id)
      .maybeSingle();
    if (!bld) throw new Error("Not your building");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Reuse the most recent unused invite for this property+role if it exists and
    // hasn't expired; otherwise mint a fresh one carrying the existing email/name.
    const { data: existing } = await supabaseAdmin
      .from("unit_invites")
      .select("id, token, email, full_name, invited_phone, expires_at, used_at")
      .eq("property_id", data.property_id)
      .eq("invited_role", data.role)
      .is("used_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing && new Date(existing.expires_at).getTime() > Date.now()) {
      return {
        token: existing.token,
        email: existing.email,
        full_name: existing.full_name,
        invited_phone: existing.invited_phone,
        reused: true,
      };
    }

    if (!existing) throw new Error("No prior invite found for this unit — use Invite owner instead");

    // Expired: delete and replace, keeping the original contact info.
    await supabaseAdmin.from("unit_invites").delete().eq("id", existing.id);

    const fresh = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");

    const { error: insErr } = await supabaseAdmin.from("unit_invites").insert({
      property_id: data.property_id,
      building_id: prop.building_id,
      email: existing.email,
      full_name: existing.full_name,
      invited_phone: existing.invited_phone,
      invited_role: data.role,
      token: fresh,
      created_by: userId,
      expires_at: new Date(Date.now() + 30 * 86400_000).toISOString(),
    });
    if (insErr) throw new Error(insErr.message);

    return {
      token: fresh,
      email: existing.email,
      full_name: existing.full_name,
      invited_phone: existing.invited_phone,
      reused: false,
    };
  });
