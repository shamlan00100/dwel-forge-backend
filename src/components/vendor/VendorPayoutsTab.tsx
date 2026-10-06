import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { formatIBAN } from "@/lib/iban";
import { formatBHD } from "@/lib/currency";
import { Landmark, Wallet } from "lucide-react";

type Vendor = {
  id: string;
  company_name: string;
  payout_iban: string | null;
  commission_rate: number;
  custom_commission_rate: number | null;
};
type Payout = {
  id: string;
  created_at: string;
  amount: number;
  commission_amount: number;
  tap_charge_id: string | null;
};

export function VendorPayoutsTab() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [payouts, setPayouts] = useState<Payout[]>([]);

  const load = useCallback(async () => {
    if (!user) return;
    const { data: row } = await supabase
      .from("vendors")
      .select("id,company_name,vendor_private(payout_iban,commission_rate,custom_commission_rate)")
      .eq("profile_id", user.id)
      .maybeSingle();
    const priv = (row?.vendor_private ?? null) as { payout_iban: string | null; commission_rate: number; custom_commission_rate: number | null } | null;
    const v: Vendor | null = row
      ? { id: row.id, company_name: row.company_name, payout_iban: priv?.payout_iban ?? null, commission_rate: Number(priv?.commission_rate ?? 0), custom_commission_rate: priv?.custom_commission_rate ?? null }
      : null;
    setVendor(v);
    if (!v) return;
    const { data: rows } = await supabase
      .from("marketplace_orders")
      .select("id,created_at,amount,commission_amount,tap_charge_id")
      .eq("vendor_id", v.id)
      .eq("status", "completed")
      .order("created_at", { ascending: false });
    setPayouts((rows ?? []).map((r) => ({
      id: r.id, created_at: r.created_at,
      amount: Number(r.amount),
      commission_amount: Number(r.commission_amount),
      tap_charge_id: r.tap_charge_id,
    })));
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  const activeRate = Number(vendor?.custom_commission_rate ?? vendor?.commission_rate ?? 0);
  const locale = i18n.language.startsWith("ar") ? "ar-BH" : "en-BH";
  const totalNet = payouts.reduce((s, p) => s + (p.amount - p.commission_amount), 0);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Landmark className="h-4 w-4" />{t("vendor.payoutAccount")}
          </CardTitle>
          <Badge variant="secondary">{activeRate.toFixed(2)}% {t("vendor.commission")}</Badge>
        </CardHeader>
        <CardContent>
          {vendor?.payout_iban ? (
            <p className="font-mono text-sm tracking-wider">{formatIBAN(vendor.payout_iban)}</p>
          ) : (
            <Alert>
              <AlertTitle>{t("vendor.ibanMissing")}</AlertTitle>
              <AlertDescription>{t("vendor.ibanMissingDesc")}</AlertDescription>
            </Alert>
          )}
          <p className="mt-2 text-xs text-muted-foreground">{t("vendor.feeAbsorbed")}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Wallet className="h-4 w-4" />{t("vendor.payoutLedger")}
          </CardTitle>
          <p className="text-sm text-muted-foreground">{t("vendor.totalNet")}: <strong>{formatBHD(totalNet)}</strong></p>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("vendor.date")}</TableHead>
                <TableHead className="text-right">{t("vendor.gross")}</TableHead>
                <TableHead className="text-right">{t("vendor.commission")}</TableHead>
                <TableHead className="text-right">{t("vendor.net")}</TableHead>
                <TableHead>Tap ref</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payouts.length === 0 && (
                <TableRow><TableCell colSpan={5} className="text-center text-sm text-muted-foreground">
                  {t("vendor.noPayouts")}
                </TableCell></TableRow>
              )}
              {payouts.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{new Date(p.created_at).toLocaleDateString(locale)}</TableCell>
                  <TableCell className="text-right">{formatBHD(p.amount)}</TableCell>
                  <TableCell className="text-right">{formatBHD(p.commission_amount)}</TableCell>
                  <TableCell className="text-right font-medium">{formatBHD(p.amount - p.commission_amount)}</TableCell>
                  <TableCell className="font-mono text-xs">{p.tap_charge_id ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
