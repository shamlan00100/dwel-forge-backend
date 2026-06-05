import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Check, Circle } from "lucide-react";
import { uploadToVault } from "@/lib/storage";
import { toast } from "sonner";

type Ticket = {
  id: string;
  title: string;
  description: string;
  urgency: "low" | "medium" | "high" | "emergency";
  status: "reported" | "assigned" | "in_progress" | "resolved" | "closed";
  created_at: string;
};

const STAGES: Ticket["status"][] = ["reported", "assigned", "in_progress", "resolved"];
const urgencyColor: Record<Ticket["urgency"], "secondary" | "outline" | "destructive" | "default"> = {
  low: "outline", medium: "secondary", high: "default", emergency: "destructive",
};

export function MaintenanceTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [urgency, setUrgency] = useState<Ticket["urgency"]>("medium");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const { data: tickets = [] } = useQuery<Ticket[]>({
    enabled: !!user,
    queryKey: ["my-tickets", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("maintenance_tickets")
        .select("id, title, description, urgency, status, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Ticket[];
    },
  });

  async function submit() {
    if (!user || !title || !description) return;
    setBusy(true);
    try {
      const { data: leases } = await supabase.from("leases").select("property_id").limit(1);
      const propertyId = leases?.[0]?.property_id;
      if (!propertyId) throw new Error(t("tenant.noActiveLease"));
      let photoPath: string | null = null;
      if (file) photoPath = await uploadToVault("documents", file);
      const { error } = await supabase.from("maintenance_tickets").insert({
        property_id: propertyId,
        tenant_id: user.id,
        title, description, urgency,
        status: "reported",
        photo_url: photoPath,
      });
      if (error) throw error;
      toast.success(t("tenant.ticketSubmitted"));
      setTitle(""); setDescription(""); setFile(null); setUrgency("medium");
      qc.invalidateQueries({ queryKey: ["my-tickets"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>{t("tenant.newTicket")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-2"><Label>{t("tenant.ticketTitle")}</Label><Input value={title} onChange={(e)=>setTitle(e.target.value)} maxLength={120} /></div>
          <div className="space-y-2"><Label>{t("tenant.ticketDescription")}</Label><Textarea value={description} onChange={(e)=>setDescription(e.target.value)} maxLength={1000} rows={4} /></div>
          <div className="space-y-2">
            <Label>{t("tenant.urgency")}</Label>
            <select className="w-full rounded-md border bg-background p-2 text-sm" value={urgency} onChange={(e)=>setUrgency(e.target.value as Ticket["urgency"])}>
              <option value="low">low</option><option value="medium">medium</option>
              <option value="high">high</option><option value="emergency">emergency</option>
            </select>
          </div>
          <div className="space-y-2"><Label>{t("tenant.photo")}</Label><Input type="file" accept="image/*" onChange={(e)=>setFile(e.target.files?.[0] ?? null)} /></div>
          <Button onClick={submit} disabled={busy || !title || !description}>{busy ? t("common.loading") : t("tenant.submitTicket")}</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("tenant.activeTickets")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {tickets.length === 0 && <p className="text-sm text-muted-foreground">{t("tenant.noTickets")}</p>}
          {tickets.map((tk) => {
            const stageIdx = Math.max(0, STAGES.indexOf(tk.status));
            return (
              <div key={tk.id} className="rounded-md border p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">{tk.title}</p>
                    <p className="text-xs text-muted-foreground">{new Date(tk.created_at).toLocaleString()}</p>
                  </div>
                  <Badge variant={urgencyColor[tk.urgency]}>{tk.urgency}</Badge>
                </div>
                <ol className="mt-3 space-y-1 border-l pl-4">
                  {STAGES.map((s, i) => (
                    <li key={s} className="flex items-center gap-2 text-xs">
                      {i <= stageIdx ? <Check className="h-3 w-3 text-primary" /> : <Circle className="h-3 w-3 text-muted-foreground" />}
                      <span className={i <= stageIdx ? "text-foreground" : "text-muted-foreground"}>{t(`tenant.stage_${s}`)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
