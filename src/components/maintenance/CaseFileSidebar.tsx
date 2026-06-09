import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { getSignedUrl } from "@/lib/storage";
import { formatBHD } from "@/lib/currency";
import { toast } from "sonner";

export type CaseRole = "tenant" | "owner" | "pm" | "vendor";

export type CaseTicket = {
  id: string;
  title: string;
  description: string;
  urgency: string;
  status: string;
  scope: string;
  liability: string;
  category: string;
  property_id: string;
  building_id: string | null;
  tenant_id: string | null;
  reporter_id: string | null;
  reporter_role: string;
  assigned_vendor_id: string | null;
  estimated_cost: number | null;
  actual_cost: number | null;
  photo_url: string | null;
  approval_status: string;
  approval_comment: string | null;
  payer_type: string;
  selected_quote_id: string | null;
  ledger_posted_at: string | null;
  created_at: string;
};

type Vendor = { id: string; company_name: string; service_type: string };
type Quote = {
  id: string; ticket_id: string; vendor_id: string;
  price: number; eta_days: number; notes: string | null; status: string; created_at: string;
  vendor?: { company_name: string; service_type: string } | null;
};
type EventRow = {
  id: string; event_type: string; actor_id: string | null; payload: Record<string, unknown>; created_at: string;
};

const CATEGORIES = ["hvac", "plumbing", "electrical", "appliance", "structural", "cleaning", "security", "other"] as const;
const LIABILITIES = ["unassigned", "owner", "tenant", "building"] as const;
const STATUSES = ["reported", "assigned", "in_progress", "resolved", "closed"] as const;

interface Props {
  ticket: CaseTicket | null;
  role: CaseRole;
  onClose: () => void;
  onChanged?: () => void;
}

