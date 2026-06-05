import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle,
} from "@/components/ui/sheet";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { formatBHD } from "@/lib/currency";
import { toast } from "sonner";

type Urgency = "low" | "medium" | "high" | "emergency";
type Ticket = {
  id: string;
  title: string;
  description: string;
  urgency: Urgency;
  status: string;
  assigned_vendor_id: string | null;
  estimated_cost: number | null;
  actual_cost: number | null;
  property_id: string;
};
type Vendor = { id: string; company_name: string; service_type: string };

const URGENCIES: Urgency[] = ["emergency", "high", "medium", "low"];

export function MaintenanceDispatcherTab() {
  const { t } = useTranslation();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [filter, setFilter] = useState<Urgency | "all">("all");
  const [active, setActive] = useState<Ticket | null>(null);
  const [vendorId, setVendorId] = useState<string>("");
  const [estimated, setEstimated] = useState("");
  const [actual, setActual] = useState("");
  const [status, setStatus] = useState("reported");

  const load = useCallback(async () => {
    const [{ data: ts }, { data: vs }] = await Promise.all([
      supabase
        .from("maintenance_tickets")
        .select("id,title,description,urgency,status,assigned_vendor_id,estimated_cost,actual_cost,property_id")
        .order("created_at", { ascending: false }),
      supabase.from("vendors").select("id,company_name,service_type"),
    ]);
    setTickets((ts ?? []) as Ticket[]);
    setVendors((vs ?? []) as Vendor[]);
  }, []);

  useEffect(() => { void load(); }, [load]);

  function openTicket(tk: Ticket) {
    setActive(tk);
    setVendorId(tk.assigned_vendor_id ?? "");
    setEstimated(tk.estimated_cost?.toString() ?? "");
    setActual(tk.actual_cost?.toString() ?? "");
    setStatus(tk.status);
  }

  async function saveAssign() {
    if (!active) return;
    const payload = {
      assigned_vendor_id: vendorId || null,
      estimated_cost: estimated ? Number(estimated) : null,
      actual_cost: actual ? Number(actual) : null,
      status: vendorId && status === "reported" ? "assigned" : status,
    };
    const { error } = await supabase.from("maintenance_tickets").update(payload).eq("id", active.id);
    if (error) toast.error(error.message);
    else { toast.success(t("common.save")); setActive(null); void load(); }
  }

  const shown = filter === "all" ? tickets : tickets.filter((t0) => t0.urgency === filter);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={filter === "all" ? "default" : "outline"} onClick={() => setFilter("all")}>
          {t("pm.allUrgencies")}
        </Button>
        {URGENCIES.map((u) => (
          <Button
            key={u}
            size="sm"
            variant={filter === u ? "default" : "outline"}
            onClick={() => setFilter(u)}
          >
            {t(`urgency.${u}`)}
          </Button>
        ))}
      </div>

      {shown.length === 0 && (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">{t("pm.noTickets")}</CardContent></Card>
      )}

      <div className="grid gap-3">
        {shown.map((tk) => (
          <Card key={tk.id} className="cursor-pointer hover:bg-accent/40" onClick={() => openTicket(tk)}>
            <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
              <div>
                <CardTitle className="text-base">{tk.title}</CardTitle>
                <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{tk.description}</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge variant={tk.urgency === "emergency" ? "destructive" : "secondary"}>
                  {t(`urgency.${tk.urgency}`)}
                </Badge>
                <Badge variant="outline">{t(`ticketStatus.${tk.status}`)}</Badge>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
              <div>{t("pm.estimated")}: {tk.estimated_cost != null ? formatBHD(tk.estimated_cost) : "—"}</div>
              <div>{t("pm.actual")}: {tk.actual_cost != null ? formatBHD(tk.actual_cost) : "—"}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Sheet open={!!active} onOpenChange={(o) => !o && setActive(null)}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{active?.title}</SheetTitle>
            <SheetDescription>{active?.description}</SheetDescription>
          </SheetHeader>
          <div className="mt-4 space-y-4">
            <div>
              <Label>{t("pm.assignVendor")}</Label>
              <Select value={vendorId} onValueChange={setVendorId}>
                <SelectTrigger><SelectValue placeholder={t("pm.selectVendor")} /></SelectTrigger>
                <SelectContent>
                  {vendors.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.company_name} · {v.service_type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("pm.status")}</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["reported", "assigned", "in_progress", "resolved", "closed"].map((s) => (
                    <SelectItem key={s} value={s}>{t(`ticketStatus.${s}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label>{t("pm.estimated")} (BHD)</Label>
                <Input type="number" step="0.001" value={estimated} onChange={(e) => setEstimated(e.target.value)} />
              </div>
              <div>
                <Label>{t("pm.actual")} (BHD)</Label>
                <Input type="number" step="0.001" value={actual} onChange={(e) => setActual(e.target.value)} />
              </div>
            </div>
          </div>
          <SheetFooter className="mt-4">
            <Button variant="outline" onClick={() => setActive(null)}>{t("common.cancel")}</Button>
            <Button onClick={saveAssign}>{t("common.save")}</Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
