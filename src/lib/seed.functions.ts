import { createServerFn } from "@tanstack/react-start";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

type Mode = "owner" | "investor" | "vacant";

const SEED_TAG = "[SEED]";
const SEED_PASSWORD = "Dwel!Seed#2026";
const BUILDINGS: Array<{ name: string; units: number; policy: boolean; address: string }> = [
  { name: "Oasis Tower", units: 15, policy: true, address: "SEED · Oasis Tower, Manama" },
  { name: "Palm Gardens", units: 25, policy: false, address: "SEED · Palm Gardens, Seef" },
];
const VENDOR_TYPES = ["hvac", "plumbing", "electrical", "cleaning"] as const;

type Summary = {
  pmCompanyId: string;
  buildings: number;
  units: number;
  owners: number;
  tenants: number;
  vendors: number;
  tickets: number;
  reused: { owners: number; tenants: number; vendors: number };
  purged: boolean;
};

async function findUserByEmail(email: string): Promise<string | null> {
  // No direct lookup-by-email in supabase-js; query auth.users via service role using REST is not allowed.
  // Use a fast SQL path via the service role through PostgREST-exposed view? Not available.
  // Fallback: page through listUsers with a filter (server-side filter is not supported either).
  // We use the admin API's listUsers and filter — sufficient for seeding scale.
  let page = 1;
  // perPage 200; typical demo databases stay well under this
  // We keep this bounded to prevent runaway calls.
  for (; page <= 20; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers failed: ${error.message}`);
    const hit = data.users.find((u) => (u.email ?? "").toLowerCase() === email.toLowerCase());
    if (hit) return hit.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function ensureUserExists(
  prefix: string,
  initial: number,
  fullName: string,
  role: "landlord" | "tenant" | "vendor",
): Promise<{ id: string; email: string; created: boolean }> {
  let count = initial;
  for (let attempt = 0; attempt < 500; attempt++) {
    const email = `${prefix}${count}@dwel.io`;
    const existing = await findUserByEmail(email);
    if (existing) {
      // If we're seeding by deterministic slot (prefix+count), reuse it as-is.
      return { id: existing, email, created: false };
    }
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password: SEED_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: `${SEED_TAG} ${fullName}`, role },
    });
    if (!error && data.user) {
      return { id: data.user.id, email, created: true };
    }
    // If user already registered race, bump and retry
    if (error && /already/i.test(error.message)) {
      count += 1;
      continue;
    }
    if (error) throw new Error(`createUser failed for ${email}: ${error.message}`);
  }
  throw new Error("ensureUserExists exhausted attempts");
}

async function ensureProfileRole(userId: string, role: "landlord" | "tenant" | "vendor", fullName: string) {
  await supabaseAdmin
    .from("profiles")
    .upsert({ id: userId, full_name: `${SEED_TAG} ${fullName}`, role }, { onConflict: "id" });
  await supabaseAdmin.from("user_roles").upsert({ user_id: userId, role }, { onConflict: "user_id,role" });
}

async function purgeSeed(pmId: string) {
  // Delete buildings (and cascading tickets/leases/properties via RESTRICT? properties have RESTRICT → must delete tickets/leases/properties first).
  const { data: bldgs } = await supabaseAdmin
    .from("buildings")
    .select("id")
    .eq("pm_id", pmId)
    .like("address", "SEED ·%");
  const buildingIds = (bldgs ?? []).map((b) => b.id);
  if (buildingIds.length) {
    const { data: props } = await supabaseAdmin
      .from("properties")
      .select("id")
      .in("building_id", buildingIds);
    const propIds = (props ?? []).map((p) => p.id);
    if (propIds.length) {
      await supabaseAdmin.from("maintenance_tickets").delete().in("property_id", propIds);
      await supabaseAdmin.from("leases").delete().in("property_id", propIds);
      await supabaseAdmin.from("service_charge_invoices").delete().in("property_id", propIds);
      await supabaseAdmin.from("properties").delete().in("id", propIds);
    }
    await supabaseAdmin.from("buildings").delete().in("id", buildingIds);
  }
  // Delete seed vendors
  await supabaseAdmin.from("vendors").delete().like("company_name", `${SEED_TAG}%`);
}

export const runSeedDemoData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { purge?: boolean }) => ({ purge: !!d?.purge }))
  .handler(async ({ data, context }): Promise<Summary> => {
    // Auth guard: super_admin only
    const { data: roleRow } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "super_admin")
      .maybeSingle();
    if (!roleRow) throw new Error("Forbidden: super_admin only");

    // Pick PM company — use the manager that the admin is associated with, else first one.
    const { data: pmCompany } = await supabaseAdmin
      .from("pm_companies")
      .select("id")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (!pmCompany) throw new Error("No PM company exists. A building manager must bootstrap one first.");
    const pmId = pmCompany.id;

    const summary: Summary = {
      pmCompanyId: pmId,
      buildings: 0,
      units: 0,
      owners: 0,
      tenants: 0,
      vendors: 0,
      tickets: 0,
      reused: { owners: 0, tenants: 0, vendors: 0 },
      purged: false,
    };

    if (data.purge) {
      await purgeSeed(pmId);
      summary.purged = true;
    }

    // Deterministic split: 30% vacant, 40% investor, 30% owner-occupied
    function modeFor(i: number, total: number): Mode {
      const r = (i + 0.5) / total;
      if (r < 0.3) return "vacant";
      if (r < 0.7) return "investor";
      return "owner";
    }

    let ownerCounter = 1;
    let tenantCounter = 1;

    for (const b of BUILDINGS) {
      // Find-or-create building by (pm_id, name)
      const { data: existingB } = await supabaseAdmin
        .from("buildings")
        .select("id")
        .eq("pm_id", pmId)
        .eq("name", b.name)
        .maybeSingle();
      let buildingId: string;
      if (existingB) {
        buildingId = existingB.id;
        await supabaseAdmin
          .from("buildings")
          .update({ maintenance_coverage_policy: b.policy, address: b.address })
          .eq("id", buildingId);
      } else {
        const { data: ins, error } = await supabaseAdmin
          .from("buildings")
          .insert({
            pm_id: pmId,
            name: b.name,
            address: b.address,
            maintenance_coverage_policy: b.policy,
            service_charge_rate_per_sqm: 0.5,
            capex_contribution_percent: 20,
          })
          .select("id")
          .single();
        if (error || !ins) throw new Error(`Building insert failed: ${error?.message}`);
        buildingId = ins.id;
      }
      summary.buildings += 1;

      for (let i = 0; i < b.units; i++) {
        const unitNumber = `${b.name.slice(0, 1)}-${(i + 1).toString().padStart(3, "0")}`;
        const mode = modeFor(i, b.units);

        // Owner user
        const owner = await ensureUserExists("owner", ownerCounter++, `Owner ${unitNumber}`, "landlord");
        if (owner.created) summary.owners += 1;
        else summary.reused.owners += 1;
        await ensureProfileRole(owner.id, "landlord", `Owner ${unitNumber}`);
        await supabaseAdmin.from("landlords").upsert({ id: owner.id }, { onConflict: "id" });

        // Find-or-create property
        const { data: existingProp } = await supabaseAdmin
          .from("properties")
          .select("id")
          .eq("building_id", buildingId)
          .eq("unit_number", unitNumber)
          .maybeSingle();

        const propPayload = {
          building_id: buildingId,
          unit_number: unitNumber,
          landlord_id: owner.id,
          area_sqm: 80 + (i % 5) * 15,
          is_owner_occupied: mode === "owner",
          is_leased: mode === "investor",
          is_vacant_and_seeking: mode === "vacant",
          status: (mode === "vacant" ? "vacant" : "occupied") as "vacant" | "occupied",
          unit_mode: mode === "vacant" ? null : mode === "owner" ? "residential" : "investment",
        };

        let propertyId: string;
        if (existingProp) {
          propertyId = existingProp.id;
          await supabaseAdmin.from("properties").update(propPayload).eq("id", propertyId);
        } else {
          const { data: ins, error } = await supabaseAdmin
            .from("properties")
            .insert(propPayload)
            .select("id")
            .single();
          if (error || !ins) throw new Error(`Property insert failed: ${error?.message}`);
          propertyId = ins.id;
        }
        summary.units += 1;

        // Tenant + lease for investor mode
        if (mode === "investor") {
          const tenant = await ensureUserExists("tenant", tenantCounter++, `Tenant ${unitNumber}`, "tenant");
          if (tenant.created) summary.tenants += 1;
          else summary.reused.tenants += 1;
          await ensureProfileRole(tenant.id, "tenant", `Tenant ${unitNumber}`);
          await supabaseAdmin.from("tenants").upsert({ id: tenant.id }, { onConflict: "id" });

          const { data: existingLease } = await supabaseAdmin
            .from("leases")
            .select("id")
            .eq("property_id", propertyId)
            .eq("tenant_id", tenant.id)
            .maybeSingle();
          if (!existingLease) {
            const today = new Date();
            const end = new Date(today);
            end.setFullYear(end.getFullYear() + 1);
            await supabaseAdmin.from("leases").insert({
              property_id: propertyId,
              tenant_id: tenant.id,
              start_date: today.toISOString().slice(0, 10),
              end_date: end.toISOString().slice(0, 10),
              monthly_rent: 300 + (i % 7) * 25,
            });
          }
        }
      }
    }

    // Vendors
    for (let v = 1; v <= 10; v++) {
      const serviceType = VENDOR_TYPES[(v - 1) % VENDOR_TYPES.length];
      const companyName = `${SEED_TAG} ${serviceType.toUpperCase()} Vendor ${v}`;
      const user = await ensureUserExists("vendor", v, companyName, "vendor");
      if (user.created) summary.vendors += 1;
      else summary.reused.vendors += 1;
      await ensureProfileRole(user.id, "vendor", companyName);
      const { data: existing } = await supabaseAdmin
        .from("vendors")
        .select("id")
        .eq("profile_id", user.id)
        .maybeSingle();
      if (!existing) {
        await supabaseAdmin.from("vendors").insert({
          profile_id: user.id,
          company_name: companyName,
          service_type: serviceType,
          commission_rate: 10,
          coverage_scope: "national",
        });
      }
    }

    // Seed a handful of maintenance tickets (1 per building) so the workflow has data
    const { data: tenantsWithLease } = await supabaseAdmin
      .from("leases")
      .select("id, property_id, tenant_id, properties!inner(building_id, buildings!inner(name))")
      .limit(6);

    for (const row of tenantsWithLease ?? []) {
      const props = (row as { properties: { building_id: string } | null }).properties;
      if (!props) continue;
      const { data: exists } = await supabaseAdmin
        .from("maintenance_tickets")
        .select("id")
        .eq("property_id", row.property_id)
        .eq("title", `${SEED_TAG} AC not cooling`)
        .maybeSingle();
      if (exists) continue;
      await supabaseAdmin.from("maintenance_tickets").insert({
        property_id: row.property_id,
        tenant_id: row.tenant_id,
        reporter_id: row.tenant_id,
        reporter_role: "tenant",
        title: `${SEED_TAG} AC not cooling`,
        description: "Air conditioner blowing warm air in the living room.",
        urgency: "high",
        category: "hvac",
        scope: "unit",
      });
      summary.tickets += 1;
    }

    return summary;
  });
