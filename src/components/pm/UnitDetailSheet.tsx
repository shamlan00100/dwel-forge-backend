import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { formatBHD } from "@/lib/currency";
import { toast } from "sonner";
import {
  AlertTriangle, Mail, Loader2, Plus, Save, Wallet, Receipt, FileText, Wrench,
} from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { pmResendUnitInvite } from "@/lib/pm-import.functions";
import { InviteOwnerDialog } from "./InviteOwnerDialog";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unitId: string | null;
  onChanged?: () => void;
};

type UnitRow = {
  id: string;
  unit_number: string;
  building_id: string;
  area_sqm: number | null;
  unit_mode: "investment" | "residential" | null;
  status: string;
  landlord_id: string | null;
  landlord_claimed_at: string | null;
  buildings: { name: string } | null;
  landlord_profile: { full_name: string | null; phone: string | null } | null;
};

type LeaseRow = {
  id: string;
  tenant_id: string | null;
  start_date: string;
  end_date: string;
  monthly_rent: number;
  moj_registration_ref: string | null;
  document_path: string | null;
  tenant_claimed_at: string | null;
  tenant_profile: { full_name: string | null; phone: string | null } | null;
};

type Sci = {
  id: string;
  total_amount: number;
  status: string;
  due_date: string;
  period_start: string;
  is_opening_balance: boolean;
  note: string | null;
};
type Inv = {
  id: string;
  type: string;
  amount: number;
  vat_amount: number;
  status: string;
  due_date: string;
  reference_code: string;
};

