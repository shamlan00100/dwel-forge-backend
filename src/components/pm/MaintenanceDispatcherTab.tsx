import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CaseFileSidebar, type CaseTicket } from "@/components/maintenance/CaseFileSidebar";

type Urgency = "low" | "medium" | "high" | "emergency";
const URGENCIES: Urgency[] = ["emergency", "high", "medium", "low"];

export function MaintenanceDispatcherTab() {
  const { t } = useTranslation();
  const [tickets, setTickets] = useState<CaseTicket[]>([]);
  const [filter, setFilter] = useState<Urgency | "all">("all");
  const [active, setActive] = useState<CaseTicket | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("maintenance_tickets")
      .select("*")
      .order("created_at", { ascending: false });
    setTickets((data ?? []) as unknown as CaseTicket[]);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const shown = filter === "all" ? tickets : tickets.filter((t0) => t0.urgency === filter);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant={filter === "all" ? "default" : "outline"} onClick={() => setFilter("all")}>
          {t("pm.allUrgencies")}
        </Button>
        {URGENCIES.map((u) => (
          <Button key={u} size="sm" variant={filter === u ? "default" : "outline"} onClick={() => setFilter(u)}>
            {t(`urgency.${u}`)}
          </Button>
        ))}
      </div>

      {shown.length === 0 && (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">{t("pm.noTickets")}</CardContent></Card>
      )}

      <div className="grid gap-3">
        {shown.map((tk) => (
          <Card key={tk.id} className="cursor-pointer hover:bg-accent/40" onClick={() => setActive(tk)}>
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
            <CardContent className="flex flex-wrap gap-2 text-xs text-muted-foreground">
              <Badge variant="outline">Scope: {tk.scope}</Badge>
              <Badge variant="outline">Category: {tk.category}</Badge>
              <Badge variant="outline">Liability: {tk.liability}</Badge>
              {tk.approval_status === "pending" && <Badge variant="destructive">Awaiting owner approval</Badge>}
            </CardContent>
          </Card>
        ))}
      </div>

      <CaseFileSidebar
        ticket={active}
        role="pm"
        onClose={() => setActive(null)}
        onChanged={() => void load()}
      />
    </div>
  );
}
