import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatBHD } from "@/lib/currency";
import { Download, FileText } from "lucide-react";

type Variant = "tenant" | "landlord";

type Row = {
  date: string;
  kind: "invoice" | "payment";
  category: string;
  reference: string;
  description: string;
  debit: number;   // amount you owe
  credit: number;  // amount paid
  status?: string;
};

export function StatementOfAccount({ variant }: { variant: Variant }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const today = new Date();
  const monthAgo = new Date(today.getTime() - 90 * 86400000);
  const [from, setFrom] = useState(monthAgo.toISOString().slice(0, 10));
  const [to, setTo] = useState(today.toISOString().slice(0, 10));

  const { data: rows = [], isLoading } = useQuery<Row[]>({
    enabled: !!user,
    queryKey: ["soa", variant, user?.id, from, to],
    queryFn: async () => {
      const list: Row[] = [];

      // Invoices (rent for tenant; visible via RLS for landlord too)
      const { data: inv } = await supabase
        .from("invoices")
        .select("id, type, reference_code, amount, vat_amount, status, due_date, created_at")
        .gte("due_date", from).lte("due_date", to);
      (inv ?? []).forEach((i) => {
        const total = Number(i.amount) + Number(i.vat_amount);
        list.push({
          date: i.due_date,
          kind: "invoice",
          category: i.type,
          reference: i.reference_code,
          description: `${i.type} invoice`,
          debit: total,
          credit: 0,
          status: i.status,
        });
        if (i.status === "paid") {
          list.push({
            date: i.due_date,
            kind: "payment",
            category: i.type,
            reference: i.reference_code,
            description: `${i.type} payment`,
            debit: 0,
            credit: total,
            status: "paid",
          });
        }
      });

      // Service charge invoices (landlord side)
      if (variant === "landlord") {
        const { data: sci } = await supabase
          .from("service_charge_invoices")
          .select("id, period_start, period_end, total_amount, status, paid_at")
          .gte("period_start", from).lte("period_start", to);
        (sci ?? []).forEach((s) => {
          list.push({
            date: s.period_start,
            kind: "invoice",
            category: "service_charge",
            reference: `SCI-${s.id.slice(0, 8)}`,
            description: `Service charge ${s.period_start} → ${s.period_end}`,
            debit: Number(s.total_amount),
            credit: 0,
            status: s.status,
          });
          if (s.status === "paid") {
            list.push({
              date: s.paid_at ? s.paid_at.slice(0, 10) : s.period_start,
              kind: "payment",
              category: "service_charge",
              reference: `SCI-${s.id.slice(0, 8)}`,
              description: `Service charge payment`,
              debit: 0,
              credit: Number(s.total_amount),
              status: "paid",
            });
          }
        });
      }

      // Marketplace orders (maintenance paid by tenant)
      if (variant === "tenant") {
        const { data: orders } = await supabase
          .from("marketplace_orders")
          .select("id, amount, vat_amount, status, created_at, paid_at, description")
          .gte("created_at", from)
          .lte("created_at", `${to}T23:59:59`);
        (orders ?? []).forEach((o) => {
          const total = Number(o.amount) + Number(o.vat_amount);
          list.push({
            date: o.created_at.slice(0, 10),
            kind: "invoice",
            category: "maintenance",
            reference: `ORD-${o.id.slice(0, 8)}`,
            description: o.description ?? "Maintenance order",
            debit: total,
            credit: 0,
            status: o.status,
          });
          if (o.status === "paid" || o.status === "completed") {
            list.push({
              date: (o.paid_at ?? o.created_at).slice(0, 10),
              kind: "payment",
              category: "maintenance",
              reference: `ORD-${o.id.slice(0, 8)}`,
              description: "Maintenance payment",
              debit: 0,
              credit: total,
              status: "paid",
            });
          }
        });
      }

      list.sort((a, b) => a.date.localeCompare(b.date));
      return list;
    },
  });

  const totals = rows.reduce(
    (acc, r) => ({ debit: acc.debit + r.debit, credit: acc.credit + r.credit }),
    { debit: 0, credit: 0 },
  );
  const balance = totals.debit - totals.credit;

  function exportCsv() {
    const header = ["Date", "Type", "Category", "Reference", "Description", "Debit (BHD)", "Credit (BHD)", "Status"];
    const lines = [
      header.join(","),
      ...rows.map((r) => [
        r.date, r.kind, r.category, r.reference,
        `"${r.description.replace(/"/g, '""')}"`,
        r.debit.toFixed(3), r.credit.toFixed(3), r.status ?? "",
      ].join(",")),
      ["", "", "", "", "TOTAL", totals.debit.toFixed(3), totals.credit.toFixed(3), ""].join(","),
      ["", "", "", "", "BALANCE", balance.toFixed(3), "", ""].join(","),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `soa-${variant}-${from}-${to}.csv`;
    a.click(); URL.revokeObjectURL(url);
  }

  function printPdf() { window.print(); }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div className="flex flex-wrap gap-3">
          <div className="space-y-1.5">
            <Label>{t("finance.from")}</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>{t("finance.to")}</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv}><Download className="mr-1.5 h-4 w-4" />CSV</Button>
          <Button variant="outline" size="sm" onClick={printPdf}><FileText className="mr-1.5 h-4 w-4" />PDF</Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Card><CardHeader className="pb-1.5"><CardTitle className="text-xs font-normal text-muted-foreground">{t("finance.totalDebit")}</CardTitle></CardHeader><CardContent><p className="text-lg font-semibold">{formatBHD(totals.debit)}</p></CardContent></Card>
        <Card><CardHeader className="pb-1.5"><CardTitle className="text-xs font-normal text-muted-foreground">{t("finance.totalCredit")}</CardTitle></CardHeader><CardContent><p className="text-lg font-semibold">{formatBHD(totals.credit)}</p></CardContent></Card>
        <Card><CardHeader className="pb-1.5"><CardTitle className="text-xs font-normal text-muted-foreground">{t("finance.balance")}</CardTitle></CardHeader><CardContent><p className={`text-lg font-semibold ${balance > 0 ? "text-destructive" : ""}`}>{formatBHD(balance)}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{t("finance.ledger")}</CardTitle></CardHeader>
        <CardContent>
          {isLoading ? <p className="text-sm text-muted-foreground">{t("common.loading")}</p> :
           rows.length === 0 ? <p className="text-sm text-muted-foreground">{t("finance.noTransactions")}</p> :
            <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("finance.date")}</TableHead>
                  <TableHead>{t("finance.category")}</TableHead>
                  <TableHead>{t("tenant.reference")}</TableHead>
                  <TableHead>{t("finance.description")}</TableHead>
                  <TableHead className="text-right">{t("finance.debit")}</TableHead>
                  <TableHead className="text-right">{t("finance.credit")}</TableHead>
                  <TableHead>{t("tenant.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, idx) => (
                  <TableRow key={idx}>
                    <TableCell className="text-xs">{r.date}</TableCell>
                    <TableCell><Badge variant="secondary" className="capitalize">{r.category.replace("_", " ")}</Badge></TableCell>
                    <TableCell className="font-mono text-xs">{r.reference}</TableCell>
                    <TableCell className="text-sm">{r.description}</TableCell>
                    <TableCell className="text-right">{r.debit > 0 ? formatBHD(r.debit) : "—"}</TableCell>
                    <TableCell className="text-right">{r.credit > 0 ? formatBHD(r.credit) : "—"}</TableCell>
                    <TableCell><Badge variant="outline" className="text-[10px]">{r.status ?? ""}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            </div>
          }
        </CardContent>
      </Card>
    </div>
  );
}
