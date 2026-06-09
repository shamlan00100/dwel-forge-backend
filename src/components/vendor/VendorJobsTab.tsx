import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatBHD } from "@/lib/currency";
import { toast } from "sonner";
import { CaseFileSidebar, type CaseTicket } from "@/components/maintenance/CaseFileSidebar";

type Ticket = CaseTicket;

export function VendorJobsTab() {
  const { user } = useAuth();
  const [vendorId, setVendorId] = useState<string | null>(null);
  const [serviceType, setServiceType] = useState<string | null>(null);
  const [available, setAvailable] = useState<Ticket[]>([]);
  const [active, setActive] = useState<Ticket[]>([]);
  const [quoteFor, setQuoteFor] = useState<Ticket | null>(null);
  const [price, setPrice] = useState("");
  const [eta, setEta] = useState("3");
  const [notes, setNotes] = useState("");
  const [openTicket, setOpenTicket] = useState<Ticket | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const { data: v } = await supabase.from("vendors").select("id,service_type").eq("profile_id", user.id).maybeSingle();
    if (!v) return;
    setVendorId(v.id); setServiceType(v.service_type);

    const [{ data: avail }, { data: act }] = await Promise.all([
      supabase.from("maintenance_tickets")
        .select("*")
        .eq("approval_status", "approved")
        .is("selected_quote_id", null)
        .in("status", ["reported"])
        .order("created_at", { ascending: false }),
      supabase.from("maintenance_tickets")
        .select("*")
        .eq("assigned_vendor_id", v.id)
        .order("created_at", { ascending: false }),
    ]);
    setAvailable((avail ?? []) as unknown as Ticket[]);
    setActive((act ?? []) as unknown as Ticket[]);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  async function submitQuote() {
    if (!quoteFor || !vendorId || !price) return;
    const { error } = await supabase.from("maintenance_quotes").insert({
      ticket_id: quoteFor.id, vendor_id: vendorId,
      price: Number(price), eta_days: Number(eta), notes: notes || null,
    });
    if (error) { toast.error(error.message); return; }
    toast.success("Quote submitted");
    setQuoteFor(null); setPrice(""); setNotes(""); setEta("3");
    void load();
  }

  if (!vendorId) {
    return <Card><CardContent className="p-6 text-sm text-muted-foreground">Complete your vendor profile to see jobs.</CardContent></Card>;
  }

  return (
    <Tabs defaultValue="available" className="space-y-4">
      <TabsList>
        <TabsTrigger value="available">Available Jobs ({available.length})</TabsTrigger>
        <TabsTrigger value="active">Active Jobs ({active.length})</TabsTrigger>
      </TabsList>

      <TabsContent value="available" className="space-y-3">
        {available.length === 0 && (
          <Card><CardContent className="p-6 text-sm text-muted-foreground">No open jobs right now.</CardContent></Card>
        )}
        {available.map((t) => (
          <Card key={t.id}>
            <CardHeader className="flex flex-row items-start justify-between pb-2">
              <div>
                <CardTitle className="text-base">{t.title}</CardTitle>
                <p className="text-xs text-muted-foreground">{t.description}</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge variant={t.urgency === "emergency" ? "destructive" : "secondary"}>{t.urgency}</Badge>
                <Badge variant="outline">{t.category}</Badge>
              </div>
            </CardHeader>
            <CardContent className="flex justify-end">
              <Button size="sm" onClick={() => setQuoteFor(t)}>Submit quote</Button>
            </CardContent>
          </Card>
        ))}
      </TabsContent>

      <TabsContent value="active" className="space-y-3">
        {active.length === 0 && (
          <Card><CardContent className="p-6 text-sm text-muted-foreground">No active jobs.</CardContent></Card>
        )}
        {active.map((t) => (
          <Card key={t.id} className="cursor-pointer hover:bg-accent/40" onClick={() => setOpenTicket(t)}>
            <CardHeader className="flex flex-row items-start justify-between pb-2">
              <CardTitle className="text-base">{t.title}</CardTitle>
              <Badge>{t.status}</Badge>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {t.estimated_cost != null && `Est. ${formatBHD(t.estimated_cost)}`}
            </CardContent>
          </Card>
        ))}
      </TabsContent>

      {quoteFor && (
        <Card className="border-primary">
          <CardHeader><CardTitle className="text-base">Quote for: {quoteFor.title}</CardTitle></CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-3">
            <div><Label>Price (BHD)</Label><Input type="number" step="0.001" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
            <div><Label>ETA (days)</Label><Input type="number" value={eta} onChange={(e) => setEta(e.target.value)} /></div>
            <div className="sm:col-span-3"><Label>Notes</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
            <div className="sm:col-span-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setQuoteFor(null)}>Cancel</Button>
              <Button onClick={submitQuote} disabled={!price}>Submit</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <CaseFileSidebar
        ticket={openTicket}
        role="vendor"
        onClose={() => setOpenTicket(null)}
        onChanged={() => void load()}
      />

      <div className="hidden">{serviceType}</div>
    </Tabs>
  );
}
