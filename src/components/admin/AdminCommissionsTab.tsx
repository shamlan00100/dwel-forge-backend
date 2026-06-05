import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatBHD } from "@/lib/currency";

type Row = {
  id: string;
  service_invoice_no: string | null;
  commission_invoice_no: string | null;
  amount: number;
  quoted_amount: number | null;
  commission_amount: number;
  paid_at: string | null;
  status: string;
  vendor_name?: string;
};

export function AdminCommissionsTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("marketplace_orders")
      .select("id,service_invoice_no,commission_invoice_no,amount,quoted_amount,commission_amount,paid_at,status,vendor_id")
      .in("status", ["paid", "completed"])
      .order("paid_at", { ascending: false });
    const vids = Array.from(new Set((data ?? []).map((r) => r.vendor_id)));
    const { data: vs } = vids.length
      ? await supabase.from("vendors").select("id,company_name").in("id", vids)
      : { data: [] as Array<{ id: string; company_name: string }> };
    const map = new Map((vs ?? []).map((v) => [v.id, v.company_name]));
    setRows((data ?? []).map((r) => ({
      id: r.id,
      service_invoice_no: r.service_invoice_no,
      commission_invoice_no: r.commission_invoice_no,
      amount: Number(r.amount),
      quoted_amount: r.quoted_amount == null ? null : Number(r.quoted_amount),
      commission_amount: Number(r.commission_amount),
      paid_at: r.paid_at,
      status: r.status,
      vendor_name: map.get(r.vendor_id),
    })));
    setLoading(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  const totalCommission = rows.reduce((s, r) => s + r.commission_amount, 0);

  return (
    <div className="space-y-3">
      <Card>
        <CardContent className="flex items-center justify-between p-4">
          <div>
            <p className="text-xs text-muted-foreground">{t("admin.totalCommission")}</p>
            <p className="text-2xl font-semibold">{formatBHD(totalCommission)}</p>
          </div>
          <Badge variant="outline">{rows.length} {t("admin.transactions")}</Badge>
        </CardContent>
      </Card>
      {loading && <p className="text-sm text-muted-foreground">{t("common.loading")}</p>}
      {!loading && rows.length === 0 && (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">{t("admin.noCommissions")}</CardContent></Card>
      )}
      {rows.map((r) => {
        const gross = Number(r.quoted_amount ?? r.amount);
        return (
          <Card key={r.id}>
            <CardContent className="space-y-2 p-3 text-sm">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-medium">{r.vendor_name ?? "—"}</p>
                  <p className="text-xs text-muted-foreground">{r.paid_at ? new Date(r.paid_at).toLocaleString() : "—"}</p>
                </div>
                <Badge>{t(`orderStatus.${r.status}`)}</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded border p-2">
                  <p className="text-muted-foreground">{t("admin.serviceInvoice")}</p>
                  <p className="font-mono text-xs">{r.service_invoice_no ?? "—"}</p>
                  <p>{formatBHD(gross)}</p>
                </div>
                <div className="rounded border p-2">
                  <p className="text-muted-foreground">{t("admin.commissionInvoice")}</p>
                  <p className="font-mono text-xs">{r.commission_invoice_no ?? "—"}</p>
                  <p>{formatBHD(r.commission_amount)}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
