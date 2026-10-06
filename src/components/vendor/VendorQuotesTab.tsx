import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { FileText } from "lucide-react";
import { formatBHD, bhd, normalizeCommissionRate, VAT_RATE } from "@/lib/currency";
import { toast } from "sonner";
import { OrderChat } from "@/components/marketplace/OrderChat";
import { downloadCommissionInvoicePdf } from "@/lib/invoice";

type Order = {
  id: string;
  amount: number;
  quoted_amount: number | null;
  vat_amount: number;
  commission_amount: number;
  status: string;
  tap_charge_id: string | null;
  created_at: string;
  scheduled_at: string | null;
  description: string | null;
  photo_path: string | null;
  rejection_reason: string | null;
  service_invoice_no: string | null;
  commission_invoice_no: string | null;
  paid_at: string | null;
  tenant_id: string;
  tenant_name?: string;
  internal_ref?: string;
};

type VendorRow = { id: string; company_name: string; cr_number: string | null; commission_rate: number; custom_commission_rate: number | null };

export function VendorQuotesTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [vendor, setVendor] = useState<VendorRow | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [openChatId, setOpenChatId] = useState<string | null>(null);

  const vendorCommission = normalizeCommissionRate(vendor?.custom_commission_rate ?? vendor?.commission_rate ?? 0.15);

  const [rejectFor, setRejectFor] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const [quoteFor, setQuoteFor] = useState<Order | null>(null);
  const [serviceAmt, setServiceAmt] = useState("");
  const [vatAmt, setVatAmt] = useState("");

  function openQuote(o: Order) {
    const base = Number(o.quoted_amount ?? o.amount);
    setQuoteFor(o);
    setServiceAmt(String(base.toFixed(3)));
    setVatAmt(bhd(base * VAT_RATE).toFixed(3));
  }

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data: row } = await supabase
      .from("vendors").select("id,company_name,cr_number,vendor_private(commission_rate,custom_commission_rate)").eq("profile_id", user.id).maybeSingle();
    if (!row) { setOrders([]); setVendor(null); setLoading(false); return; }
    const priv = (row.vendor_private ?? null) as { commission_rate: number; custom_commission_rate: number | null } | null;
    const v: VendorRow = { id: row.id, company_name: row.company_name, cr_number: row.cr_number, commission_rate: Number(priv?.commission_rate ?? 15), custom_commission_rate: priv?.custom_commission_rate ?? null };
    setVendor(v);
    const { data: rows } = await supabase
      .from("marketplace_orders")
      .select("id,amount,quoted_amount,vat_amount,commission_amount,status,tap_charge_id,created_at,scheduled_at,description,photo_path,rejection_reason,service_invoice_no,commission_invoice_no,paid_at,tenant_id")
      .eq("vendor_id", v.id)
      .order("created_at", { ascending: false });
    const ids = Array.from(new Set((rows ?? []).map((r) => r.tenant_id)));
    const [{ data: profs }, { data: leases }] = await Promise.all([
      ids.length
        ? supabase.from("profiles").select("id,full_name").in("id", ids)
        : Promise.resolve({ data: [] as Array<{ id: string; full_name: string }> }),
      ids.length
        ? supabase.from("leases").select("tenant_id, properties(unit_number, buildings(name))").in("tenant_id", ids)
        : Promise.resolve({ data: [] as Array<{ tenant_id: string; properties: { unit_number: string; buildings: { name: string } | null } | null }> }),
    ]);
    const nameMap = new Map((profs ?? []).map((p) => [p.id, p.full_name]));
    const refMap = new Map<string, string>();
    for (const l of (leases ?? []) as Array<{ tenant_id: string; properties: { unit_number: string; buildings: { name: string } | null } | null }>) {
      const b = l.properties?.buildings?.name ?? "—";
      const u = l.properties?.unit_number ?? "—";
      if (!refMap.has(l.tenant_id)) refMap.set(l.tenant_id, `${b} · Unit ${u}`);
    }
    const mapped: Order[] = (rows ?? []).map((r) => ({
      id: r.id,
      amount: Number(r.amount),
      quoted_amount: r.quoted_amount == null ? null : Number(r.quoted_amount),
      vat_amount: Number(r.vat_amount),
      commission_amount: Number(r.commission_amount),
      status: r.status,
      tap_charge_id: r.tap_charge_id,
      created_at: r.created_at,
      scheduled_at: r.scheduled_at,
      description: r.description,
      photo_path: r.photo_path,
      rejection_reason: r.rejection_reason,
      service_invoice_no: r.service_invoice_no,
      commission_invoice_no: r.commission_invoice_no,
      paid_at: r.paid_at,
      tenant_id: r.tenant_id,
      tenant_name: nameMap.get(r.tenant_id),
      internal_ref: refMap.get(r.tenant_id),
    }));
    setOrders(mapped);
    const urls: Record<string, string> = {};
    for (const o of mapped) {
      if (o.photo_path) {
        const { data } = await supabase.storage.from("dwel-vault").createSignedUrl(o.photo_path, 3600);
        if (data?.signedUrl) urls[o.id] = data.signedUrl;
      }
    }
    setPhotoUrls(urls);
    setLoading(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  const pending = orders.filter((o) => o.status === "pending");
  const quoted = orders.filter((o) => o.status === "quoted");
  const paid = orders.filter((o) => o.status === "paid" || o.status === "completed");

  async function submitReject() {
    if (!rejectFor) return;
    const reason = rejectReason.trim();
    if (reason.length < 3) { toast.error(t("vendor.reasonRequired")); return; }
    setActingId(rejectFor.id);
    const { error } = await supabase.from("marketplace_orders")
      .update({ status: "rejected", rejection_reason: reason })
      .eq("id", rejectFor.id);
    setActingId(null);
    if (error) return toast.error(error.message);
    toast.success(t("vendor.status_rejected"));
    setRejectFor(null); setRejectReason("");
    void load();
  }

  async function submitQuote() {
    if (!quoteFor) return;
    const svc = Number(serviceAmt);
    const vat = Number(vatAmt);
    if (!isFinite(svc) || svc <= 0) { toast.error(t("vendor.priceRequired")); return; }
    if (!isFinite(vat) || vat < 0) { toast.error(t("vendor.vatInvalid")); return; }
    const total = bhd(svc + vat);
    const commission = bhd(svc * vendorCommission);
    setActingId(quoteFor.id);
    const { error } = await supabase.from("marketplace_orders").update({
      status: "quoted",
      amount: bhd(svc),
      vat_amount: bhd(vat),
      quoted_amount: total,
      commission_amount: commission,
      quote_sent_at: new Date().toISOString(),
    }).eq("id", quoteFor.id);
    setActingId(null);
    if (error) return toast.error(error.message);
    toast.success(t("vendor.quoteSent", { total: formatBHD(total) }));
    setQuoteFor(null); setServiceAmt(""); setVatAmt("");
    void load();
  }

  async function markCompleted(o: Order) {
    setActingId(o.id);
    const { error } = await supabase.from("marketplace_orders").update({ status: "completed" }).eq("id", o.id);
    setActingId(null);
    if (error) return toast.error(error.message);
    toast.success(t("vendor.status_completed"));
    void load();
  }

  function downloadCommission(o: Order) {
    if (!vendor || !o.commission_invoice_no) return;
    downloadCommissionInvoicePdf({
      invoiceNo: o.commission_invoice_no,
      issuedAt: o.paid_at,
      vendorName: vendor.company_name,
      vendorCr: vendor.cr_number,
      internalRef: o.internal_ref ?? `Tenant ${o.tenant_id.slice(0, 8)}`,
      serviceLabel: o.description || "Lifestyle service",
      gross: Number(o.quoted_amount ?? o.amount),
      commissionRate: vendorCommission,
      commission: o.commission_amount,
    });
  }

  const liveService = bhd(Number(serviceAmt) || 0);
  const liveTotal = bhd(liveService + (Number(vatAmt) || 0));
  const liveCommission = bhd(liveService * vendorCommission);
  const liveNet = bhd(liveTotal - liveCommission);

  return (
    <>
      <Tabs defaultValue="pending">
        <TabsList>
          <TabsTrigger value="pending">{t("vendor.pendingQuotes")} ({pending.length})</TabsTrigger>
          <TabsTrigger value="quoted">{t("vendor.awaitingPayment")} ({quoted.length})</TabsTrigger>
          <TabsTrigger value="paid">{t("vendor.paidOrders")} ({paid.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4 space-y-3">
          {loading && <p className="text-sm text-muted-foreground">{t("common.loading")}</p>}
          {!loading && pending.length === 0 && <EmptyMsg text={t("vendor.noPending")} />}
          {pending.map((o) => (
            <Card key={o.id}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{o.tenant_name ?? "—"}</CardTitle>
                {o.scheduled_at && <p className="text-xs text-muted-foreground">{new Date(o.scheduled_at).toLocaleString()}</p>}
              </CardHeader>
              <CardContent className="space-y-3">
                {o.description && <p className="text-sm">{o.description}</p>}
                {photoUrls[o.id] && (
                  <a href={photoUrls[o.id]} target="_blank" rel="noreferrer">
                    <img src={photoUrls[o.id]} alt="" className="max-h-40 rounded border" />
                  </a>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={actingId === o.id} onClick={() => openQuote(o)}>
                    {t("vendor.sendQuote")}
                  </Button>
                  <Button size="sm" variant="outline" disabled={actingId === o.id} onClick={() => setRejectFor(o)}>
                    {t("vendor.rejectBooking")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="quoted" className="mt-4 space-y-3">
          {quoted.length === 0 && <EmptyMsg text={t("vendor.noAwaiting")} />}
          {quoted.map((o) => {
            const isOpen = openChatId === o.id;
            const total = Number(o.quoted_amount ?? 0);
            const net = bhd(total - o.commission_amount);
            return (
              <Card key={o.id}>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <div>
                    <CardTitle className="text-base">{o.tenant_name ?? "—"}</CardTitle>
                    {o.scheduled_at && <p className="text-xs text-muted-foreground">{new Date(o.scheduled_at).toLocaleString()}</p>}
                  </div>
                  <Badge variant="outline">{t("orderStatus.quoted")}</Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  {o.description && <p className="text-sm">{o.description}</p>}
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div><p className="text-muted-foreground">{t("vendor.servicePrice")}</p><p className="font-medium">{formatBHD(Number(o.amount))}</p></div>
                    <div><p className="text-muted-foreground">{t("vendor.vat")}</p><p className="font-medium">{formatBHD(Number(o.vat_amount))}</p></div>
                    <div><p className="text-muted-foreground">{t("vendor.totalQuoted")}</p><p className="font-medium">{formatBHD(total)}</p></div>
                  </div>
                  <p className="text-xs text-muted-foreground">{t("vendor.netAfterCommission")}: {formatBHD(net)}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => openQuote(o)}>
                      {t("vendor.reviseQuote")}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setOpenChatId(isOpen ? null : o.id)}>
                      {isOpen ? t("chat.hide") : t("chat.open")}
                    </Button>
                  </div>
                  {isOpen && <OrderChat orderId={o.id} counterpartyName={o.tenant_name} />}
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>

        <TabsContent value="paid" className="mt-4 space-y-3">
          {paid.length === 0 && <EmptyMsg text={t("vendor.noPaid")} />}
          {paid.map((o) => {
            const gross = Number(o.quoted_amount ?? o.amount);
            const isOpen = openChatId === o.id;
            const net = bhd(gross - o.commission_amount);
            return (
              <Card key={o.id}>
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <div>
                    <CardTitle className="text-base">{o.tenant_name ?? "—"}</CardTitle>
                    <p className="text-xs text-muted-foreground">{o.internal_ref ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">{o.service_invoice_no} · {o.commission_invoice_no}</p>
                  </div>
                  <Badge>{t(`orderStatus.${o.status}`)}</Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div><p className="text-muted-foreground">{t("vendor.gross")}</p><p className="font-medium">{formatBHD(gross)}</p></div>
                    <div><p className="text-muted-foreground">{t("vendor.commission")}</p><p className="font-medium">-{formatBHD(o.commission_amount)}</p></div>
                    <div><p className="text-muted-foreground">{t("vendor.net")}</p><p className="font-medium">{formatBHD(net)}</p></div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {o.status === "paid" && (
                      <Button size="sm" variant="outline" disabled={actingId === o.id} onClick={() => void markCompleted(o)}>
                        {t("vendor.markCompleted")}
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => downloadCommission(o)}>
                      <FileText className="mr-1 h-3.5 w-3.5" />{t("vendor.downloadCommissionInvoice")}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setOpenChatId(isOpen ? null : o.id)}>
                      {isOpen ? t("chat.hide") : t("chat.open")}
                    </Button>
                  </div>
                  {isOpen && <OrderChat orderId={o.id} counterpartyName={o.tenant_name} />}
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>
      </Tabs>

      <Dialog open={!!rejectFor} onOpenChange={(o) => !o && (setRejectFor(null), setRejectReason(""))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("vendor.rejectTitle")}</DialogTitle>
            <DialogDescription>{t("vendor.rejectDesc")}</DialogDescription>
          </DialogHeader>
          <Textarea rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)}
            placeholder={t("vendor.rejectPlaceholder")} maxLength={500} />
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRejectFor(null); setRejectReason(""); }}>{t("common.cancel")}</Button>
            <Button variant="destructive" disabled={!!actingId} onClick={() => void submitReject()}>{t("vendor.rejectBooking")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!quoteFor} onOpenChange={(o) => !o && (setQuoteFor(null), setServiceAmt(""), setVatAmt(""))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("vendor.sendQuoteTitle")}</DialogTitle>
            <DialogDescription>{t("vendor.sendQuoteDescSplit")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">{t("vendor.servicePrice")} (BHD)</Label>
                <Input type="number" step="0.001" min="0" value={serviceAmt}
                  onChange={(e) => {
                    setServiceAmt(e.target.value);
                    const n = Number(e.target.value);
                    if (isFinite(n)) setVatAmt(bhd(n * VAT_RATE).toFixed(3));
                  }} />
              </div>
              <div>
                <Label className="text-xs">{t("vendor.vat")} (BHD)</Label>
                <Input type="number" step="0.001" min="0" value={vatAmt}
                  onChange={(e) => setVatAmt(e.target.value)} />
                <p className="mt-1 text-[10px] text-muted-foreground">{t("vendor.vatHint")}</p>
              </div>
            </div>
            <div className="rounded border p-3 text-xs space-y-1">
              <div className="flex justify-between"><span>{t("vendor.totalQuoted")}</span><span className="font-medium">{formatBHD(liveTotal)}</span></div>
              <div className="flex justify-between text-muted-foreground"><span>{t("vendor.commission")} ({(vendorCommission * 100).toFixed(1)}%)</span><span>-{formatBHD(liveCommission)}</span></div>
              <div className="flex justify-between border-t pt-1"><span>{t("vendor.netAfterCommission")}</span><span className="font-medium">{formatBHD(liveNet)}</span></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setQuoteFor(null); setServiceAmt(""); setVatAmt(""); }}>{t("common.cancel")}</Button>
            <Button disabled={!!actingId} onClick={() => void submitQuote()}>{t("vendor.sendQuote")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function EmptyMsg({ text }: { text: string }) {
  return <Card><CardContent className="p-6 text-sm text-muted-foreground">{text}</CardContent></Card>;
}
