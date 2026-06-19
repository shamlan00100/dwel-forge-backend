import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Sparkles, Car, Dog, Wrench, FileText } from "lucide-react";
import { formatBHD, bhd, normalizeCommissionRate, VAT_RATE } from "@/lib/currency";
import { toast } from "sonner";
import { OrderChat } from "@/components/marketplace/OrderChat";
import { generateInvoiceNumbers, downloadServiceInvoicePdf } from "@/lib/invoice";

type LifestyleServiceType = "cleaning" | "car_wash" | "pet_care" | "maintenance";

type Vendor = {
  id: string;
  company_name: string;
  service_type: LifestyleServiceType;
  commission_rate: number;
  custom_commission_rate: number | null;
  coverage_scope: "national" | "areas";
  coverage_areas: string[];
  cr_number: string | null;
};

const LIFESTYLE_TYPES: ReadonlyArray<LifestyleServiceType> = ["cleaning", "car_wash", "pet_care", "maintenance"];
const ICONS: Record<LifestyleServiceType, typeof Sparkles> = { cleaning: Sparkles, car_wash: Car, pet_care: Dog, maintenance: Wrench };
const BASE_PRICE: Record<LifestyleServiceType, number> = {
  cleaning: 12.000, car_wash: 6.500, pet_care: 9.000, maintenance: 18.000,
};

type Order = {
  id: string;
  vendor_id: string;
  amount: number;
  vat_amount: number;
  quoted_amount: number | null;
  commission_amount: number;
  status: string;
  scheduled_at: string | null;
  description: string | null;
  rejection_reason: string | null;
  service_invoice_no: string | null;
  paid_at: string | null;
  created_at: string;
};

