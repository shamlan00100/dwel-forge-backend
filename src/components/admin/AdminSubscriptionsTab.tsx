import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Crown } from "lucide-react";

const QUOTA = 30;

type Row = {
  id: string;
  name: string;
  cr_number: string;
  contact_email: string;
  units: number;
};

export function AdminSubscriptionsTab() {
  const { t } = useTranslation();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: pms } = await supabase
      .from("pm_companies").select("id,name,cr_number,contact_email").order("name");
    const { data: bs } = await supabase.from("buildings").select("id,pm_id");
    const pmBuildings = new Map<string, string[]>();
    (bs ?? []).forEach((b) => {
      const arr = pmBuildings.get(b.pm_id) ?? [];
      arr.push(b.id);
      pmBuildings.set(b.pm_id, arr);
    });
    const allBuildingIds = (bs ?? []).map((b) => b.id);
    const { data: props } = allBuildingIds.length
      ? await supabase.from("properties").select("id,building_id").in("building_id", allBuildingIds)
      : { data: [] as Array<{ id: string; building_id: string }> };
    const buildingUnitCount = new Map<string, number>();
    (props ?? []).forEach((p) => {
      buildingUnitCount.set(p.building_id, (buildingUnitCount.get(p.building_id) ?? 0) + 1);
    });
    setRows((pms ?? []).map((pm) => {
      const blds = pmBuildings.get(pm.id) ?? [];
      const units = blds.reduce((s, id) => s + (buildingUnitCount.get(id) ?? 0), 0);
      return { id: pm.id, name: pm.name, cr_number: pm.cr_number, contact_email: pm.contact_email, units };
    }));
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Crown className="h-4 w-4" />{t("admin.subscriptionsTitle")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("admin.pmName")}</TableHead>
              <TableHead>CR</TableHead>
              <TableHead>{t("common.email")}</TableHead>
              <TableHead className="text-right">{t("admin.units")}</TableHead>
              <TableHead>{t("admin.plan")}</TableHead>
              <TableHead>{t("admin.billing")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (
              <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground">{t("common.loading")}</TableCell></TableRow>
            )}
            {!loading && rows.length === 0 && (
              <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground">{t("admin.noPms")}</TableCell></TableRow>
            )}
            {rows.map((r) => {
              const over = r.units > QUOTA;
              const near = !over && r.units >= QUOTA - 5;
              return (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.name}</TableCell>
                  <TableCell className="font-mono text-xs">{r.cr_number}</TableCell>
                  <TableCell className="text-xs">{r.contact_email}</TableCell>
                  <TableCell className="text-right">
                    <Badge variant={over ? "destructive" : near ? "default" : "secondary"}>
                      {r.units} / {QUOTA}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={over ? "destructive" : "outline"}>
                      {over ? t("admin.planGrowth") : t("admin.planStarter")}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">{t("admin.monthly")}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
