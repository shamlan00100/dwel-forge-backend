import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, Lock } from "lucide-react";

export function SecurityLogTab() {
  const { t } = useTranslation();
  // Today's scheduled vendor visits — sourced from amenity_reservations / future gate_pass table.
  // Marketplace order amounts & commissions are intentionally hidden from PM view.
  const rows: Array<{
    vendor: string; service: string; unit: string; checkIn: string | null; checkOut: string | null;
  }> = [];

  return (
    <div className="space-y-4">
      <Alert>
        <Lock className="h-4 w-4" />
        <AlertTitle>{t("pm.privacyGuard")}</AlertTitle>
        <AlertDescription>{t("pm.privacyGuardDesc")}</AlertDescription>
      </Alert>

      <Card>
        <CardHeader className="flex flex-row items-center gap-2 pb-2">
          <ShieldCheck className="h-4 w-4 text-primary" />
          <CardTitle className="text-base">{t("pm.gatePassToday")}</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("pm.vendor")}</TableHead>
                <TableHead>{t("pm.serviceType")}</TableHead>
                <TableHead>{t("pm.unit")}</TableHead>
                <TableHead>{t("pm.checkIn")}</TableHead>
                <TableHead>{t("pm.checkOut")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-sm text-muted-foreground">
                    {t("pm.noVisitsToday")}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((r, i) => (
                <TableRow key={i}>
                  <TableCell>{r.vendor}</TableCell>
                  <TableCell>{r.service}</TableCell>
                  <TableCell className="font-mono">{r.unit}</TableCell>
                  <TableCell>{r.checkIn ?? <Badge variant="outline">—</Badge>}</TableCell>
                  <TableCell>{r.checkOut ?? <Badge variant="outline">—</Badge>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
