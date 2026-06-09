import { useEffect, useState, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { CaseFileSidebar, type CaseTicket } from "@/components/maintenance/CaseFileSidebar";

export function HoaMaintenanceTab() {
  const [tickets, setTickets] = useState<CaseTicket[]>([]);
  const [active, setActive] = useState<CaseTicket | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("maintenance_tickets")
      .select("*")
      .eq("scope", "building")
      .order("created_at", { ascending: false });
    if (error) { toast.error(error.message); return; }
    setTickets((data ?? []) as unknown as CaseTicket[]);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const byCategory = useMemo(() => {
    const map = new Map<string, CaseTicket[]>();
    tickets.filter((t) => !["resolved", "closed"].includes(t.status)).forEach((t) => {
      const k = t.category || "other";
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(t);
    });
    return Array.from(map.entries());
  }, [tickets]);

  return (
    <div className="space-y-4">
      {/* Summary widget */}
      <Card>
        <CardHeader><CardTitle className="text-base">Active Common Area Issues</CardTitle></CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {byCategory.length === 0 && <p className="text-sm text-muted-foreground">No active issues.</p>}
          {byCategory.map(([cat, items]) => (
            <Badge key={cat} variant="secondary">{cat}: {items.length}</Badge>
          ))}
        </CardContent>
      </Card>

      {/* Grouped tickets */}
      {byCategory.map(([cat, items]) => (
        <div key={cat} className="space-y-2">
          <h4 className="text-sm font-semibold uppercase text-muted-foreground">{cat}</h4>
          {items.map((t) => (
            <Card key={t.id} className="cursor-pointer hover:bg-accent/40" onClick={() => setActive(t)}>
              <CardHeader className="flex flex-row items-start justify-between pb-2">
                <div>
                  <CardTitle className="text-base">{t.title}</CardTitle>
                  <p className="text-xs text-muted-foreground">{t.description}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge variant={t.urgency === "emergency" ? "destructive" : "secondary"}>{t.urgency}</Badge>
                  <Badge variant="outline">{t.status}</Badge>
                </div>
              </CardHeader>
              <CardContent className="flex justify-end">
                <Button size="sm" variant="outline" onClick={async (e) => {
                  e.stopPropagation();
                  const { error } = await supabase.rpc("promote_ticket_to_capex", { p_ticket_id: t.id });
                  if (error) toast.error(error.message); else { toast.success("Moved to CAPEX"); void load(); }
                }}>Move to CAPEX</Button>
              </CardContent>
            </Card>
          ))}
        </div>
      ))}

      <CaseFileSidebar
        ticket={active}
        role="pm"
        onClose={() => setActive(null)}
        onChanged={() => void load()}
      />
    </div>
  );
}
