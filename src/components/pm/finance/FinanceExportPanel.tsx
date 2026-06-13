import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { Download, FileSpreadsheet, FileText } from "lucide-react";

function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Array.from(rows.reduce((set, r) => { Object.keys(r).forEach((k) => set.add(k)); return set; }, new Set<string>()));
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return "";
    const s = typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}

function section(title: string, rows: Record<string, unknown>[]): string {
  return `# ${title}\n${rows.length === 0 ? "(no records)\n" : toCsv(rows) + "\n"}\n`;
}

function downloadFile(name: string, body: string, mime = "text/csv;charset=utf-8") {
  const blob = new Blob([body], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function FinanceExportPanel() {
  const today = new Date().toISOString().slice(0, 10);
  const firstOfYear = `${new Date().getFullYear()}-01-01`;
  const [from, setFrom] = useState(firstOfYear);
  const [to, setTo] = useState(today);
  const [busy, setBusy] = useState<null | "fin" | "ops">(null);

  async function exportFinancial() {
    setBusy("fin");
    try {
      const [opex, capex, capexPay, sci, assets, achist, tickets] = await Promise.all([
        supabase.from("operating_expenses").select("*").gte("expense_date", from).lte("expense_date", to),
        supabase.from("capex_projects").select("*").gte("created_at", from).lte("created_at", `${to}T23:59:59`),
        supabase.from("capex_payments").select("*").gte("paid_on", from).lte("paid_on", to),
        supabase.from("service_charge_invoices").select("*").eq("is_opening_balance", false).gte("period_start", from).lte("period_start", to),
        supabase.from("assets").select("*").gte("created_at", from).lte("created_at", `${to}T23:59:59`),
        supabase.from("asset_cost_history").select("*").gte("incurred_on", from).lte("incurred_on", to),
        supabase.from("maintenance_tickets").select("id, title, status, urgency, estimated_cost, actual_cost, property_id, assigned_vendor_id, created_at").gte("created_at", from).lte("created_at", `${to}T23:59:59`),
      ]);
      const body = [
        `Dwel.io Financial Report\nPeriod: ${from} to ${to}\nGenerated: ${new Date().toISOString()}\n`,
        section("Operating expenses", opex.data ?? []),
        section("CAPEX projects", capex.data ?? []),
        section("CAPEX payments", capexPay.data ?? []),
        section("Service charge invoices", sci.data ?? []),
        section("Asset register (created in period)", assets.data ?? []),
        section("Asset cost history", achist.data ?? []),
        section("Maintenance tickets", tickets.data ?? []),
      ].join("\n");
      downloadFile(`dwel-financial-${from}_to_${to}.csv`, body);
      toast.success("Financial report exported");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally { setBusy(null); }
  }

  async function exportOperations() {
    setBusy("ops");
    try {
      const [buildings, board, agm, rsvps, proxies, amenities, reservations, hoa] = await Promise.all([
        supabase.from("buildings").select("*"),
        supabase.from("oa_board_members").select("*"),
        supabase.from("agm_meetings").select("*").gte("scheduled_at", from).lte("scheduled_at", `${to}T23:59:59`),
        supabase.from("agm_rsvps").select("*").gte("created_at", from).lte("created_at", `${to}T23:59:59`),
        supabase.from("agm_proxies").select("*").gte("meeting_date", from).lte("meeting_date", to),
        supabase.from("amenities").select("*"),
        supabase.from("amenity_reservations").select("*").gte("reservation_date", from).lte("reservation_date", to),
        supabase.from("hoa_backlog_plans").select("*"),
      ]);
      const body = [
        `Dwel.io Operations / Governance Report\nPeriod: ${from} to ${to}\nGenerated: ${new Date().toISOString()}\n`,
        section("Buildings", buildings.data ?? []),
        section("OA Board members", board.data ?? []),
        section("AGM meetings", agm.data ?? []),
        section("AGM RSVPs", rsvps.data ?? []),
        section("AGM proxies", proxies.data ?? []),
        section("Amenities", amenities.data ?? []),
        section("Amenity reservations", reservations.data ?? []),
        section("HOA backlog plans", hoa.data ?? []),
      ].join("\n");
      downloadFile(`dwel-operations-${from}_to_${to}.csv`, body);
      toast.success("Operations report exported");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally { setBusy(null); }
  }

  return (
    <Card>
      <CardContent className="flex flex-wrap items-end gap-3 py-4">
        <div className="space-y-1.5">
          <Label className="text-xs">From</Label>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-[150px]" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">To</Label>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-[150px]" />
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void exportFinancial()} disabled={busy !== null}>
            <FileSpreadsheet className="mr-1.5 h-4 w-4" />
            {busy === "fin" ? "Exporting…" : "Export financial"}
          </Button>
          <Button variant="outline" onClick={() => void exportOperations()} disabled={busy !== null}>
            <FileText className="mr-1.5 h-4 w-4" />
            {busy === "ops" ? "Exporting…" : "Export operations"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
