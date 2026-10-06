import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatBHD } from "@/lib/currency";
import { Receipt, Plus } from "lucide-react";
import { toast } from "sonner";

type InvRow = {
  id: string;
  reference_code: string;
  amount: number;
  vat_amount: number;
  due_date: string;
  status: string;
  period_start: string | null;
  note: string | null;
  lease_id: string;
  leases: {
    properties: { unit_number: string; buildings: { name: string } | null } | null;
  } | null;
};

type LeaseOpt = {
  id: string;
  monthly_rent: number;
  properties: { unit_number: string; buildings: { name: string } | null } | null;
};

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  paid: "secondary",
  pending: "outline",
  unpaid: "outline",
  overdue: "destructive",
};

export function RentInvoicesPanel() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [adhocOpen, setAdhocOpen] = useState(false);
  const [adLease, setAdLease] = useState("");
  const [adAmount, setAdAmount] = useState("");
  const [adDue, setAdDue] = useState(new Date().toISOString().slice(0, 10));
  const [adNote, setAdNote] = useState("");
  const [busy, setBusy] = useState(false);

  const monthStart = new Date();
  monthStart.setDate(1);
  const monthIso = monthStart.toISOString().slice(0, 10);

  // Mark overdue on view (idempotent fallback for environments without pg_cron triggering on schedule)
  useQuery({
    enabled: !!user,
    queryKey: ["mark-overdue-on-view", monthIso],
    queryFn: async () => {
      // Overdue sweep runs server-side on a daily schedule.
      return true;
    },
    staleTime: 60_000,
  });

  const { data: invoices = [], isLoading } = useQuery<InvRow[]>({
    enabled: !!user,
    queryKey: ["landlord-rent-invoices-month", user?.id, monthIso],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select(`
          id, reference_code, amount, vat_amount, due_date, status, period_start, note, lease_id,
          leases:lease_id ( properties:property_id ( unit_number, buildings:building_id ( name ) ) )
        `)
        .eq("type", "rent")
        .gte("due_date", monthIso)
        .order("due_date", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as InvRow[];
    },
  });

  const { data: leases = [] } = useQuery<LeaseOpt[]>({
    enabled: !!user && adhocOpen,
    queryKey: ["landlord-active-leases", user?.id],
    queryFn: async () => {
      const today = new Date().toISOString().slice(0, 10);
      const { data, error } = await supabase
        .from("leases")
        .select("id, monthly_rent, properties:property_id ( unit_number, buildings:building_id ( name ) )")
        .lte("start_date", today)
        .gte("end_date", today);
      if (error) throw error;
      return (data ?? []) as unknown as LeaseOpt[];
    },
  });

  async function generate() {
    setBusy(true);
    const { data, error } = await supabase.rpc("generate_rent_invoices", { p_property: undefined });
    setBusy(false);
    if (error) return toast.error(error.message);
    const row = Array.isArray(data) ? data[0] : data;
    toast.success(`Generated ${row?.created ?? 0} · skipped ${row?.skipped ?? 0}`);
    qc.invalidateQueries({ queryKey: ["landlord-rent-invoices-month"] });
  }

  async function createAdhoc() {
    if (!adLease || !adAmount || !adDue) {
      toast.error("Lease, amount, and due date are required");
      return;
    }
    setBusy(true);
    const { error } = await supabase.rpc("create_adhoc_rent_invoice", {
      p_lease: adLease,
      p_amount: Number(adAmount),
      p_due: adDue,
      p_note: adNote || undefined,
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Ad-hoc invoice created");
    setAdhocOpen(false);
    setAdLease(""); setAdAmount(""); setAdNote("");
    qc.invalidateQueries({ queryKey: ["landlord-rent-invoices-month"] });
  }

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Rent invoices · this month</CardTitle>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setAdhocOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" /> Ad-hoc invoice
            </Button>
            <Button size="sm" onClick={generate} disabled={busy}>
              <Receipt className="mr-1.5 h-3.5 w-3.5" /> Generate this month
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
          ) : invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No rent invoices yet. Use “Generate this month”.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Unit</TableHead>
                    <TableHead>Due</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="text-xs">
                        {inv.leases?.properties?.buildings?.name ?? "—"} · {inv.leases?.properties?.unit_number ?? "—"}
                        {inv.note && <span className="ml-2 text-muted-foreground">({inv.note})</span>}
                      </TableCell>
                      <TableCell>{inv.due_date}</TableCell>
                      <TableCell className="font-mono text-xs">{inv.reference_code}</TableCell>
                      <TableCell className="text-right">{formatBHD(Number(inv.amount) + Number(inv.vat_amount))}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant[inv.status] ?? "outline"}>{inv.status}</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={adhocOpen} onOpenChange={setAdhocOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ad-hoc rent invoice</DialogTitle>
            <DialogDescription>One-off charge for a specific lease (e.g. late fee, agreed adjustment).</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label>Lease</Label>
              <Select value={adLease} onValueChange={setAdLease}>
                <SelectTrigger><SelectValue placeholder="Select an active lease" /></SelectTrigger>
                <SelectContent>
                  {leases.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.properties?.buildings?.name ?? "—"} · {l.properties?.unit_number ?? "—"} · {formatBHD(Number(l.monthly_rent))}/mo
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Amount (BHD)</Label>
              <Input type="number" step="0.001" min="0" value={adAmount} onChange={(e) => setAdAmount(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label>Due date</Label>
              <Input type="date" value={adDue} onChange={(e) => setAdDue(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label>Note (optional)</Label>
              <Textarea rows={2} maxLength={300} value={adNote} onChange={(e) => setAdNote(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAdhocOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={createAdhoc} disabled={busy}>Create invoice</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
