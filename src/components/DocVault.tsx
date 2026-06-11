import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Search, FileText, Download, FolderOpen, Eye } from "lucide-react";
import { getSignedUrl } from "@/lib/storage";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { buildVaultPdf, openBlob, downloadBlob } from "@/lib/vault-pdf";

type Source =
  | "Service Charge"
  | "Rent Receipt"
  | "Lease"
  | "CAPEX"
  | "Operating Expense"
  | "Board"
  | "AGM Proxy"
  | "Maintenance"
  | "Reserve Fund";

type VaultItem = {
  id: string;
  name: string;
  path: string;
  source: Source;
  building?: string | null;
  period?: string | null;
  sub?: string | null;
  date: string | null;
};

const SOURCE_TINT: Record<Source, string> = {
  "Service Charge": "bg-emerald-500/10 text-emerald-700 border-emerald-500/20",
  "Rent Receipt": "bg-sky-500/10 text-sky-700 border-sky-500/20",
  Lease: "bg-slate-500/10 text-slate-700 border-slate-500/20",
  CAPEX: "bg-violet-500/10 text-violet-700 border-violet-500/20",
  "Operating Expense": "bg-amber-500/10 text-amber-700 border-amber-500/20",
  Board: "bg-indigo-500/10 text-indigo-700 border-indigo-500/20",
  "AGM Proxy": "bg-rose-500/10 text-rose-700 border-rose-500/20",
  Maintenance: "bg-orange-500/10 text-orange-700 border-orange-500/20",
  "Reserve Fund": "bg-teal-500/10 text-teal-700 border-teal-500/20",
};

function quarterLabel(d: string | null): string | null {
  if (!d) return null;
  const dt = new Date(d);
  const q = Math.floor(dt.getMonth() / 3) + 1;
  return `Q${q} ${dt.getFullYear()}`;
}

function fileNameFromPath(p: string | null | undefined): string {
  if (!p) return "Document";
  const parts = p.split("/");
  const last = parts[parts.length - 1] ?? "Document";
  return last.replace(/^\d+-/, "");
}

