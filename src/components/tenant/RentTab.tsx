import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatBHD } from "@/lib/currency";
import { PayRentModal } from "./PayRentModal";
import { CreditCard, BellOff, FileText, Landmark } from "lucide-react";
import { toast } from "sonner";
import { openInvoicePdf } from "@/lib/invoice-pdf";
import { initiateTarabutPayment } from "@/lib/tarabut.functions";

type Invoice = {
  id: string;
  type: "rent" | "service_charge" | "utility";
  amount: number;
  vat_amount: number;
  status: "pending" | "submitted" | "paid" | "unpaid" | "overdue";
  due_date: string;
  reference_code: string;
  lease_id: string;
  landlord_iban: string;
  landlord_name: string | null;
  latest_receipt_at: string | null;
  latest_remarks: string | null;
};

const statusVariant: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  paid: "secondary",
  submitted: "default",
  pending: "outline",
  unpaid: "outline",
  overdue: "destructive",
};

export function RentTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [active, setActive] = useState<Invoice | null>(null);
  const [bankBusy, setBankBusy] = useState<string | null>(null);
  const initiateBank = useServerFn(initiateTarabutPayment);

  const startBankPayment = async (invoiceId: string) => {
    setBankBusy(invoiceId);
    try {
      const res = await initiateBank({ data: { invoiceId } });
      window.location.assign(res.authUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start bank payment");
      setBankBusy(null);
    }
  };


  const { data: invoices = [], isLoading } = useQuery({
    enabled: !!user,
    queryKey: ["tenant-invoices", user?.id],
    queryFn: async () => {
      // Idempotent overdue sweep — only flips pending past due; submitted is never touched
      await supabase.rpc("mark_overdue_invoices");
      const { data, error } = await supabase
        .from("invoices")
        .select(`
          id, type, amount, vat_amount, status, due_date, reference_code, lease_id,
          leases:lease_id ( property_id, properties:property_id ( landlord_id, landlords:landlord_id ( iban ) ) ),
          receipt_uploads ( created_at, verified_status, landlord_remarks )
        `)
        .order("due_date", { ascending: true });
      if (error) throw error;
      type Row = {
        id: string;
        type: Invoice["type"];
        amount: number | string;
        vat_amount: number | string;
        status: Invoice["status"];
        due_date: string;
        reference_code: string;
        lease_id: string;
        leases: { properties: { landlords: { iban: string } | null } | null } | null;
        receipt_uploads: { created_at: string; verified_status: string; landlord_remarks: string | null }[] | null;
      };
      return ((data ?? []) as unknown as Row[]).map((row): Invoice => {
        const rs = (row.receipt_uploads ?? []).slice().sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
        const lastPending = rs.find((r) => r.verified_status === "pending");
        const lastRejected = rs.find((r) => r.verified_status === "rejected");
        return {
          id: row.id,
          type: row.type,
          amount: Number(row.amount),
          vat_amount: Number(row.vat_amount),
          status: row.status,
          due_date: row.due_date,
          reference_code: row.reference_code,
          lease_id: row.lease_id,
          landlord_iban: row.leases?.properties?.landlords?.iban ?? "",
          landlord_name: null,
          latest_receipt_at: lastPending?.created_at ?? null,
          latest_remarks: lastRejected && !lastPending ? lastRejected.landlord_remarks : null,
        };
      });
    },
  });

  const totals = {
    pending: invoices
      .filter((i) => i.status !== "paid" && i.status !== "submitted")
      .reduce((s, i) => s + i.amount + i.vat_amount, 0),
    count: invoices.filter((i) => i.status !== "paid").length,
    overdue: invoices.filter((i) => i.status === "overdue").length,
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{t("tenant.outstanding")}</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-semibold">{formatBHD(totals.pending)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{t("tenant.openBills")}</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-semibold">{totals.count}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{t("tenant.overdue")}</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-semibold text-destructive">{totals.overdue}</p></CardContent>
        </Card>
      </div>

      {totals.overdue > 0 && (
        <Alert variant="destructive">
          <AlertTitle>{t("tenant.reminderActive")}</AlertTitle>
          <AlertDescription>{t("tenant.reminderCadence")}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{t("tenant.bills")}</CardTitle>
          <Button variant="outline" size="sm" onClick={() => toast.info(t("tenant.mutedSoon"))}>
            <BellOff className="mr-2 h-4 w-4" /> {t("tenant.muteReminders")}
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
          ) : invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("tenant.noBills")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("tenant.type")}</TableHead>
                  <TableHead>{t("tenant.due")}</TableHead>
                  <TableHead>{t("tenant.reference")}</TableHead>
                  <TableHead className="text-right">{t("tenant.amount")}</TableHead>
                  <TableHead>{t("tenant.status")}</TableHead>
                  <TableHead className="text-right">{t("common.continue")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="capitalize">{inv.type.replace("_", " ")}</TableCell>
                    <TableCell>{inv.due_date}</TableCell>
                    <TableCell className="font-mono text-xs">{inv.reference_code}</TableCell>
                    <TableCell className="text-right font-medium">{formatBHD(inv.amount + inv.vat_amount)}</TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-0.5">
                        <Badge variant={statusVariant[inv.status]}>
                          {inv.status === "submitted" ? "Awaiting landlord approval" : inv.status}
                        </Badge>
                        {inv.status === "submitted" && inv.latest_receipt_at && (
                          <span className="text-[10px] text-muted-foreground">
                            uploaded {new Date(inv.latest_receipt_at).toISOString().slice(0, 10)}
                          </span>
                        )}
                        {inv.latest_remarks && inv.status !== "submitted" && (
                          <span className="text-[10px] text-destructive">Rejected: {inv.latest_remarks}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      {inv.status === "paid" ? (
                        <Button size="sm" variant="ghost" onClick={() => openInvoicePdf({
                          invoiceRef: inv.reference_code,
                          issuedOn: inv.due_date,
                          dueDate: inv.due_date,
                          type: inv.type.replace(/_/g, " "),
                          amount: inv.amount,
                          vatAmount: inv.vat_amount,
                          landlordIban: inv.landlord_iban,
                          paidOn: new Date().toISOString().slice(0, 10),
                          paymentRef: inv.reference_code,
                        })}>
                          <FileText className="mr-2 h-3 w-3" /> Invoice
                        </Button>
                      ) : inv.status === "submitted" ? (
                        <span className="text-xs text-muted-foreground">—</span>
                      ) : inv.type === "rent" ? (
                        <div className="flex flex-col items-end gap-1">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={bankBusy === inv.id || !inv.landlord_iban}
                            onClick={() => startBankPayment(inv.id)}
                            title={!inv.landlord_iban ? "Landlord IBAN missing" : undefined}
                          >
                            <Landmark className="mr-2 h-3 w-3" />
                            {bankBusy === inv.id ? "Redirecting…" : "Pay with bank"}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setActive(inv)}>
                            {inv.latest_remarks ? "Re-upload" : t("tenant.payRent")}
                          </Button>
                        </div>
                      ) : (
                        <Button size="sm" variant="secondary" onClick={() => toast.info(t("tenant.cardCheckoutSoon"))}>
                          <CreditCard className="mr-2 h-3 w-3" /> {t("tenant.payCard")}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <PayRentModal
        open={!!active}
        onOpenChange={(v) => !v && setActive(null)}
        invoice={active}
        onUploaded={() => qc.invalidateQueries({ queryKey: ["tenant-invoices"] })}
      />
    </div>
  );
}
