import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { toast } from "sonner";
import { Plus, Sparkles, Package } from "lucide-react";
import { ExtractAssetsDialog } from "./ExtractAssetsDialog";

type Building = { id: string; name: string };
type CapexProject = { id: string; title: string; building_id: string };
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
  const [extractOpen, setExtractOpen] = useState(false);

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
        .select("id, title, building_id")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as CapexProject[];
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

  const filtered = useMemo(
    () => (buildingFilter === "all" ? assets : assets.filter((a) => a.building_id === buildingFilter)),
    [assets, buildingFilter],
  );

  const buildingName = (id: string) => buildings.find((b) => b.id === id)?.name ?? "—";
  const projectTitle = (id: string | null) => (id ? capexProjects.find((p) => p.id === id)?.title ?? id.slice(0, 8) : "—");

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
        {scope === "pm" && (
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setExtractOpen(true)}>
              <Sparkles className="mr-1.5 h-4 w-4" />AI extract from document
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

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Package className="h-4 w-4" />Asset Register
            <Badge variant="secondary" className="ml-2">{filtered.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
          ) : filtered.length === 0 ? (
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
                  {filtered.map((a) => (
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

      {scope === "pm" && extractOpen && (
        <ExtractAssetsDialog
          buildings={buildings}
          capexProjects={capexProjects}
          existingAssets={assets}
          onClose={() => setExtractOpen(false)}
          onSaved={() => { qc.invalidateQueries({ queryKey: ["assets-list"] }); setExtractOpen(false); }}
        />
      )}
    </div>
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
