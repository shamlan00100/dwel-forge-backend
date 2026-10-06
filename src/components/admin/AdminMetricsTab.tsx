import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatBHD } from "@/lib/currency";
import { Building2, Home, ShieldCheck, TrendingUp } from "lucide-react";

export function AdminMetricsTab() {
  const { t } = useTranslation();
  const [stats, setStats] = useState({ buildings: 0, units: 0, gmv: 0, vendors: 0 });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [b, p, v, orders] = await Promise.all([
      supabase.from("buildings").select("*", { count: "exact", head: true }),
      supabase.from("properties").select("*", { count: "exact", head: true }),
      supabase.from("vendors").select("id", { count: "exact", head: true }),
      supabase.from("marketplace_orders").select("amount").eq("status", "completed"),
    ]);
    const gmv = (orders.data ?? []).reduce((s, o) => s + Number(o.amount), 0);
    setStats({
      buildings: b.count ?? 0,
      units: p.count ?? 0,
      gmv,
      vendors: v.count ?? 0,
    });
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const cards = [
    { icon: Building2, label: t("admin.globalBuildings"), value: String(stats.buildings) },
    { icon: Home, label: t("admin.globalUnits"), value: String(stats.units) },
    { icon: TrendingUp, label: t("admin.gmv"), value: formatBHD(stats.gmv) },
    { icon: ShieldCheck, label: t("admin.activeVendors"), value: String(stats.vendors) },
  ];

  return (
    <div className="space-y-4">
      <Alert>
        <AlertTitle>{t("admin.pdplTitle")}</AlertTitle>
        <AlertDescription>{t("admin.pdplDesc")}</AlertDescription>
      </Alert>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ icon: Icon, label, value }) => (
          <Card key={label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {label}
              </CardTitle>
              <Icon className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">{loading ? "—" : value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