export function UnitDetailSheet({ open, onOpenChange, unitId, onChanged }: Props) {
  const resendInvite = useServerFn(pmResendUnitInvite);
  const [unit, setUnit] = useState<UnitRow | null>(null);
  const [lease, setLease] = useState<LeaseRow | null>(null);
  const [scis, setScis] = useState<Sci[]>([]);
  const [rents, setRents] = useState<Inv[]>([]);
  const [loading, setLoading] = useState(false);
  const [area, setArea] = useState("");
  const [mode, setMode] = useState<"investment" | "residential" | "none">("none");
  const [savingUnit, setSavingUnit] = useState(false);
  const [resending, setResending] = useState<"landlord" | "tenant" | null>(null);
  const [inviteRole, setInviteRole] = useState<"landlord" | "tenant" | null>(null);

  const [obOpen, setObOpen] = useState(false);
  const [obAmount, setObAmount] = useState("");
  const [adOpen, setAdOpen] = useState(false);
  const [adAmount, setAdAmount] = useState("");
  const [adDue, setAdDue] = useState(new Date().toISOString().slice(0, 10));
  const [adNote, setAdNote] = useState("");

  const load = useCallback(async () => {
    if (!unitId) return;
    setLoading(true);
    const { data: u } = await supabase
      .from("properties")
      .select(`id, unit_number, building_id, area_sqm, unit_mode, status, landlord_id, landlord_claimed_at,
               buildings:building_id ( name ),
               landlord_profile:profiles!properties_landlord_id_fkey ( full_name, phone )`)
      .eq("id", unitId)
      .maybeSingle();
    // profiles is not FK-linked to properties via constraint name above; do a second query
    const unitRow = u as unknown as UnitRow | null;
    if (unitRow && unitRow.landlord_id) {
      const { data: p } = await supabase
        .from("profiles").select("full_name, phone").eq("id", unitRow.landlord_id).maybeSingle();
      unitRow.landlord_profile = (p ?? null) as UnitRow["landlord_profile"];
    }
    setUnit(unitRow);
    setArea(unitRow?.area_sqm != null ? String(unitRow.area_sqm) : "");
    setMode((unitRow?.unit_mode as "investment" | "residential" | null) ?? "none");

    const { data: ls } = await supabase
      .from("leases")
      .select("id, tenant_id, start_date, end_date, monthly_rent, moj_registration_ref, document_path, tenant_claimed_at")
      .eq("property_id", unitId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    let leaseRow = ls as unknown as LeaseRow | null;
    if (leaseRow?.tenant_id) {
      const { data: tp } = await supabase
        .from("profiles").select("full_name, phone").eq("id", leaseRow.tenant_id).maybeSingle();
      leaseRow = { ...leaseRow, tenant_profile: (tp ?? null) as LeaseRow["tenant_profile"] };
    }
    setLease(leaseRow);

    const { data: sc } = await supabase
      .from("service_charge_invoices")
      .select("id, total_amount, status, due_date, period_start, is_opening_balance, note")
      .eq("property_id", unitId)
      .order("due_date", { ascending: false });
    setScis(((sc ?? []) as unknown as Sci[]).map((r) => ({ ...r, total_amount: Number(r.total_amount) })));

    if (leaseRow?.id) {
      const { data: rs } = await supabase
        .from("invoices")
        .select("id, type, amount, vat_amount, status, due_date, reference_code")
        .eq("lease_id", leaseRow.id)
        .order("due_date", { ascending: false });
      setRents(((rs ?? []) as unknown as Inv[]).map((r) => ({
        ...r, amount: Number(r.amount), vat_amount: Number(r.vat_amount),
      })));
    } else {
      setRents([]);
    }
    setLoading(false);
  }, [unitId]);

  useEffect(() => { if (open && unitId) void load(); }, [open, unitId, load]);

  async function saveUnit() {
    if (!unit) return;
    setSavingUnit(true);
    const areaNum = area.trim() === "" ? null : Number(area);
    if (areaNum != null && (!Number.isFinite(areaNum) || areaNum < 0)) {
      setSavingUnit(false);
      toast.error("Area must be a non-negative number");
      return;
    }
    const { error } = await supabase
      .from("properties")
      .update({
        area_sqm: areaNum,
        unit_mode: mode === "none" ? null : mode,
      })
      .eq("id", unit.id);
    setSavingUnit(false);
    if (error) return toast.error(error.message);
    toast.success("Saved");
    void load();
    onChanged?.();
  }

  async function handleResend(role: "landlord" | "tenant") {
    if (!unit) return;
    setResending(role);
    try {
      const res = await resendInvite({ data: { property_id: unit.id, role } });
      const url = `${window.location.origin}/accept-invite?token=${res.token}`;
      try {
        await navigator.clipboard.writeText(url);
        toast.success(`Invite link for ${res.email} copied`, {
          description: res.reused ? "Reusing existing pending invite." : "Fresh invite minted.",
        });
      } catch {
        toast.success("Invite ready", { description: url });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setResending(null);
    }
  }

  async function addOpeningBalance() {
    if (!unit) return;
    const amt = Number(obAmount);
    if (!Number.isFinite(amt) || amt < 0) {
      toast.error("Enter a non-negative amount");
      return;
    }
    const { error } = await supabase.rpc("pm_set_opening_balance", {
      p_property: unit.id, p_amount: amt,
    });
    if (error) return toast.error(error.message);
    toast.success("Opening balance recorded");
    setObOpen(false); setObAmount("");
    void load(); onChanged?.();
  }

  async function createAdhoc() {
    if (!lease) { toast.error("No active lease"); return; }
    const amt = Number(adAmount);
    if (!Number.isFinite(amt) || amt <= 0) { toast.error("Amount must be positive"); return; }
    const { error } = await supabase.rpc("create_adhoc_rent_invoice", {
      p_lease: lease.id, p_amount: amt, p_due: adDue, p_note: adNote || undefined,
    });
    if (error) return toast.error(error.message);
    toast.success("Invoice created");
    setAdOpen(false); setAdAmount(""); setAdNote("");
    void load(); onChanged?.();
  }

  const outstanding =
    scis.filter((s) => s.status !== "paid").reduce((sum, s) => sum + s.total_amount, 0) +
    rents.filter((r) => r.status !== "paid").reduce((sum, r) => sum + r.amount + r.vat_amount, 0);

  const ownerBadge = !unit?.landlord_id
    ? <Badge variant="outline">Unassigned</Badge>
    : unit.landlord_claimed_at
      ? <Badge variant="secondary">Claimed</Badge>
      : <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400">Pending claim</Badge>;

  const tenantBadge = !lease?.tenant_id
    ? <Badge variant="outline">No tenant</Badge>
    : lease.tenant_claimed_at
      ? <Badge variant="secondary">Claimed</Badge>
      : <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400">Pending claim</Badge>;

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="w-full sm:max-w-xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{unit ? `Unit ${unit.unit_number}` : "Unit"}</SheetTitle>
            <SheetDescription>{unit?.buildings?.name ?? ""}</SheetDescription>
          </SheetHeader>

          {loading || !unit ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" /> Loading…
            </div>
          ) : (
            <div className="space-y-6 py-4">
              {/* UNIT */}
              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Unit</h3>
                {(!unit.area_sqm || Number(unit.area_sqm) === 0) && (
                  <Alert variant="default" className="border-amber-500/60">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    <AlertTitle>Area is empty</AlertTitle>
                    <AlertDescription>Excluded from service charges and vote weighting.</AlertDescription>
                  </Alert>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Area (m²)</Label>
                    <Input type="number" step="0.01" min="0" value={area} onChange={(e) => setArea(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Unit mode</Label>
                    <Select value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">— Not set —</SelectItem>
                        <SelectItem value="investment">Investment</SelectItem>
                        <SelectItem value="residential">Residential</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button size="sm" onClick={() => void saveUnit()} disabled={savingUnit}>
                  <Save className="mr-1.5 h-3.5 w-3.5" /> {savingUnit ? "Saving…" : "Save unit"}
                </Button>
              </section>

              <Separator />

              {/* OWNER */}
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Owner</h3>
                  {ownerBadge}
                </div>
                {unit.landlord_id && unit.landlord_claimed_at ? (
                  <div className="text-sm">
                    <p className="font-medium">{unit.landlord_profile?.full_name ?? "—"}</p>
                    {unit.landlord_profile?.phone && <p className="text-xs text-muted-foreground">{unit.landlord_profile.phone}</p>}
                  </div>
                ) : unit.landlord_id ? (
                  <div className="space-y-2">
                    <p className="text-sm">{unit.landlord_profile?.full_name ?? "(name pending)"}</p>
                    <Button size="sm" variant="outline" disabled={resending === "landlord"} onClick={() => void handleResend("landlord")}>
                      {resending === "landlord" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Mail className="mr-1.5 h-3.5 w-3.5" />}
                      Resend invite
                    </Button>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => setInviteRole("landlord")}>
                    <Mail className="mr-1.5 h-3.5 w-3.5" /> Invite owner
                  </Button>
                )}
              </section>

              <Separator />

              {/* TENANT & LEASE */}
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tenant & lease</h3>
                  {tenantBadge}
                </div>
                {lease ? (
                  <div className="space-y-1 text-sm">
                    <p className="font-medium">{lease.tenant_profile?.full_name ?? (lease.tenant_id ? "(name pending)" : "—")}</p>
                    {lease.tenant_profile?.phone && <p className="text-xs text-muted-foreground">{lease.tenant_profile.phone}</p>}
                    <p className="text-xs text-muted-foreground">
                      {lease.start_date} → {lease.end_date} · {formatBHD(Number(lease.monthly_rent))}/mo
                    </p>
                    {lease.moj_registration_ref && <p className="text-xs">MOJ: <span className="font-mono">{lease.moj_registration_ref}</span></p>}
                    {lease.document_path && <p className="text-xs text-muted-foreground">Contract on file</p>}
                    {!lease.tenant_id && (
                      <Button size="sm" variant="outline" className="mt-2" onClick={() => setInviteRole("tenant")}>
                        <Mail className="mr-1.5 h-3.5 w-3.5" /> Invite tenant
                      </Button>
                    )}
                    {lease.tenant_id && !lease.tenant_claimed_at && (
                      <Button size="sm" variant="outline" className="mt-2" disabled={resending === "tenant"} onClick={() => void handleResend("tenant")}>
                        {resending === "tenant" ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Mail className="mr-1.5 h-3.5 w-3.5" />}
                        Resend invite
                      </Button>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No lease on file.</p>
                )}
              </section>

              <Separator />

              {/* FINANCIALS */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Financials</h3>
                  <span className="text-sm">Outstanding · <strong>{formatBHD(outstanding)}</strong></span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setObOpen(true)}>
                    <Wallet className="mr-1.5 h-3.5 w-3.5" /> Add opening balance
                  </Button>
                  <Button size="sm" variant="outline" disabled={!lease} onClick={() => setAdOpen(true)}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" /> Issue ad-hoc invoice
                  </Button>
                </div>

                {scis.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">Service charges</p>
                    {scis.map((s) => (
                      <div key={s.id} className="flex items-center justify-between rounded-md border p-2 text-xs">
                        <div>
                          {s.is_opening_balance ? (
                            <Badge variant="outline" className="mr-2 border-amber-500 text-amber-700">Opening balance</Badge>
                          ) : (
                            <span className="text-muted-foreground">{s.period_start}</span>
                          )}
                          <span className="ml-1">due {s.due_date}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span>{formatBHD(s.total_amount)}</span>
                          <Badge variant={s.status === "paid" ? "secondary" : s.status === "submitted" ? "default" : s.status === "overdue" ? "destructive" : "outline"}>{s.status}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {rents.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">Rent invoices</p>
                    {rents.map((r) => (
                      <div key={r.id} className="flex items-center justify-between rounded-md border p-2 text-xs">
                        <div className="font-mono">{r.reference_code}</div>
                        <div className="flex items-center gap-2">
                          <span>{r.due_date}</span>
                          <span>{formatBHD(r.amount + r.vat_amount)}</span>
                          <Badge variant={r.status === "paid" ? "secondary" : r.status === "submitted" ? "default" : r.status === "overdue" ? "destructive" : "outline"}>{r.status}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {scis.length === 0 && rents.length === 0 && (
                  <p className="text-xs text-muted-foreground">No invoices yet.</p>
                )}
              </section>

              <Separator />

              {/* ACTIVITY */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
                  <Wrench className="h-3.5 w-3.5" /> Activity
                </h3>
                <ActivityList propertyId={unit.id} />
              </section>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {inviteRole && unit && (
        <InviteOwnerDialog
          role={inviteRole}
          propertyId={unit.id}
          unitLabel={`${unit.unit_number} · ${unit.buildings?.name ?? ""}`}
          open={!!inviteRole}
          onOpenChange={(o) => { if (!o) { setInviteRole(null); void load(); onChanged?.(); } }}
        />
      )}

      <Dialog open={obOpen} onOpenChange={setObOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Opening balance</DialogTitle>
            <DialogDescription>Carry-forward amount from prior management. Cannot be negative.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Amount (BHD)</Label>
            <Input type="number" step="0.001" min="0" value={obAmount} onChange={(e) => setObAmount(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setObOpen(false)}>Cancel</Button>
            <Button onClick={() => void addOpeningBalance()}><Receipt className="mr-1.5 h-3.5 w-3.5" /> Record</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={adOpen} onOpenChange={setAdOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ad-hoc rent invoice</DialogTitle>
            <DialogDescription>One-off charge against this unit's active lease.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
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
            <Button variant="ghost" onClick={() => setAdOpen(false)}>Cancel</Button>
            <Button onClick={() => void createAdhoc()}><FileText className="mr-1.5 h-3.5 w-3.5" /> Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function ActivityList({ propertyId }: { propertyId: string }) {
  const [tickets, setTickets] = useState<Array<{ id: string; title: string; status: string; created_at: string }>>([]);
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from("maintenance_tickets")
        .select("id, title, status, created_at")
        .eq("property_id", propertyId)
        .neq("status", "resolved")
        .order("created_at", { ascending: false })
        .limit(10);
      if (!cancelled) setTickets((data ?? []) as typeof tickets);
    })();
    return () => { cancelled = true; };
  }, [propertyId]);

  if (tickets.length === 0) return <p className="text-xs text-muted-foreground">No open tickets.</p>;
  return (
    <ul className="space-y-1.5">
      {tickets.map((t) => (
        <li key={t.id} className="flex items-center justify-between rounded-md border p-2 text-xs">
          <span className="truncate pr-2">{t.title}</span>
          <Badge variant="outline">{t.status}</Badge>
        </li>
      ))}
    </ul>
  );
}