export function DocVault({ scope }: { scope: "pm" | "owner" }) {
  const [search, setSearch] = useState("");
  const [activeSources, setActiveSources] = useState<Set<Source>>(new Set());

  // Buildings map (for labelling)
  const { data: buildings = [] } = useQuery({
    queryKey: ["vault-buildings", scope],
    queryFn: async () => {
      const { data, error } = await supabase.from("buildings").select("id,name");
      if (error) throw error;
      return data ?? [];
    },
  });
  const bName = useMemo(() => {
    const m = new Map<string, string>();
    buildings.forEach((b) => m.set(b.id, b.name));
    return m;
  }, [buildings]);

  // Service charges (receipts)
  const { data: scs = [] } = useQuery({
    queryKey: ["vault-sc", scope],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("service_charge_invoices")
        .select("id,building_id,period_start,receipt_path,paid_at,property_id,properties:property_id(unit_number)")
        .not("receipt_path", "is", null);
      if (error) throw error;
      return data ?? [];
    },
  });

  // Leases
  const { data: leases = [] } = useQuery({
    queryKey: ["vault-leases", scope],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leases")
        .select("id,document_path,start_date,property_id,properties:property_id(unit_number,building_id)")
        .not("document_path", "is", null);
      if (error) throw error;
      return data ?? [];
    },
  });

  // CAPEX documents + payments
  const { data: capexDocs = [] } = useQuery({
    queryKey: ["vault-capex-docs", scope],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("capex_documents")
        .select("id,doc_type,file_name,file_path,created_at,capex_project_id,capex_projects:capex_project_id(title,building_id)");
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: capexPay = [] } = useQuery({
    queryKey: ["vault-capex-pay", scope],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("capex_payments")
        .select("id,invoice_path,invoice_no,vendor_name,paid_on,capex_project_id,capex_projects:capex_project_id(title,building_id)")
        .not("invoice_path", "is", null);
      if (error) throw error;
      return data ?? [];
    },
  });

  // Operating expenses
  const { data: opex = [] } = useQuery({
    queryKey: ["vault-opex", scope],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("operating_expenses")
        .select("id,building_id,category,vendor_name,invoice_no,invoice_path,expense_date")
        .not("invoice_path", "is", null);
      if (error) throw error;
      return data ?? [];
    },
  });

  // Board docs
  const { data: boardDocs = [] } = useQuery({
    queryKey: ["vault-board-docs", scope],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("oa_board_member_documents")
        .select("id,doc_type,file_name,file_path,created_at,building_id,board_member_id,oa_board_members:board_member_id(role,profiles:profile_id(full_name))");
      if (error) throw error;
      return data ?? [];
    },
  });

  // AGM proxies
  const { data: proxies = [] } = useQuery({
    queryKey: ["vault-proxies", scope],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("agm_proxies")
        .select("id,document_url,meeting_date,building_id")
        .not("document_url", "is", null);
      if (error) throw error;
      return data ?? [];
    },
  });

  // Reserve fund bank statements (stored on buildings)
  const { data: reserveStmts = [] } = useQuery({
    queryKey: ["vault-reserve-stmts", scope],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("buildings")
        .select("id,name,reserve_fund_statement_path,reserve_fund_updated_at,reserve_fund_balance")
        .not("reserve_fund_statement_path", "is", null);
      if (error) throw error;
      return data ?? [];
    },
  });



  // Maintenance attachments
  const { data: tickets = [] } = useQuery({
    queryKey: ["vault-maintenance", scope],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("maintenance_tickets")
        .select("id,title,photo_url,created_at,property_id,properties:property_id(unit_number,building_id)")
        .not("photo_url", "is", null);
      if (error) throw error;
      return data ?? [];
    },
  });

  // Rent receipt uploads
  const { data: rentReceipts = [] } = useQuery({
    queryKey: ["vault-rent-receipts", scope],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("receipt_uploads")
        .select("id,screenshot_url,reference_number,created_at,invoice_id,invoices:invoice_id(reference_code,lease_id,leases:lease_id(property_id,properties:property_id(unit_number,building_id)))");
      if (error) throw error;
      return data ?? [];
    },
  });

  const items = useMemo<VaultItem[]>(() => {
    const out: VaultItem[] = [];

    for (const r of scs) {
      const unit = (r as any).properties?.unit_number;
      out.push({
        id: `sc-${r.id}`,
        name: fileNameFromPath(r.receipt_path),
        path: r.receipt_path!,
        source: "Service Charge",
        building: bName.get(r.building_id) ?? null,
        period: quarterLabel(r.period_start),
        sub: unit ? `Unit ${unit}` : null,
        date: r.paid_at ?? r.period_start,
      });
    }
    for (const l of leases) {
      const p = (l as any).properties;
      out.push({
        id: `lease-${l.id}`,
        name: fileNameFromPath(l.document_path),
        path: l.document_path!,
        source: "Lease",
        building: p?.building_id ? bName.get(p.building_id) ?? null : null,
        period: l.start_date?.slice(0, 4) ?? null,
        sub: p?.unit_number ? `Unit ${p.unit_number}` : null,
        date: l.start_date,
      });
    }
    for (const d of capexDocs) {
      const cp = (d as any).capex_projects;
      out.push({
        id: `cxd-${d.id}`,
        name: d.file_name ?? fileNameFromPath(d.file_path),
        path: d.file_path,
        source: "CAPEX",
        building: cp?.building_id ? bName.get(cp.building_id) ?? null : null,
        period: d.created_at?.slice(0, 7) ?? null,
        sub: cp?.title ? `${cp.title} · ${d.doc_type.replace(/_/g, " ")}` : d.doc_type,
        date: d.created_at,
      });
    }
    for (const p of capexPay) {
      const cp = (p as any).capex_projects;
      out.push({
        id: `cxp-${p.id}`,
        name: fileNameFromPath(p.invoice_path),
        path: p.invoice_path!,
        source: "CAPEX",
        building: cp?.building_id ? bName.get(cp.building_id) ?? null : null,
        period: quarterLabel(p.paid_on),
        sub: `${cp?.title ?? "Project"} · ${p.vendor_name} · Invoice${p.invoice_no ? ` ${p.invoice_no}` : ""}`,
        date: p.paid_on,
      });
    }
    for (const e of opex) {
      out.push({
        id: `opex-${e.id}`,
        name: fileNameFromPath(e.invoice_path),
        path: e.invoice_path!,
        source: "Operating Expense",
        building: bName.get(e.building_id) ?? null,
        period: quarterLabel(e.expense_date),
        sub: `${e.category} · ${e.vendor_name}${e.invoice_no ? ` · ${e.invoice_no}` : ""}`,
        date: e.expense_date,
      });
    }
    for (const d of boardDocs) {
      const m = (d as any).oa_board_members;
      const who = m?.profiles?.full_name ?? "Member";
      out.push({
        id: `bd-${d.id}`,
        name: d.file_name ?? fileNameFromPath(d.file_path),
        path: d.file_path,
        source: "Board",
        building: bName.get(d.building_id) ?? null,
        period: d.created_at?.slice(0, 7) ?? null,
        sub: `${who} · ${d.doc_type.replace(/_/g, " ")}`,
        date: d.created_at,
      });
    }
    for (const p of proxies) {
      out.push({
        id: `pr-${p.id}`,
        name: fileNameFromPath(p.document_url),
        path: p.document_url!,
        source: "AGM Proxy",
        building: bName.get(p.building_id) ?? null,
        period: p.meeting_date?.slice(0, 7) ?? null,
        sub: `Meeting ${p.meeting_date}`,
        date: p.meeting_date,
      });
    }
    for (const t of tickets) {
      const p = (t as any).properties;
      out.push({
        id: `mt-${t.id}`,
        name: fileNameFromPath(t.photo_url),
        path: t.photo_url!,
        source: "Maintenance",
        building: p?.building_id ? bName.get(p.building_id) ?? null : null,
        period: t.created_at?.slice(0, 7) ?? null,
        sub: `${t.title}${p?.unit_number ? ` · Unit ${p.unit_number}` : ""}`,
        date: t.created_at,
      });
    }
    for (const r of rentReceipts) {
      const lease = (r as any).invoices?.leases;
      const prop = lease?.properties;
      out.push({
        id: `rr-${r.id}`,
        name: fileNameFromPath(r.screenshot_url),
        path: r.screenshot_url,
        source: "Rent Receipt",
        building: prop?.building_id ? bName.get(prop.building_id) ?? null : null,
        period: r.created_at?.slice(0, 7) ?? null,
        sub: `${prop?.unit_number ? `Unit ${prop.unit_number} · ` : ""}Ref ${r.reference_number ?? "—"}`,
        date: r.created_at,
      });
    }
    for (const b of reserveStmts) {
      out.push({
        id: `rf-${b.id}`,
        name: fileNameFromPath((b as any).reserve_fund_statement_path),
        path: (b as any).reserve_fund_statement_path!,
        source: "Reserve Fund",
        building: (b as any).name ?? null,
        period: (b as any).reserve_fund_updated_at?.slice(0, 7) ?? null,
        sub: `Bank statement · Closing BHD ${Number((b as any).reserve_fund_balance ?? 0).toFixed(3)}`,
        date: (b as any).reserve_fund_updated_at,
      });
    }

    return out.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  }, [scs, leases, capexDocs, capexPay, opex, boardDocs, proxies, tickets, rentReceipts, reserveStmts, bName]);


  const sources = useMemo(() => {
    const s = new Set<Source>();
    items.forEach((i) => s.add(i.source));
    return Array.from(s);
  }, [items]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (activeSources.size > 0 && !activeSources.has(i.source)) return false;
      if (!q) return true;
      return [i.name, i.source, i.building, i.period, i.sub]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [items, search, activeSources]);

  const [selected, setSelected] = useState<VaultItem | null>(null);

  function isDemoPath(p: string) {
    return /^(seed\/|simulated\/|demo\/)/i.test(p);
  }

  function pdfFor(item: VaultItem): Blob {
    return buildVaultPdf({
      title: item.name?.replace(/\.[a-z0-9]+$/i, "") || `${item.source} document`,
      source: item.source,
      building: item.building,
      period: item.period,
      sub: item.sub,
      date: item.date,
    });
  }

  function safeName(item: VaultItem) {
    const base = `${item.source}-${item.building ?? ""}-${item.period ?? ""}-${item.name ?? ""}`
      .replace(/[^a-zA-Z0-9._-]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "");
    return `${base || "document"}.pdf`;
  }

  async function viewItem(item: VaultItem) {
    if (isDemoPath(item.path) || !item.path) {
      openBlob(pdfFor(item));
      return;
    }
    try {
      if (/^https?:\/\//.test(item.path)) window.open(item.path, "_blank", "noopener");
      else window.open(await getSignedUrl(item.path), "_blank", "noopener");
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/not found|object/i.test(msg)) {
        toast.message("Original file unavailable — generated a summary PDF instead.");
        openBlob(pdfFor(item));
      } else {
        toast.error(msg || "Cannot open file");
      }
    }
  }

  async function downloadItem(item: VaultItem) {
    if (isDemoPath(item.path) || !item.path) {
      downloadBlob(pdfFor(item), safeName(item));
      return;
    }
    try {
      const url = /^https?:\/\//.test(item.path) ? item.path : await getSignedUrl(item.path);
      const res = await fetch(url);
      if (!res.ok) throw new Error("not found");
      const blob = await res.blob();
      downloadBlob(blob, item.name || safeName(item));
    } catch {
      toast.message("Original file unavailable — downloaded a summary PDF instead.");
      downloadBlob(pdfFor(item), safeName(item));
    }
  }

  function toggleSource(s: Source) {
    setActiveSources((prev) => {
      const next = new Set(prev);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });
  }

  return (
    <Card>
      <CardHeader className="space-y-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <FolderOpen className="h-4 w-4" /> Document Vault
          <Badge variant="outline" className="ml-auto font-mono text-xs">
            {filtered.length} / {items.length}
          </Badge>
        </CardTitle>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, building, period…"
            className="pl-8"
          />
        </div>
        <div className="-mx-1 flex flex-wrap gap-1.5 px-1">
          {sources.map((s) => {
            const active = activeSources.has(s);
            return (
              <button
                key={s}
                type="button"
                onClick={() => toggleSource(s)}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs transition-colors",
                  active ? SOURCE_TINT[s] : "border-border bg-muted/40 text-muted-foreground hover:bg-muted",
                )}
              >
                {s}
              </button>
            );
          })}
          {activeSources.size > 0 && (
            <button
              type="button"
              onClick={() => setActiveSources(new Set())}
              className="rounded-full px-2 py-0.5 text-xs text-muted-foreground underline-offset-2 hover:underline"
            >
              Clear
            </button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No documents match your filters.
          </p>
        ) : (
          <ul className="divide-y">
            {filtered.map((i) => (
              <li key={i.id} className="flex items-start gap-3 py-2.5">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <button
                  type="button"
                  onClick={() => setSelected(i)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "rounded-full border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide",
                        SOURCE_TINT[i.source],
                      )}
                    >
                      {i.source}
                    </span>
                    {i.building && (
                      <span className="rounded-full border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {i.building}
                      </span>
                    )}
                    {i.period && (
                      <span className="rounded-full border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {i.period}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-sm font-medium hover:underline">{i.name}</p>
                  {i.sub && (
                    <p className="truncate text-xs text-muted-foreground">{i.sub}</p>
                  )}
                </button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 shrink-0"
                  onClick={() => setSelected(i)}
                  aria-label="Open"
                >
                  <Eye className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-md">
          {selected && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={cn(
                      "rounded-full border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide",
                      SOURCE_TINT[selected.source],
                    )}
                  >
                    {selected.source}
                  </span>
                  {selected.period && (
                    <span className="rounded-full border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {selected.period}
                    </span>
                  )}
                </div>
                <DialogTitle className="mt-2 text-base">{selected.name}</DialogTitle>
                {selected.sub && (
                  <DialogDescription>{selected.sub}</DialogDescription>
                )}
              </DialogHeader>
              <dl className="grid grid-cols-3 gap-y-2 text-sm">
                {selected.building && (
                  <>
                    <dt className="text-muted-foreground">Building</dt>
                    <dd className="col-span-2 font-medium">{selected.building}</dd>
                  </>
                )}
                {selected.period && (
                  <>
                    <dt className="text-muted-foreground">Period</dt>
                    <dd className="col-span-2 font-medium">{selected.period}</dd>
                  </>
                )}
                {selected.date && (
                  <>
                    <dt className="text-muted-foreground">Date</dt>
                    <dd className="col-span-2 font-medium">
                      {new Date(selected.date).toLocaleDateString()}
                    </dd>
                  </>
                )}
                <dt className="text-muted-foreground">Source</dt>
                <dd className="col-span-2 font-medium">{selected.source}</dd>
              </dl>
              <DialogFooter className="gap-2 sm:gap-2">
                <Button variant="outline" onClick={() => downloadItem(selected)}>
                  <Download className="mr-1.5 h-4 w-4" /> Download
                </Button>
                <Button onClick={() => viewItem(selected)}>
                  <Eye className="mr-1.5 h-4 w-4" /> View
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
