import { useState, useMemo } from "react";
import Papa from "papaparse";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useServerFn } from "@tanstack/react-start";
import { pmImportBuilding, type ImportRowInput, type ImportSummary } from "@/lib/pm-import.functions";
import { Download, FileUp, Loader2, AlertTriangle, CheckCircle2, Upload, FileDown } from "lucide-react";
import { toast } from "sonner";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  buildingId: string;
  buildingName: string;
  onImported?: () => void;
};

type ParsedRow = {
  ok: boolean;
  row?: ImportRowInput;
  raw: Record<string, string>;
  errors: string[];
  warnings: string[];
  lineNo: number;
};

const EXPECTED_COLS = [
  "unit_number", "area_sqm", "unit_mode",
  "owner_full_name", "owner_email", "owner_phone", "owner_cpr", "owner_iban",
  "tenant_full_name", "tenant_email", "tenant_phone", "tenant_cpr",
  "lease_start", "lease_end", "monthly_rent_bhd", "moj_registration_ref",
  "owner_opening_balance_bhd",
];

const SAMPLE_CSV = [
  EXPECTED_COLS.join(","),
  `A-101,85.5,investor,Ahmed Al Khalifa,ahmed@example.com,+97333000001,123456789,BH00ABCD0000000000000001,Sara Hassan,sara@example.com,+97333000002,987654321,2024-01-01,2025-01-01,450.000,EJAR-2024-0001,0`,
  `A-102,92,investor,Fatima Saleh,fatima@example.com,+97333000003,234567890,,,,,,,,,,150.500`,
  `B-201,120,resident,Hassan Al Sayed,hassan@example.com,,,,,,,,,,,,`,
].join("\n");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CPR_RE = /^[0-9]{9}$/;
const IBAN_RE = /^BH[0-9]{2}[A-Z0-9]{18}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function cleanStr(v: unknown): string {
  return (typeof v === "string" ? v : "").replace(/^\uFEFF/, "").trim();
}

function validateRow(raw: Record<string, string>, lineNo: number, seenUnits: Set<string>): ParsedRow {
  const errors: string[] = [];
  const get = (k: string) => cleanStr(raw[k]);

  const unit_number = get("unit_number");
  if (!unit_number) errors.push("unit_number is required");
  else if (seenUnits.has(unit_number.toLowerCase())) errors.push(`duplicate unit_number "${unit_number}" in file`);
  else seenUnits.add(unit_number.toLowerCase());

  const areaStr = get("area_sqm");
  const area_sqm = Number(areaStr);
  if (!areaStr) errors.push("area_sqm is required");
  else if (!Number.isFinite(area_sqm) || area_sqm <= 0) errors.push("area_sqm must be a positive number");

  let unit_mode: "investor" | "resident" = "investor";
  const modeStr = get("unit_mode").toLowerCase();
  if (modeStr === "resident" || modeStr === "residential" || modeStr === "owner") unit_mode = "resident";
  else if (modeStr === "" || modeStr === "investor" || modeStr === "investment") unit_mode = "investor";
  else errors.push(`unit_mode must be "investor" or "resident" (got "${modeStr}")`);

  const owner_email = get("owner_email") || undefined;
  if (owner_email && !EMAIL_RE.test(owner_email)) errors.push(`invalid owner_email "${owner_email}"`);
  const owner_cpr = get("owner_cpr") || undefined;
  if (owner_cpr && !CPR_RE.test(owner_cpr)) errors.push("owner_cpr must be exactly 9 digits");
  const owner_iban = get("owner_iban") ? get("owner_iban").toUpperCase().replace(/\s+/g, "") : undefined;
  if (owner_iban && !IBAN_RE.test(owner_iban)) errors.push("owner_iban must match BH00XXXXXXXXXXXXXXXXXXXX");

  const tenant_email = get("tenant_email") || undefined;
  if (tenant_email && !EMAIL_RE.test(tenant_email)) errors.push(`invalid tenant_email "${tenant_email}"`);
  const tenant_cpr = get("tenant_cpr") || undefined;
  if (tenant_cpr && !CPR_RE.test(tenant_cpr)) errors.push("tenant_cpr must be exactly 9 digits");

  const lease_start = get("lease_start") || undefined;
  const lease_end = get("lease_end") || undefined;
  const rentStr = get("monthly_rent_bhd");
  const monthly_rent_bhd = rentStr ? Number(rentStr) : undefined;

  if (lease_start && !DATE_RE.test(lease_start)) errors.push("lease_start must be YYYY-MM-DD");
  if (lease_end && !DATE_RE.test(lease_end)) errors.push("lease_end must be YYYY-MM-DD");
  if (lease_start && lease_end && DATE_RE.test(lease_start) && DATE_RE.test(lease_end)) {
    if (lease_end <= lease_start) errors.push("lease_end must be after lease_start");
  }
  if (rentStr && (!Number.isFinite(monthly_rent_bhd!) || monthly_rent_bhd! < 0)) {
    errors.push("monthly_rent_bhd must be a non-negative number");
  }

  const openingStr = get("owner_opening_balance_bhd");
  let owner_opening_balance_bhd: number | undefined;
  if (openingStr) {
    const v = Number(openingStr);
    if (!Number.isFinite(v)) errors.push("owner_opening_balance_bhd must be numeric");
    else if (v < 0) errors.push("owner_opening_balance_bhd cannot be negative (credits not yet supported)");
    else owner_opening_balance_bhd = v;
  }

  // A tenant-bearing row should have a tenant email AND a complete lease block.
  const hasTenantInfo = !!(tenant_email || lease_start || lease_end || rentStr);
  if (hasTenantInfo) {
    if (!tenant_email) errors.push("tenant_email required when lease fields are provided");
    if (!lease_start || !lease_end || !rentStr) errors.push("lease_start, lease_end, and monthly_rent_bhd must all be set together");
  }

  // Warnings (do not block import).
  const warnings: string[] = [];
  if (hasTenantInfo && !owner_email) {
    warnings.push("lease has no owner — unit will be imported tenant-only");
  }
  if (owner_opening_balance_bhd && !owner_email) {
    warnings.push("opening balance set on unit with no owner — will attach when owner accepts");
  }

  if (errors.length) return { ok: false, raw, errors, warnings, lineNo };

  return {
    ok: true,
    lineNo,
    raw,
    errors: [],
    warnings,
    row: {
      unit_number,
      area_sqm,
      unit_mode,
      owner_full_name: get("owner_full_name") || null,
      owner_email: owner_email ?? null,
      owner_phone: get("owner_phone") || null,
      owner_cpr: owner_cpr ?? null,
      owner_iban: owner_iban ?? null,
      tenant_full_name: get("tenant_full_name") || null,
      tenant_email: tenant_email ?? null,
      tenant_phone: get("tenant_phone") || null,
      tenant_cpr: tenant_cpr ?? null,
      lease_start: lease_start ?? null,
      lease_end: lease_end ?? null,
      monthly_rent_bhd: monthly_rent_bhd ?? null,
      moj_registration_ref: get("moj_registration_ref") || null,
      owner_opening_balance_bhd: owner_opening_balance_bhd ?? null,
    },
  };
}

