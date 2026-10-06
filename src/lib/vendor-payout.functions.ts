import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

/**
 * Returns vendor payout info (IBAN, CR) ONLY if the caller has at least one
 * marketplace order with this vendor. Used for invoice/receipt rendering.
 *
 * Replaces the previous client-side bulk read of vendors.payout_iban which
 * leaked every vendor's bank details to every tenant.
 */
export const getVendorPayoutInfo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ vendorId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Caller must have at least one order with this vendor
    const { count, error: orderErr } = await supabase
      .from("marketplace_orders")
      .select("id", { count: "exact", head: true })
      .eq("vendor_id", data.vendorId)
      .eq("tenant_id", userId);
    if (orderErr) throw new Error(orderErr.message);
    if (!count || count === 0) {
      throw new Error("Not authorized to view this vendor's payout info");
    }

    // Use admin client to read the locked columns
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: vendor, error } = await supabaseAdmin
      .from("vendors")
      .select("cr_number, company_name, vendor_private(payout_iban)")
      .eq("id", data.vendorId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!vendor) return null;
    const priv = vendor.vendor_private as { payout_iban: string | null } | null;
    return { company_name: vendor.company_name, cr_number: vendor.cr_number, payout_iban: priv?.payout_iban ?? null };
  });
