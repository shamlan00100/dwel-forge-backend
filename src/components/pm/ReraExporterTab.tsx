import { useState } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, FileText } from "lucide-react";
import { toast } from "sonner";

function csvEscape(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function ReraExporterTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);

  async function exportCsv() {
    if (!user) return;
    setBusy(true);
    try {
      // Pull leases scoped by RLS (PM sees only their portfolio).
      const { data: leases, error } = await supabase
        .from("leases")
        .select(
          "id,start_date,end_date,monthly_rent,moj_registration_ref,tenant_id,property_id",
        );
      if (error) throw error;
      const propIds = Array.from(new Set((leases ?? []).map((l) => l.property_id)));
      const tenantIds = Array.from(new Set((leases ?? []).map((l) => l.tenant_id)));
      const [{ data: props }, { data: profs }] = await Promise.all([
        propIds.length
          ? supabase.from("properties").select("id,unit_number,building_id,landlord_id").in("id", propIds)
          : Promise.resolve({ data: [] as Array<{ id: string; unit_number: string; building_id: string; landlord_id: string }> }),
        tenantIds.length
          ? supabase.from("profiles").select("id,full_name").in("id", tenantIds)
          : Promise.resolve({ data: [] as Array<{ id: string; full_name: string }> }),
      ]);
      const landlordIds = Array.from(
        new Set((props ?? []).map((p) => p.landlord_id).filter((x): x is string => !!x)),
      );
      const { data: landlordProfs } = landlordIds.length
        ? await supabase.from("profiles").select("id,full_name").in("id", landlordIds)
        : { data: [] as Array<{ id: string; full_name: string }> };

      const propMap = new Map((props ?? []).map((p) => [p.id, p]));
      const tenantMap = new Map((profs ?? []).map((p) => [p.id, p.full_name]));
      const landlordMap = new Map((landlordProfs ?? []).map((p) => [p.id, p.full_name]));

      const headers = [
        "Lease ID",
        "Landlord (Party A)",
        "Tenant (Party B)",
        "Unit",
        "Contract Start",
        "Contract End",
        "Term (months)",
        "Service Provided",
        "Contract Price (BHD)",
        "MOJ Registration Ref",
        "Conflict of Interest",
      ];
      const rows = (leases ?? []).map((l) => {
        const p = propMap.get(l.property_id);
        const start = new Date(l.start_date);
        const end = new Date(l.end_date);
        const months = Math.max(
          1,
          (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()),
        );
        const total = Number(l.monthly_rent) * months;
        return [
          l.id,
          landlordMap.get(p?.landlord_id ?? "") ?? "",
          tenantMap.get(l.tenant_id) ?? "",
          p?.unit_number ?? "",
          l.start_date,
          l.end_date,
          months,
          "Residential lease management",
          total.toFixed(3),
          l.moj_registration_ref ?? "",
          "None disclosed",
        ];
      });
      const csv = [headers, ...rows].map((r) => r.map(csvEscape).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rera-periodic-report-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);

      // Audit log
      await supabase.from("rera_audit_logs").insert({
        action: "rera_export",
        performed_by: user.id,
        details: { rows: rows.length },
      });
      toast.success(t("pm.exportDone"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center gap-2 pb-2">
        <FileText className="h-4 w-4 text-primary" />
        <CardTitle className="text-base">{t("pm.reraExporter")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">{t("pm.reraExporterDesc")}</p>
        <ul className="ml-5 list-disc text-xs text-muted-foreground">
          <li>{t("pm.reraField1")}</li>
          <li>{t("pm.reraField2")}</li>
          <li>{t("pm.reraField3")}</li>
          <li>{t("pm.reraField4")}</li>
          <li>{t("pm.reraField5")}</li>
        </ul>
        <Button onClick={() => void exportCsv()} disabled={busy}>
          <Download className="mr-2 h-4 w-4" />
          {busy ? t("common.loading") : t("pm.downloadCsv")}
        </Button>
      </CardContent>
    </Card>
  );
}
