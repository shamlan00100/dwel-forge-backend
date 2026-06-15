import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/tarabut-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const signature = request.headers.get("x-tarabut-signature");
        const raw = await request.text();

        const { verifyTarabutSignature, mapTarabutStatusToInvoice } = await import(
          "@/lib/tarabut.server"
        );
        if (!verifyTarabutSignature(raw, signature)) {
          return new Response("Invalid signature", { status: 401 });
        }

        let payload: { paymentId?: string; status?: string; authorizedAt?: string };
        try {
          payload = JSON.parse(raw);
        } catch {
          return new Response("Invalid JSON", { status: 400 });
        }
        if (!payload.paymentId || !payload.status) {
          return new Response("Missing fields", { status: 400 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: inv } = await supabaseAdmin
          .from("invoices")
          .select("id, status")
          .eq("tarabut_payment_id", payload.paymentId)
          .maybeSingle();
        if (!inv) return new Response("ok", { status: 200 });

        const newStatus = mapTarabutStatusToInvoice(payload.status);
        const update: {
          tarabut_status: string;
          tarabut_authorized_at?: string;
          status?: "paid" | "submitted";
        } = { tarabut_status: payload.status };
        if (payload.authorizedAt) update.tarabut_authorized_at = payload.authorizedAt;
        if (newStatus && inv.status !== "paid") update.status = newStatus;

        await supabaseAdmin
          .from("invoices")
          .update(update as unknown as Record<string, never>)
          .eq("id", inv.id);

        return new Response("ok", { status: 200 });
      },
    },
  },
});
