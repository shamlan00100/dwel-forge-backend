import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const InitiateInput = z.object({ invoiceId: z.string().uuid() });
const ConfirmInput = z.object({ paymentId: z.string().min(1).max(200) });

export const initiateTarabutPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => InitiateInput.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { createTarabutPayment } = await import("./tarabut.server");

    const { data: inv, error } = await supabase
      .from("invoices")
      .select(
        `id, amount, vat_amount, status, reference_code, type, lease_id,
         leases:lease_id ( properties:property_id ( landlords:landlord_id ( iban, profiles:user_id ( full_name ) ) ) )`,
      )
      .eq("id", data.invoiceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!inv) throw new Error("Invoice not found");
    const currentStatus = String(inv.status);
    if (currentStatus === "paid" || currentStatus === "submitted") {
      throw new Error("Invoice already paid or pending verification");
    }

    type Joined = {
      leases: {
        properties: {
          landlords: { iban: string | null; profiles: { full_name: string | null } | null } | null;
        } | null;
      } | null;
    };
    const landlord = (inv as unknown as Joined).leases?.properties?.landlords;
    const iban = landlord?.iban ?? "";
    const landlordName = landlord?.profiles?.full_name ?? "Landlord";
    if (!iban) throw new Error("Landlord IBAN is not set on this property");

    const total = Number(inv.amount) + Number(inv.vat_amount);
    const origin =
      process.env.PUBLIC_APP_ORIGIN ||
      process.env.VITE_PUBLIC_APP_ORIGIN ||
      "https://dwelbh.com";
    const redirectUri = `${origin.replace(/\/+$/, "")}/integrations/tarabut/callback`;

    const created = await createTarabutPayment({
      amount: total,
      currency: "BHD",
      reference: inv.reference_code,
      description: `dwelbh ${inv.type} ${inv.reference_code}`,
      creditorIban: iban,
      creditorName: landlordName,
      redirectUri,
    });

    await supabase
      .from("invoices")
      .update({
        tarabut_payment_id: created.paymentId,
        tarabut_status: created.status,
      })
      .eq("id", inv.id);

    return { authUrl: created.authUrl, paymentId: created.paymentId };
  });

export const confirmTarabutPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => ConfirmInput.parse(data))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { getTarabutPayment, mapTarabutStatusToInvoice } = await import("./tarabut.server");

    const payment = await getTarabutPayment(data.paymentId);
    const newInvoiceStatus = mapTarabutStatusToInvoice(payment.status);

    const { data: inv } = await supabase
      .from("invoices")
      .select("id, status, reference_code")
      .eq("tarabut_payment_id", data.paymentId)
      .maybeSingle();
    if (!inv) {
      return { status: payment.status, invoiceStatus: null as null };
    }

    const update: {
      tarabut_status: string;
      tarabut_authorized_at?: string;
      status?: "paid" | "submitted";
    } = {
      tarabut_status: payment.status,
    };
    if (payment.authorizedAt) update.tarabut_authorized_at = payment.authorizedAt;
    // Status precedence: never downgrade a 'paid' invoice
    if (newInvoiceStatus && inv.status !== "paid") {
      update.status = newInvoiceStatus;
    }
    // Cast through unknown because the regenerated types may not yet include 'submitted'.
    await supabase
      .from("invoices")
      .update(update as unknown as Record<string, never>)
      .eq("id", inv.id);

    return {
      status: payment.status,
      invoiceStatus: (newInvoiceStatus ?? inv.status) as string,
      reference: inv.reference_code,
    };
  });
