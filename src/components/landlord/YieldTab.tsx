import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatBHD, bhd } from "@/lib/currency";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid } from "recharts";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

type LeaseRow = {
  id: string;
  monthly_rent: number;
  property_id: string;
  tenant_id: string;
  properties: { unit_number: string; buildings: { name: string } | null } | null;
  tenant: { nationality_code: string | null; full_name: string | null } | null;
};

export function YieldTab() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const { data: leases = [] } = useQuery<LeaseRow[]>({
    enabled: !!user,
    queryKey: ["landlord-leases", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leases")
        .select("id, monthly_rent, property_id, tenant_id, properties:property_id ( unit_number, buildings:building_id ( name ) ), tenant:tenant_id ( nationality_code, full_name )");
      if (error) throw error;
      return (data ?? []) as unknown as LeaseRow[];
    },
  });

  const rows = useMemo(() => leases.map((l) => {
    const grossAnnual = bhd(Number(l.monthly_rent) * 12);
    const isExpat = (l.tenant?.nationality_code ?? "BH").toUpperCase() !== "BH";
    const tax = isExpat ? bhd(grossAnnual * 0.10) : 0;
    const net = bhd(grossAnnual - tax);
    return {
      id: l.id,
      unit: `${l.properties?.buildings?.name ?? "—"} · ${l.properties?.unit_number ?? "—"}`,
      tenant: l.tenant?.full_name ?? "—",
      isExpat, gross: grossAnnual, tax, net,
    };
  }), [leases]);

  const totals = rows.reduce((s, r) => ({ gross: s.gross + r.gross, tax: s.tax + r.tax, net: s.net + r.net }), { gross: 0, tax: 0, net: 0 });

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{t("landlord.grossYield")}</CardTitle></CardHeader><CardContent><p className="text-2xl font-semibold">{formatBHD(totals.gross)}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{t("landlord.muniTax")}</CardTitle></CardHeader><CardContent><p className="text-2xl font-semibold text-destructive">−{formatBHD(totals.tax)}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{t("landlord.netYield")}</CardTitle></CardHeader><CardContent><p className="text-2xl font-semibold">{formatBHD(totals.net)}</p></CardContent></Card>
      </div>

      <Alert>
        <AlertTitle>{t("landlord.muniTax")}</AlertTitle>
        <AlertDescription>{t("landlord.muniTaxNote")}</AlertDescription>
      </Alert>

      <Card>
        <CardHeader><CardTitle>{t("landlord.perUnitPerformance")}</CardTitle></CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("landlord.noLeases")}</p>
          ) : (
            <ChartContainer
              className="h-[320px] w-full"
              config={{
                gross: { label: t("landlord.grossYield"), color: "hsl(var(--primary))" },
                net: { label: t("landlord.netYield"), color: "hsl(var(--secondary))" },
              }}
            >
              <BarChart data={rows} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="unit" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="gross" fill="var(--color-gross)" radius={4} />
                <Bar dataKey="net" fill="var(--color-net)" radius={4} />
              </BarChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