export function LifestyleTab() {
  const { t } = useTranslation();
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const [active, setActive] = useState<Vendor | null>(null);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [notes, setNotes] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [openChatId, setOpenChatId] = useState<string | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);

  const { data: tenantArea } = useQuery<string | null>({
    queryKey: ["tenant-area", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase
        .from("leases").select("properties(buildings(area))")
        .eq("tenant_id", user.id).limit(1).maybeSingle();
      const rel = (data ?? null) as { properties?: { buildings?: { area?: string | null } | null } | null } | null;
      return rel?.properties?.buildings?.area ?? null;
    },
  });

  const { data: vendors = [] } = useQuery<Vendor[]>({
    queryKey: ["marketplace-vendors", tenantArea],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("vendors")
        .select("id, company_name, service_type, commission_rate, custom_commission_rate, coverage_scope, coverage_areas, cr_number");
      if (error) throw error;
      const all = (data ?? []) as Vendor[];
      const lifestyleOnly = all.filter((v) => (LIFESTYLE_TYPES as readonly string[]).includes(v.service_type));
      if (!tenantArea) return lifestyleOnly.filter((v) => v.coverage_scope === "national");
      return lifestyleOnly.filter((v) => v.coverage_scope === "national" || v.coverage_areas.includes(tenantArea));
    },
  });

  const { data: myOrders = [] } = useQuery<Order[]>({
    queryKey: ["tenant-orders", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("marketplace_orders")
        .select("id, vendor_id, amount, vat_amount, quoted_amount, commission_amount, status, scheduled_at, description, rejection_reason, service_invoice_no, paid_at, created_at")
        .eq("tenant_id", user!.id)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data ?? []) as Order[];
    },
  });

  function reset() { setActive(null); setDate(""); setTime(""); setNotes(""); setPhoto(null); }

  async function submit() {
    if (!user || !active) return;
    if (!date || !time) { toast.error(t("tenant.bookingScheduleRequired")); return; }
    const scheduled = new Date(`${date}T${time}:00`);
    if (isNaN(scheduled.getTime()) || scheduled < new Date(Date.now() - 60_000)) {
      toast.error(t("tenant.bookingFutureRequired")); return;
    }
    setBusy(true);
    try {
      let photoPath: string | null = null;
      if (photo) {
        const safe = photo.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `order-photos/${user.id}/${Date.now()}-${safe}`;
        const { error: upErr } = await supabase.storage.from("dwel-vault").upload(path, photo, {
          cacheControl: "3600", upsert: false, contentType: photo.type || undefined,
        });
        if (upErr) throw upErr;
        photoPath = path;
      }
      const gross = BASE_PRICE[active.service_type];
      const vat = bhd(gross * VAT_RATE);
      const rate = normalizeCommissionRate(active.custom_commission_rate ?? active.commission_rate);
      const commission = bhd(gross * rate);
      const { error } = await supabase.from("marketplace_orders").insert({
        tenant_id: user.id,
        vendor_id: active.id,
        amount: gross,
        vat_amount: vat,
        commission_amount: commission,
        status: "pending",
        scheduled_at: scheduled.toISOString(),
        description: notes.trim() || null,
        photo_path: photoPath,
      });
      if (error) throw error;
      toast.success(t("tenant.orderPlaced"));
      reset();
      qc.invalidateQueries({ queryKey: ["tenant-orders"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function payOrder(o: Order) {
    if (!user) return;
    setPayingId(o.id);
    try {
      const base = Number(o.amount);
      const rate = (() => {
        const v = vendors.find((x) => x.id === o.vendor_id);
        return normalizeCommissionRate(v?.custom_commission_rate ?? v?.commission_rate ?? 0.15);
      })();
      const commission = bhd(base * rate);
      const { service, commission: comInv } = generateInvoiceNumbers(o.id);
      const { error } = await supabase.from("marketplace_orders").update({
        status: "paid",
        commission_amount: commission,
        paid_at: new Date().toISOString(),
        payment_method: "mock",
        service_invoice_no: service,
        commission_invoice_no: comInv,
      }).eq("id", o.id);
      if (error) throw error;
      toast.success(t("tenant.paidMock"));
      qc.invalidateQueries({ queryKey: ["tenant-orders"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setPayingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("tenant.splitPayoutNote")}</p>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {vendors.length === 0 && (
          <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">{t("tenant.noVendors")}</CardContent></Card>
        )}
        {vendors.map((v) => {
          const Icon = ICONS[v.service_type];
          const price = BASE_PRICE[v.service_type];
          return (
            <Card key={v.id} className="overflow-hidden">
              <CardHeader className="flex flex-row items-center gap-3 space-y-0">
                <div className="rounded-lg bg-primary/10 p-2"><Icon className="h-5 w-5 text-primary" /></div>
                <div className="flex-1">
                  <CardTitle className="text-base">{v.company_name}</CardTitle>
                  <Badge variant="secondary" className="mt-1 capitalize">{v.service_type.replace("_", " ")}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-2xl font-semibold">{formatBHD(price)}</p>
                <Button className="w-full" onClick={() => setActive(v)}>{t("tenant.book")}</Button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {myOrders.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-medium">{t("tenant.myBookings")}</h3>
          <div className="space-y-2">
            {myOrders.map((o) => {
              const v = vendors.find((x) => x.id === o.vendor_id);
              const isOpen = openChatId === o.id;
              const canChat = ["quoted", "approved", "paid", "completed"].includes(o.status);
              return (
                <Card key={o.id}>
                  <CardContent className="space-y-2 p-3 text-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-medium">{v?.company_name ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">
                          {o.scheduled_at ? new Date(o.scheduled_at).toLocaleString() : "—"}
                        </p>
                        {o.description && <p className="mt-1 text-xs">{o.description}</p>}
                        {o.status === "rejected" && o.rejection_reason && (
                          <p className="mt-1 rounded bg-destructive/10 px-2 py-1 text-xs text-destructive">
                            <strong>{t("tenant.rejectionReason")}:</strong> {o.rejection_reason}
                          </p>
                        )}
                        {o.status === "quoted" && o.quoted_amount != null && (
                          <p className="mt-1 text-xs">
                            <strong>{t("tenant.vendorQuote")}:</strong> {formatBHD(Number(o.quoted_amount))}
                          </p>
                        )}
                        {(o.status === "paid" || o.status === "completed") && o.service_invoice_no && (
                          <p className="mt-1 text-xs text-muted-foreground">{o.service_invoice_no}</p>
                        )}
                      </div>
                      <Badge variant={o.status === "rejected" ? "destructive" : o.status === "paid" || o.status === "completed" ? "default" : "outline"}>
                        {t(`orderStatus.${o.status}`)}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {o.status === "quoted" && (
                        <Button size="sm" disabled={payingId === o.id} onClick={() => void payOrder(o)}>
                          {payingId === o.id ? t("common.loading") : `${t("tenant.payNow")} · ${formatBHD(Number(o.quoted_amount ?? o.amount))}`}
                        </Button>
                      )}
                      {canChat && (
                        <Button size="sm" variant="outline" onClick={() => setOpenChatId(isOpen ? null : o.id)}>
                          {isOpen ? t("chat.hide") : t("chat.open")}
                        </Button>
                      )}
                      {(o.status === "paid" || o.status === "completed") && (
                        <Button size="sm" variant="ghost" onClick={() => setInvoiceOrder(o)}>
                          <FileText className="mr-1 h-3.5 w-3.5" />{t("tenant.viewInvoice")}
                        </Button>
                      )}
                    </div>
                    {isOpen && <OrderChat orderId={o.id} counterpartyName={v?.company_name} />}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      <Dialog open={!!active} onOpenChange={(o) => !o && reset()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{active?.company_name}</DialogTitle>
            <DialogDescription>{t("tenant.bookingDesc")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">{t("tenant.date")}</Label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs">{t("tenant.time")}</Label>
                <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </div>
            </div>
            <div>
              <Label className="text-xs">{t("tenant.bookingNotes")}</Label>
              <Textarea rows={3} placeholder={t("tenant.bookingNotesPlaceholder")}
                value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
            </div>
            <div>
              <Label className="text-xs">{t("tenant.bookingPhoto")}</Label>
              <Input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            </div>
            {active && (
              <p className="text-sm text-muted-foreground">
                {t("tenant.bookingTotal")}: <span className="font-medium text-foreground">{formatBHD(BASE_PRICE[active.service_type])}</span>
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={reset}>{t("common.cancel")}</Button>
            <Button disabled={busy} onClick={submit}>{busy ? t("common.loading") : t("tenant.confirmBookingBtn")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!invoiceOrder} onOpenChange={(o) => !o && setInvoiceOrder(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("tenant.invoiceTitle")}</DialogTitle>
            <DialogDescription>{invoiceOrder?.service_invoice_no}</DialogDescription>
          </DialogHeader>
          {invoiceOrder && (() => {
            const v = vendors.find((x) => x.id === invoiceOrder.vendor_id);
            const total = Number(invoiceOrder.quoted_amount ?? invoiceOrder.amount);
            const vatN = Number(invoiceOrder.vat_amount ?? 0);
            const subtotal = bhd(total - vatN);
            const serviceLabel = v?.service_type ? v.service_type.replace("_", " ") : t("tenant.service");
            const recipientName = profile?.full_name ?? user?.email ?? "—";
            return (
              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded border p-2">
                    <p className="text-muted-foreground">{t("tenant.vendor")}</p>
                    <p className="font-medium">{v?.company_name ?? "—"}</p>
                    {v?.cr_number && <p className="text-[10px] text-muted-foreground">CR: {v.cr_number}</p>}
                  </div>
                  <div className="rounded border p-2">
                    <p className="text-muted-foreground">{t("tenant.recipient")}</p>
                    <p className="font-medium">{recipientName}</p>
                    {user?.email && <p className="text-[10px] text-muted-foreground">{user.email}</p>}
                  </div>
                </div>
                <div className="rounded border p-2 text-xs">
                  <p className="text-muted-foreground">{t("tenant.service")}</p>
                  <p className="font-medium capitalize">{serviceLabel}</p>
                  {invoiceOrder.description && <p className="mt-1 text-muted-foreground">{invoiceOrder.description}</p>}
                </div>
                <div className="space-y-1 rounded border p-3 text-xs">
                  <div className="flex justify-between"><span>{t("tenant.subtotal")}</span><span>{formatBHD(subtotal)}</span></div>
                  <div className="flex justify-between"><span>{t("tenant.vat")}</span><span>{formatBHD(vatN)}</span></div>
                  <div className="mt-1 flex justify-between border-t pt-1 font-medium"><span>{t("tenant.total")}</span><span>{formatBHD(total)}</span></div>
                </div>
                <p className="text-[10px] text-muted-foreground">{t("tenant.paidOn")}: {invoiceOrder.paid_at ? new Date(invoiceOrder.paid_at).toLocaleString() : "—"}</p>
                <Button size="sm" variant="outline" className="w-full" onClick={async () => {
                  if (!invoiceOrder.service_invoice_no) return;
                  let vendorIban: string | null = null;
                  let vendorCr: string | null = v?.cr_number ?? null;
                  try {
                    const { getVendorPayoutInfo } = await import("@/lib/vendor-payout.functions");
                    const info = await getVendorPayoutInfo({ data: { vendorId: invoiceOrder.vendor_id } });
                    vendorIban = info?.payout_iban ?? null;
                    vendorCr = info?.cr_number ?? vendorCr;
                  } catch {
                    // fall through — PDF still renders without bank details
                  }
                  downloadServiceInvoicePdf({
                    invoiceNo: invoiceOrder.service_invoice_no,
                    issuedAt: invoiceOrder.paid_at,
                    vendorName: v?.company_name ?? "—",
                    vendorIban,
                    vendorCr,
                    recipientName,
                    recipientEmail: user?.email ?? null,
                    serviceLabel,
                    description: invoiceOrder.description,
                    servicePrice: subtotal,
                    vat: vatN,
                    total,
                  });
                }}>
                  <FileText className="mr-1 h-3.5 w-3.5" />{t("tenant.downloadPdf")}
                </Button>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setInvoiceOrder(null)}>{t("common.cancel")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
