import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CaseFileSidebar, type CaseTicket } from "@/components/maintenance/CaseFileSidebar";

type Row = CaseTicket & { property?: { unit_number: string } | null };

export function LandlordMaintenanceTab() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [active, setActive] = useState<Row | null>(null);

  const { data: tickets = [] } = useQuery<Row[]>({
    enabled: !!user,
    queryKey: ["landlord-tickets", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("maintenance_tickets")
        .select("*, property:property_id(unit_number)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as Row[];
    },
  });

  return (
    <div className="space-y-3">
      {tickets.length === 0 && (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">No tickets across your units yet.</CardContent></Card>
      )}
      <div className="grid gap-3">
        {tickets.map((t) => (
          <Card key={t.id} className="cursor-pointer hover:bg-accent/40" onClick={() => setActive(t)}>
            <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
              <div>
                <CardTitle className="text-base">{t.title}</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Unit {t.property?.unit_number ?? "—"} · {new Date(t.created_at).toLocaleDateString()}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge variant={t.approval_status === "pending" ? "destructive" : "secondary"}>
                  {t.approval_status === "pending" ? "Needs approval" : t.status}
                </Badge>
                <Badge variant="outline">{t.category}</Badge>
              </div>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">{t.description}</CardContent>
          </Card>
        ))}
      </div>
      <CaseFileSidebar
        ticket={active}
        role="owner"
        onClose={() => setActive(null)}
        onChanged={() => qc.invalidateQueries({ queryKey: ["landlord-tickets"] })}
      />
    </div>
  );
}
