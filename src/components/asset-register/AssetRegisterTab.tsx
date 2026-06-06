import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { formatBHD } from "@/lib/currency";
import { toast } from "sonner";
import { Plus, Sparkles, Package, Check, X, Loader2 } from "lucide-react";
import { extractAssetsFromCapex } from "@/lib/asset-extraction.functions";

type Building = { id: string; name: string };
type CapexProject = { id: string; title: string; building_id: string; document_path: string | null; attachment_count: number };
type Asset = {
  id: string;
  building_id: string;
  capex_project_id: string | null;
  name: string;
  category: string | null;
  status: string;
  install_date: string | null;
  useful_life_years: number | null;
  warranty_until: string | null;
  vendor_name: string | null;
  cost: number | null;
};

export function AssetRegisterTab({ scope }: { scope: "pm" | "owner" }) {
  const qc = useQueryClient();
  const [buildingFilter, setBuildingFilter] = useState<string>("all");
  const [addOpen, setAddOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  const { data: buildings = [] } = useQuery<Building[]>({
    queryKey: ["asset-buildings", scope],
    queryFn: async () => {
      if (scope === "owner") {
        const { data, error } = await supabase
          .from("properties")
          .select("building_id, buildings:building_id(id, name)")
          .not("building_id", "is", null);
        if (error) throw error;
        const map = new Map<string, Building>();
        (data ?? []).forEach((r: any) => {
          if (r.buildings) map.set(r.buildings.id, { id: r.buildings.id, name: r.buildings.name });
        });
        return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
      }
      const { data, error } = await supabase.from("buildings").select("id, name").order("name");
      if (error) throw error;
      return (data ?? []) as Building[];
    },
  });

  const { data: capexProjects = [] } = useQuery<CapexProject[]>({
    queryKey: ["asset-capex"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("capex_projects")
        .select("id, title, building_id, document_path, capex_attachments(id)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r: any) => ({
        id: r.id, title: r.title, building_id: r.building_id, document_path: r.document_path,
        attachment_count: Array.isArray(r.capex_attachments) ? r.capex_attachments.length : 0,
      })) as CapexProject[];
    },
  });


  const { data: assets = [], isLoading } = useQuery<Asset[]>({
    queryKey: ["assets-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assets")
        .select("id, building_id, capex_project_id, name, category, status, install_date, useful_life_years, warranty_until, vendor_name, cost")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r: any) => ({ ...r, cost: r.cost == null ? null : Number(r.cost) })) as Asset[];
    },
  });

  const extractFnAuto = useServerFn(extractAssetsFromCapex);
  const autoRan = useRef(false);
  const [autoScanning, setAutoScanning] = useState(false);

  useEffect(() => {
    if (scope !== "pm") return;
    if (autoRan.current) return;
    if (capexProjects.length === 0) return;
    autoRan.current = true;

    (async () => {
      const projectIds = capexProjects.map((p) => p.id);
      const [{ data: scannedRows }, { data: paymentRows }, { data: attachmentRows }] = await Promise.all([
        supabase.from("capex_scanned_documents").select("capex_project_id, path").in("capex_project_id", projectIds),
        supabase.from("capex_payments").select("capex_project_id, invoice_path").in("capex_project_id", projectIds),
        supabase.from("capex_attachments").select("capex_project_id, path").in("capex_project_id", projectIds),
      ]);

      const scannedByProject = new Map<string, Set<string>>();
      (scannedRows ?? []).forEach((r: any) => {
        if (!scannedByProject.has(r.capex_project_id)) scannedByProject.set(r.capex_project_id, new Set());
        scannedByProject.get(r.capex_project_id)!.add(r.path);
      });
      const pathsByProject = new Map<string, Set<string>>();
      const add = (id: string, p?: string | null) => {
        if (!p) return;
        if (!pathsByProject.has(id)) pathsByProject.set(id, new Set());
        pathsByProject.get(id)!.add(p);
      };
      capexProjects.forEach((p) => add(p.id, p.document_path));
      (paymentRows ?? []).forEach((r: any) => add(r.capex_project_id, r.invoice_path));
      (attachmentRows ?? []).forEach((r: any) => add(r.capex_project_id, r.path));

      const needsScan: string[] = [];
      pathsByProject.forEach((paths, projectId) => {
        const scanned = scannedByProject.get(projectId) ?? new Set();
        for (const p of paths) {
          if (!scanned.has(p)) { needsScan.push(projectId); break; }
        }
      });

      if (needsScan.length === 0) return;
      setAutoScanning(true);
      let totalStaged = 0;
      let projectsScanned = 0;
      for (const id of needsScan) {
        try {
          const r = await extractFnAuto({ data: { capexProjectId: id } });
          totalStaged += r.staged;
          if (r.files_processed > 0) projectsScanned++;
        } catch {
          // skip failures silently in auto mode
        }
      }
      setAutoScanning(false);
      if (totalStaged > 0) {
        toast.success("New assets detected", {
          description: `${totalStaged} item(s) staged for review across ${projectsScanned} CAPEX project(s).`,
        });
        qc.invalidateQueries({ queryKey: ["assets-list"] });
      }
    })();
  }, [scope, capexProjects, extractFnAuto, qc]);


  const scoped = useMemo(
    () => (buildingFilter === "all" ? assets : assets.filter((a) => a.building_id === buildingFilter)),
    [assets, buildingFilter],
  );
  const pending = scoped.filter((a) => a.status === "pending");
  const live = scoped.filter((a) => a.status !== "pending");

  const buildingName = (id: string) => buildings.find((b) => b.id === id)?.name ?? "—";
  const projectTitle = (id: string | null) => (id ? capexProjects.find((p) => p.id === id)?.title ?? id.slice(0, 8) : "—");

  async function approve(a: Asset) {
    const { error } = await supabase
      .from("assets")
      .update({ status: a.warranty_until ? "warranty" : "active", install_date: new Date().toISOString().slice(0, 10) })
      .eq("id", a.id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Approved: ${a.name}`);
    qc.invalidateQueries({ queryKey: ["assets-list"] });
  }

  async function reject(a: Asset) {
    const { error } = await supabase.from("assets").delete().eq("id", a.id);
    if (error) { toast.error(error.message); return; }
    toast.success(`Rejected: ${a.name}`);
    qc.invalidateQueries({ queryKey: ["assets-list"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Select value={buildingFilter} onValueChange={setBuildingFilter}>
            <SelectTrigger className="w-[220px]"><SelectValue placeholder="Filter by building" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All buildings</SelectItem>
              {buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {scope === "pm" && autoScanning && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />Auto-scanning new CAPEX documents…
          </div>
        )}
        {scope === "pm" && (
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setScanOpen(true)}>
              <Sparkles className="mr-1.5 h-4 w-4" />Scan CAPEX document
            </Button>
            <Dialog open={addOpen} onOpenChange={setAddOpen}>
              <DialogTrigger asChild>
                <Button><Plus className="mr-1.5 h-4 w-4" />Add asset</Button>
              </DialogTrigger>
              <AddAssetDialog
                buildings={buildings}
                capexProjects={capexProjects}
                onClose={() => setAddOpen(false)}
                onSaved={() => { qc.invalidateQueries({ queryKey: ["assets-list"] }); setAddOpen(false); }}
              />
            </Dialog>
          </div>
        )}
      </div>

      {scope === "pm" && pending.length > 0 && (
        <Card className="border-amber-500/50">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-amber-600" />Pending review
              <Badge variant="secondary" className="ml-2">{pending.length}</Badge>
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Items the AI extracted from CAPEX documents. Approve to add to the register, reject to discard.
            </p>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {pending.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                  <div className="flex-1 min-w-[200px]">
                    <div className="font-medium">{a.name}</div>
                    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground mt-0.5">
                      {a.category && <span>{a.category}</span>}
                      <span>· {buildingName(a.building_id)}</span>
                      <span>· {projectTitle(a.capex_project_id)}</span>
                      {a.cost != null && <span>· {formatBHD(a.cost)}</span>}
                      {a.useful_life_years && <span>· {a.useful_life_years} yrs</span>}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => void approve(a)}>
                      <Check className="mr-1 h-3.5 w-3.5" />Approve
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void reject(a)}>
                      <X className="mr-1 h-3.5 w-3.5" />Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Package className="h-4 w-4" />Asset Register
            <Badge variant="secondary" className="ml-2">{live.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
          ) : live.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No assets tracked yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Asset</TableHead>
                    <TableHead>Building</TableHead>
                    <TableHead>CAPEX project</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Installed</TableHead>
                    <TableHead className="text-right">Useful life</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {live.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell>
                        <div className="font-medium">{a.name}</div>
                        {a.category && <div className="text-xs text-muted-foreground">{a.category}</div>}
                      </TableCell>
                      <TableCell className="text-xs">{buildingName(a.building_id)}</TableCell>
                      <TableCell className="text-xs">{projectTitle(a.capex_project_id)}</TableCell>
                      <TableCell>
                        <Badge variant={a.status === "warranty" ? "default" : a.status === "retired" ? "outline" : "secondary"}>
                          {a.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">{a.install_date ?? "—"}</TableCell>
                      <TableCell className="text-right text-xs">{a.useful_life_years ? `${a.useful_life_years} yrs` : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {scope === "pm" && scanOpen && (
        <ScanCapexDialog
          capexProjects={capexProjects}
          onClose={() => setScanOpen(false)}
          onDone={() => { qc.invalidateQueries({ queryKey: ["assets-list"] }); setScanOpen(false); }}
        />
      )}
    </div>
  );
}

function ScanCapexDialog({
  capexProjects, onClose, onDone,
}: {
  capexProjects: CapexProject[];
  onClose: () => void;
  onDone: () => void;
}) {
  const extractFn = useServerFn(extractAssetsFromCapex);
  const eligible = capexProjects.filter((p) => p.document_path || p.attachment_count > 0);
  const [capexId, setCapexId] = useState<string>(eligible[0]?.id ?? "");
  const [running, setRunning] = useState(false);

  async function run() {
    if (!capexId) { toast.error("Pick a CAPEX project with an attached document"); return; }
    setRunning(true);
    try {
      const result = await extractFn({ data: { capexProjectId: capexId } });
      if (result.files_processed === 0 && result.skipped_already_scanned > 0) {
        toast.info("Nothing new to scan", {
          description: `All ${result.skipped_already_scanned} attached document(s) have already been processed.`,
        });
      } else {
        const bits = [
          `${result.staged} asset(s) staged for review`,
          `${result.skipped_expenses} expense line(s) filtered`,
          `${result.skipped_low_value} item(s) under BHD ${result.threshold_bhd} filtered`,
        ];
        if (result.skipped_already_scanned > 0) {
          bits.push(`${result.skipped_already_scanned} document(s) skipped (already scanned)`);
        }
        toast.success("Scan complete", { description: bits.join(" · ") });
      }
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Extraction failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !running && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4" />Scan CAPEX document</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            The AI reads the quote/invoice already attached to a CAPEX project, extracts physical assets, and stages them for your review.
            Installation fees, labor, and items under BHD 100 are filtered automatically.
          </p>
          <div className="space-y-1.5">
            <Label>CAPEX project</Label>
            <Select value={capexId} onValueChange={setCapexId}>
              <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
              <SelectContent>
                {eligible.length === 0 ? (
                  <div className="p-2 text-xs text-muted-foreground">No CAPEX projects with attached documents.</div>
                ) : eligible.map((p) => <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={running}>Cancel</Button>
          <Button onClick={() => void run()} disabled={running || !capexId}>
            {running ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" />Scanning…</> : <><Sparkles className="mr-1.5 h-4 w-4" />Scan with AI</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddAssetDialog({
  buildings, capexProjects, onClose, onSaved,
}: {
  buildings: Building[];
  capexProjects: CapexProject[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { user } = useAuth();
  const [buildingId, setBuildingId] = useState(buildings[0]?.id ?? "");
  const [capexId, setCapexId] = useState<string>("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [installDate, setInstallDate] = useState("");
  const [life, setLife] = useState("");
  const [vendor, setVendor] = useState("");
  const [cost, setCost] = useState("");
  const [saving, setSaving] = useState(false);

  const filteredProjects = capexProjects.filter((p) => !buildingId || p.building_id === buildingId);

  async function save() {
    if (!buildingId || !name) { toast.error("Building and name are required"); return; }
    setSaving(true);
    try {
      const { error } = await supabase.from("assets").insert({
        building_id: buildingId,
        capex_project_id: capexId || null,
        name,
        category: category || null,
        status: "active",
        install_date: installDate || null,
        useful_life_years: life ? Number(life) : null,
        vendor_name: vendor || null,
        cost: cost ? Number(cost) : null,
        created_by: user?.id ?? null,
      });
      if (error) throw error;
      toast.success("Asset added");
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent className="max-w-md">
      <DialogHeader><DialogTitle>Add asset</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label>Building</Label>
          <Select value={buildingId} onValueChange={setBuildingId}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Parent CAPEX project (optional)</Label>
          <Select value={capexId} onValueChange={setCapexId}>
            <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
            <SelectContent>
              {filteredProjects.map((p) => <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5"><Label>Asset name</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5"><Label>Category</Label><Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. HVAC" /></div>
          <div className="space-y-1.5"><Label>Vendor</Label><Input value={vendor} onChange={(e) => setVendor(e.target.value)} /></div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5"><Label>Install date</Label><Input type="date" value={installDate} onChange={(e) => setInstallDate(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Useful life (yrs)</Label><Input type="number" min="0" value={life} onChange={(e) => setLife(e.target.value)} /></div>
          <div className="space-y-1.5"><Label>Cost (BHD)</Label><Input type="number" step="0.001" value={cost} onChange={(e) => setCost(e.target.value)} /></div>
        </div>
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
      </DialogFooter>
    </DialogContent>
  );
}