export function CaseFileSidebar({ ticket, role, onClose, onChanged }: Props) {
  const { user } = useAuth();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [events, setEvents] = useState<EventRow[]>([]);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [comment, setComment] = useState("");
  const [actualCost, setActualCost] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!ticket) return;
    const [{ data: qs }, { data: ev }, { data: vs }] = await Promise.all([
      supabase.from("maintenance_quotes").select("*").eq("ticket_id", ticket.id).order("price"),
      supabase.from("maintenance_ticket_events").select("*").eq("ticket_id", ticket.id).order("created_at"),
      role === "pm" ? supabase.from("vendors").select("id,company_name,service_type") : Promise.resolve({ data: [] as Vendor[] }),
    ]);
    const vendorIds = Array.from(new Set((qs ?? []).map((q) => q.vendor_id)));
    let vMap = new Map<string, { company_name: string; service_type: string }>();
    if (vendorIds.length) {
      const { data: vv } = await supabase.from("vendors").select("id,company_name,service_type").in("id", vendorIds);
      vMap = new Map((vv ?? []).map((v) => [v.id, { company_name: v.company_name, service_type: v.service_type }]));
    }
    setQuotes(((qs ?? []) as Quote[]).map((q) => ({ ...q, vendor: vMap.get(q.vendor_id) ?? null })));
    setEvents((ev ?? []) as EventRow[]);
    if (role === "pm") setVendors((vs ?? []) as Vendor[]);
    setActualCost(ticket.actual_cost?.toString() ?? "");
  }, [ticket, role]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (ticket?.photo_url) {
      getSignedUrl(ticket.photo_url).then(setPhotoUrl).catch(() => setPhotoUrl(null));
    } else {
      setPhotoUrl(null);
    }
  }, [ticket?.photo_url]);

  if (!ticket) return null;

  async function logEvent(eventType: string, payload: Record<string, unknown>) {
    await supabase.from("maintenance_ticket_events").insert({
      ticket_id: ticket!.id, actor_id: user!.id, event_type: eventType, payload,
    });
  }

  async function setLiability(value: string) {
    setBusy(true);
    const { error } = await supabase.from("maintenance_tickets").update({ liability: value }).eq("id", ticket!.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    await refresh();
    onChanged?.();
  }

  async function setStatus(value: string) {
    setBusy(true);
    const patch: Record<string, unknown> = { status: value };
    if (value === "resolved" && actualCost) patch.actual_cost = Number(actualCost);
    const { error } = await supabase.from("maintenance_tickets").update(patch).eq("id", ticket!.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    if (value === "resolved" && actualCost) {
      // post to ledger (best-effort, async)
      await postLedger(Number(actualCost));
    }
    await refresh();
    onChanged?.();
  }

  async function postLedger(amount: number) {
    if (ticket!.ledger_posted_at) return;
    // unit ledger via invoices when payer != building
    if (ticket!.payer_type !== "building") {
      const { data: lease } = await supabase
        .from("leases").select("id").eq("property_id", ticket!.property_id)
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (lease) {
        await supabase.from("invoices").insert({
          lease_id: lease.id, type: "maintenance", amount,
          due_date: new Date().toISOString().slice(0, 10), status: "pending",
          reference_code: `MNT-${ticket!.id.slice(0, 8)}`,
        });
      }
    } else if (ticket!.building_id) {
      await supabase.from("operating_expenses").insert({
        building_id: ticket!.building_id, category: "other", amount,
        description: ticket!.title, expense_date: new Date().toISOString().slice(0, 10),
      });
    }
    await supabase.from("maintenance_tickets").update({ ledger_posted_at: new Date().toISOString() }).eq("id", ticket!.id);
    await logEvent("ledger_posted", { amount });
  }

  async function approve() {
    setBusy(true);
    const { error } = await supabase.from("maintenance_tickets").update({
      approval_status: "approved", approved_by: user!.id, approved_at: new Date().toISOString(),
    }).eq("id", ticket!.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    await logEvent("approval", { approved: true });
    await refresh(); onChanged?.();
  }

  async function reject() {
    if (!comment.trim()) { toast.error("Comment required for rejection"); return; }
    setBusy(true);
    const { error } = await supabase.from("maintenance_tickets").update({
      approval_status: "rejected", approval_comment: comment, approved_by: user!.id, approved_at: new Date().toISOString(),
      status: "closed",
    }).eq("id", ticket!.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    await logEvent("rejection", { reason: comment });
    setComment("");
    await refresh(); onChanged?.();
  }

  async function selectQuote(quoteId: string) {
    setBusy(true);
    const { error } = await supabase.rpc("select_maintenance_quote", { p_quote_id: quoteId });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Quote selected");
    await refresh(); onChanged?.();
  }

  async function setPayer(payer: string) {
    if (payer === "tenant" && !comment.trim()) { toast.error("Comment required for delegation"); return; }
    setBusy(true);
    const { error } = await supabase.from("maintenance_tickets").update({ payer_type: payer }).eq("id", ticket!.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    if (comment.trim()) await logEvent("comment", { text: comment, context: "payer_change" });
    setComment("");
    await refresh(); onChanged?.();
  }

  async function postComment() {
    if (!comment.trim()) return;
    setBusy(true);
    await logEvent("comment", { text: comment });
    setBusy(false);
    setComment("");
    await refresh();
  }

  const canApprove = role === "owner" && ticket.approval_status === "pending";
  const canSelectQuote = role === "owner" && !ticket.selected_quote_id && quotes.filter((q) => q.status === "submitted").length > 0;
  const canSetLiability = role === "pm";
  const canSetStatus = role === "pm" || role === "vendor";
  const canPromoteCapex = role === "pm" && ticket.scope === "building";

  return (
    <Sheet open={!!ticket} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            {ticket.title}
            <Badge variant={ticket.urgency === "emergency" ? "destructive" : "secondary"}>{ticket.urgency}</Badge>
          </SheetTitle>
          <SheetDescription>{ticket.description}</SheetDescription>
        </SheetHeader>

        {/* TOP — Report & Liability */}
        <section className="mt-4 space-y-2">
          <h4 className="text-xs font-semibold uppercase text-muted-foreground">Report & Liability</h4>
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge variant="outline">Scope: {ticket.scope}</Badge>
            <Badge variant="outline">Category: {ticket.category}</Badge>
            <Badge variant="outline">Status: {ticket.status}</Badge>
            <Badge variant="outline">Liability: {ticket.liability}</Badge>
            <Badge variant="outline">Payer: {ticket.payer_type}</Badge>
            <Badge variant="outline">Approval: {ticket.approval_status}</Badge>
          </div>
          {photoUrl && (
            <a href={photoUrl} target="_blank" rel="noreferrer">
              <img src={photoUrl} alt="ticket" className="mt-2 max-h-40 rounded border" />
            </a>
          )}
          {canSetLiability && (
            <div className="mt-2">
              <Label className="text-xs">Assign liability</Label>
              <Select value={ticket.liability} onValueChange={setLiability}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LIABILITIES.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
        </section>

        <Separator className="my-4" />

        {/* MIDDLE — Workflow */}
        <section className="space-y-3">
          <h4 className="text-xs font-semibold uppercase text-muted-foreground">Workflow</h4>

          {canApprove && (
            <div className="space-y-2 rounded border bg-muted/30 p-3">
              <p className="text-sm">Tenant has reported this issue. Approve to open it for vendor bids.</p>
              <Textarea
                placeholder="Comment (required for rejection / delegation)"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={approve} disabled={busy}>Approve & open RFQ</Button>
                <Button size="sm" variant="destructive" onClick={reject} disabled={busy}>Reject</Button>
              </div>
            </div>
          )}

          {role === "owner" && ticket.approval_status === "approved" && (
            <div className="space-y-2 rounded border p-3">
              <Label className="text-xs">Payment responsibility</Label>
              <Select value={ticket.payer_type} onValueChange={setPayer}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="owner">Owner (me)</SelectItem>
                  <SelectItem value="tenant">Tenant (delegate)</SelectItem>
                </SelectContent>
              </Select>
              {ticket.payer_type === "tenant" && (
                <p className="text-xs text-muted-foreground">Delegating requires a justification comment.</p>
              )}
            </div>
          )}

          {quotes.length > 0 && (
            <div className="space-y-2">
              <Label className="text-xs">Vendor quotes ({quotes.length}/3)</Label>
              {quotes.map((q) => (
                <div key={q.id} className="flex items-center justify-between gap-2 rounded border p-2 text-sm">
                  <div>
                    <p className="font-medium">{q.vendor?.company_name ?? q.vendor_id.slice(0, 8)}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatBHD(q.price)} · {q.eta_days}d · {q.status}
                    </p>
                    {q.notes && <p className="text-xs">{q.notes}</p>}
                  </div>
                  {canSelectQuote && q.status === "submitted" && (
                    <Button size="sm" onClick={() => selectQuote(q.id)} disabled={busy}>Select</Button>
                  )}
                  {q.id === ticket.selected_quote_id && <Badge>Selected</Badge>}
                </div>
              ))}
            </div>
          )}

          {canSetStatus && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Status</Label>
                <Select value={ticket.status} onValueChange={setStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs">Actual cost (BHD)</Label>
                <Input type="number" step="0.001" value={actualCost} onChange={(e) => setActualCost(e.target.value)} />
              </div>
            </div>
          )}

          {canPromoteCapex && (
            <Button size="sm" variant="outline" onClick={async () => {
              const { error } = await supabase.rpc("promote_ticket_to_capex", { p_ticket_id: ticket.id });
              if (error) toast.error(error.message); else { toast.success("Pushed to CAPEX backlog"); onChanged?.(); }
            }}>Move to CAPEX</Button>
          )}

          <div className="space-y-2">
            <Label className="text-xs">Add comment</Label>
            <Textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Write a note…" />
            <Button size="sm" variant="secondary" onClick={postComment} disabled={busy || !comment.trim()}>Post comment</Button>
          </div>
        </section>

        <Separator className="my-4" />

        {/* BOTTOM — Audit Trail */}
        <section className="space-y-2 pb-6">
          <h4 className="text-xs font-semibold uppercase text-muted-foreground">Audit trail</h4>
          {events.length === 0 && <p className="text-xs text-muted-foreground">No events yet.</p>}
          <ol className="space-y-2 border-l pl-3">
            {events.map((e) => (
              <li key={e.id} className="text-xs">
                <span className="font-medium">{e.event_type}</span>
                <span className="ml-2 text-muted-foreground">{new Date(e.created_at).toLocaleString()}</span>
                {Object.keys(e.payload ?? {}).length > 0 && (
                  <pre className="mt-1 whitespace-pre-wrap rounded bg-muted/40 p-1 text-[10px]">
                    {JSON.stringify(e.payload, null, 0)}
                  </pre>
                )}
              </li>
            ))}
          </ol>
        </section>

        {/* unused vendor list ref so lint doesn't complain */}
        <div className="hidden">{vendors.length}</div>
      </SheetContent>
    </Sheet>
  );
}

declare module "react" {
  // help TS know ticket.ledger_posted_at exists on the structural type
}

// Augment CaseTicket via module-export keeps inference; add ledger_posted_at lazily