function downloadFile(name: string, content: string, mime = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function ImportBuildingDataDialog({ open, onOpenChange, buildingId, buildingName, onImported }: Props) {
  const importFn = useServerFn(pmImportBuilding);
  const [file, setFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<ParsedRow[] | null>(null);
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  const okRows = useMemo(() => (parsed ?? []).filter((r) => r.ok), [parsed]);
  const badRows = useMemo(() => (parsed ?? []).filter((r) => !r.ok), [parsed]);
  const warnRows = useMemo(() => (parsed ?? []).filter((r) => r.ok && r.warnings.length > 0), [parsed]);

  function reset() {
    setFile(null);
    setParsed(null);
    setSummary(null);
  }

  function handleFile(f: File | null) {
    setFile(f);
    setParsed(null);
    setSummary(null);
    if (!f) return;
    Papa.parse<Record<string, string>>(f, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (h) => h.trim().toLowerCase().replace(/^\uFEFF/, ""),
      complete: (res) => {
        const missing = EXPECTED_COLS.filter(
          (c) => !res.meta.fields?.includes(c) && ["unit_number", "area_sqm"].includes(c),
        );
        if (missing.length) {
          toast.error(`Missing required column(s): ${missing.join(", ")}`);
          setParsed([]);
          return;
        }
        const seenUnits = new Set<string>();
        const rows = res.data.map((raw, i) => validateRow(raw, i + 2, seenUnits));
        setParsed(rows);
      },
      error: (err) => toast.error(err.message),
    });
  }

  async function runImport() {
    if (okRows.length === 0) {
      toast.error("No valid rows to import");
      return;
    }
    setRunning(true);
    try {
      const result = await importFn({
        data: { building_id: buildingId, rows: okRows.map((r) => r.row!) },
      });
      setSummary(result);
      if (result.failed === 0) {
        toast.success(`Imported ${result.succeeded} rows`);
      } else {
        toast.warning(`Imported ${result.succeeded}, ${result.failed} failed`);
      }
      onImported?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }

  function downloadErrors() {
    if (!parsed) return;
    const rows = parsed
      .filter((r) => !r.ok)
      .map((r) => ({ line: r.lineNo, unit_number: r.raw.unit_number ?? "", errors: r.errors.join("; ") }));
    const csv = Papa.unparse(rows);
    downloadFile(`import-errors-${buildingName}.csv`, csv);
  }

  function downloadImportFailures() {
    if (!summary) return;
    const rows = summary.results
      .filter((r) => !r.ok)
      .map((r) => ({ unit_number: r.unit_number, error: r.error ?? "" }));
    const csv = Papa.unparse(rows);
    downloadFile(`import-failures-${buildingName}.csv`, csv);
  }

  function downloadInviteTokens() {
    if (!summary) return;
    const rows = summary.results
      .filter((r) => r.ok && (r.owner_invite_token || r.tenant_invite_token))
      .map((r) => ({
        unit_number: r.unit_number,
        owner_invite_token: r.owner_invite_token ?? "",
        tenant_invite_token: r.tenant_invite_token ?? "",
      }));
    const csv = Papa.unparse(rows);
    downloadFile(`invite-tokens-${buildingName}.csv`, csv);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Import Building Data — {buildingName}</DialogTitle>
          <DialogDescription>
            Upload a CSV with one row per unit. Validates everything first; nothing is written until you confirm.
            Re-uploading the same file updates existing units instead of duplicating them.
          </DialogDescription>
        </DialogHeader>

        {!summary && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadFile("building-import-template.csv", SAMPLE_CSV)}
              >
                <FileDown className="mr-1.5 h-4 w-4" /> Download CSV template
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="csv-file">CSV file</Label>
              <Input
                id="csv-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
              />
              <p className="text-xs text-muted-foreground">
                Required columns: unit_number, area_sqm. Optional: owner/tenant details, lease dates, rent.
              </p>
            </div>

            {parsed && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="gap-1">
                    <CheckCircle2 className="h-3 w-3" /> {okRows.length} valid
                  </Badge>
                  <Badge variant={badRows.length ? "destructive" : "outline"} className="gap-1">
                    <AlertTriangle className="h-3 w-3" /> {badRows.length} with errors
                  </Badge>
                  {warnRows.length > 0 && (
                    <Badge variant="outline" className="gap-1 border-amber-500 text-amber-700 dark:text-amber-400">
                      <AlertTriangle className="h-3 w-3" /> {warnRows.length} with warnings
                    </Badge>
                  )}
                  {badRows.length > 0 && (
                    <Button size="sm" variant="ghost" onClick={downloadErrors}>
                      <Download className="mr-1.5 h-3.5 w-3.5" /> Download error list
                    </Button>
                  )}
                </div>

                {badRows.length > 0 && (
                  <Alert variant="destructive">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertTitle>Rows with errors will be skipped</AlertTitle>
                    <AlertDescription>
                      Fix the issues in your CSV and re-upload, or proceed to import only the valid rows.
                    </AlertDescription>
                  </Alert>
                )}

                <ScrollArea className="h-64 rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-12">Line</TableHead>
                        <TableHead>Unit</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Detail</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {parsed.map((r) => (
                        <TableRow key={r.lineNo}>
                          <TableCell className="text-xs text-muted-foreground">{r.lineNo}</TableCell>
                          <TableCell className="font-mono text-xs">{r.raw.unit_number || "—"}</TableCell>
                          <TableCell>
                            {r.ok ? (
                              r.warnings.length > 0 ? (
                                <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400">
                                  Warning
                                </Badge>
                              ) : (
                                <Badge variant="secondary">OK</Badge>
                              )
                            ) : (
                              <Badge variant="destructive">Error</Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {r.ok ? (
                              <span className="text-muted-foreground">
                                {r.row?.owner_email ? "owner " : ""}
                                {r.row?.tenant_email ? "+ tenant " : ""}
                                {r.row?.lease_start ? `lease ${r.row.lease_start} → ${r.row.lease_end}` : ""}
                                {r.warnings.length > 0 && (
                                  <span className="ml-1 text-amber-700 dark:text-amber-400">
                                    · {r.warnings.join("; ")}
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="text-destructive">{r.errors.join("; ")}</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>
            )}
          </div>
        )}

        {summary && (
          <div className="space-y-4">
            <Alert>
              <CheckCircle2 className="h-4 w-4" />
              <AlertTitle>Import complete</AlertTitle>
              <AlertDescription>
                {summary.succeeded} of {summary.total} rows processed successfully.
              </AlertDescription>
            </Alert>
            <div className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Units</p>
                <p className="text-lg font-medium">{summary.units_touched}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Owners pending invite</p>
                <p className="text-lg font-medium">{summary.owners_pending}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Tenants pending invite</p>
                <p className="text-lg font-medium">{summary.tenants_pending}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Leases imported</p>
                <p className="text-lg font-medium">{summary.leases_imported}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Opening balances recorded</p>
                <p className="text-lg font-medium">{summary.opening_balances_recorded}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={downloadInviteTokens}>
                <Download className="mr-1.5 h-4 w-4" /> Download invite tokens
              </Button>
              {summary.failed > 0 && (
                <Button size="sm" variant="ghost" onClick={downloadImportFailures}>
                  <Download className="mr-1.5 h-4 w-4" /> Download failures ({summary.failed})
                </Button>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          {!summary && (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={running}>
                Cancel
              </Button>
              <Button
                onClick={() => void runImport()}
                disabled={running || !parsed || okRows.length === 0}
              >
                {running ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> Importing…
                  </>
                ) : (
                  <>
                    <Upload className="mr-1.5 h-4 w-4" /> Import {okRows.length} row{okRows.length === 1 ? "" : "s"}
                  </>
                )}
              </Button>
            </>
          )}
          {summary && (
            <>
              <Button variant="outline" onClick={reset}>
                <FileUp className="mr-1.5 h-4 w-4" /> Import another file
              </Button>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
