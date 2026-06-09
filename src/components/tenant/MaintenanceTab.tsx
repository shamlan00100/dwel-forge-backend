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
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { uploadToVault } from "@/lib/storage";
import { toast } from "sonner";
import { CaseFileSidebar, type CaseTicket } from "@/components/maintenance/CaseFileSidebar";

type Lease = { id: string; property_id: string; properties: { unit_number: string; buildings: { name: string } | null } | null };

const CATEGORIES = ["hvac", "plumbing", "electrical", "appliance", "structural", "cleaning", "security", "other"] as const;
const URGENCIES = ["low", "medium", "high", "emergency"] as const;

export function MaintenanceTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [propertyId, setPropertyId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [urgency, setUrgency] = useState<typeof URGENCIES[number]>("medium");
  const [category, setCategory] = useState<typeof CATEGORIES[number]>("other");
  const [scope, setScope] = useState<"unit" | "building">("unit");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState<CaseTicket | null>(null);

  const { data: leases = [] } = useQuery<Lease[]>({
    enabled: !!user,
    queryKey: ["tenant-leases-for-maint", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leases")
        .select("id, property_id, properties:property_id(unit_number, buildings:building_id(name))")
        .eq("tenant_id", user!.id);
      if (error) throw error;
      return (data ?? []) as unknown as Lease[];
    },
  });

  const { data: tickets = [] } = useQuery<CaseTicket[]>({
    enabled: !!user,
    queryKey: ["my-tickets", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("maintenance_tickets")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as CaseTicket[];
    },
  });

  async function submit() {
    if (!user || !title || !description) return;
    const pid = propertyId || leases[0]?.property_id;
    if (!pid) { toast.error(t("tenant.noActiveLease")); return; }
    setBusy(true);
    try {
      let photoPath: string | null = null;
      if (file) photoPath = await uploadToVault("documents", file);
      const { error } = await supabase.from("maintenance_tickets").insert({
        property_id: pid,
        tenant_id: user.id,
        reporter_id: user.id,
        reporter_role: "tenant",
        title, description, urgency, category, scope,
        status: "reported",
        photo_url: photoPath,
      } as never);
      if (error) throw error;
      toast.success(t("tenant.ticketSubmitted"));
      setTitle(""); setDescription(""); setFile(null); setUrgency("medium"); setCategory("other"); setScope("unit");
      qc.invalidateQueries({ queryKey: ["my-tickets"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    } finally { setBusy(false); }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>{t("tenant.newTicket")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {leases.length > 1 && (
            <div className="space-y-2">
              <Label>Unit</Label>
              <Select value={propertyId} onValueChange={setPropertyId}>
                <SelectTrigger><SelectValue placeholder="Select unit" /></SelectTrigger>
                <SelectContent>
                  {leases.map((l) => (
                    <SelectItem key={l.id} value={l.property_id}>
                      {l.properties?.buildings?.name ?? ""} · {l.properties?.unit_number ?? l.property_id.slice(0, 8)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-2"><Label>{t("tenant.ticketTitle")}</Label><Input value={title} onChange={(e)=>setTitle(e.target.value)} maxLength={120} /></div>
          <div className="space-y-2"><Label>{t("tenant.ticketDescription")}</Label><Textarea value={description} onChange={(e)=>setDescription(e.target.value)} maxLength={1000} rows={4} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-2">
              <Label>{t("tenant.urgency")}</Label>
              <Select value={urgency} onValueChange={(v) => setUrgency(v as typeof URGENCIES[number])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {URGENCIES.map((u) => <SelectItem key={u} value={u}>{t(`urgency.${u}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as typeof CATEGORIES[number])}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Scope</Label>
            <Select value={scope} onValueChange={(v) => setScope(v as "unit" | "building")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="unit">My unit</SelectItem>
                <SelectItem value="building">Common area / building</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2"><Label>{t("tenant.photo")}</Label><Input type="file" accept="image/*" onChange={(e)=>setFile(e.target.files?.[0] ?? null)} /></div>
          <Button onClick={submit} disabled={busy || !title || !description}>{busy ? t("common.loading") : t("tenant.submitTicket")}</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("tenant.activeTickets")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {tickets.length === 0 && <p className="text-sm text-muted-foreground">{t("tenant.noTickets")}</p>}
          {tickets.map((tk) => (
            <div key={tk.id} className="cursor-pointer rounded-md border p-3 hover:bg-accent/40" onClick={() => setActive(tk)}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{tk.title}</p>
                  <p className="text-xs text-muted-foreground">{new Date(tk.created_at).toLocaleString()}</p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge variant={tk.urgency === "emergency" ? "destructive" : "secondary"}>{t(`urgency.${tk.urgency}`)}</Badge>
                  <Badge variant="outline">{t(`ticketStatus.${tk.status}`)}</Badge>
                </div>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <CaseFileSidebar
        ticket={active}
        role="tenant"
        onClose={() => setActive(null)}
        onChanged={() => qc.invalidateQueries({ queryKey: ["my-tickets"] })}
      />
    </div>
  );
}
