import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Sparkles, AlertTriangle } from "lucide-react";
import { extractAssetsFromDocument, type ExtractedAsset } from "@/lib/asset-extraction.functions";

type Building = { id: string; name: string };
type CapexProject = { id: string; title: string; building_id: string };
type ExistingAsset = { id: string; building_id: string; name: string; category: string | null };

type Row = ExtractedAsset & { add: boolean; duplicateOf?: ExistingAsset };

function normalize(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function findDuplicate(item: ExtractedAsset, buildingId: string, existing: ExistingAsset[]): ExistingAsset | undefined {
  const n = normalize(item.name);
  const c = normalize(item.category ?? "");
  return existing.find((a) => {
    if (a.building_id !== buildingId) return false;
    const an = normalize(a.name);
    const ac = normalize(a.category ?? "");
    if (an === n) return true;
    if (n && an.includes(n)) return true;
    if (an && n.includes(an)) return true;
    if (c && ac && c === ac && (an.includes(n.split(" ")[0] ?? "") || n.includes(an.split(" ")[0] ?? ""))) return true;
    return false;
  });
}

export function ExtractAssetsDialog({
  buildings, capexProjects, existingAssets, onClose, onSaved,
  initialCapexId,
}: {
  buildings: Building[];
  capexProjects: CapexProject[];
  existingAssets: ExistingAsset[];
  onClose: () => void;
  onSaved: () => void;
  initialCapexId?: string;
}) {
  const { user } = useAuth();
  const extractFn = useServerFn(extractAssetsFromDocument);

  const initial = initialCapexId ? capexProjects.find((p) => p.id === initialCapexId) : undefined;
  const [capexId, setCapexId] = useState<string>(initialCapexId ?? "");
  const [buildingId, setBuildingId] = useState<string>(initial?.building_id ?? buildings[0]?.id ?? "");
  const [text, setText] = useState("");
  const [running, setRunning] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [saving, setSaving] = useState(false);

  const projectsForBuilding = capexProjects.filter((p) => !buildingId || p.building_id === buildingId);

  async function runExtract() {
    if (!capexId) { toast.error("Pick a CAPEX project"); return; }
    if (!buildingId) { toast.error("Pick a building"); return; }
    if (text.trim().length < 10) { toast.error("Paste the quote/invoice text"); return; }
    setRunning(true);
    try {
      const result = await extractFn({ data: { documentText: text } });
      const next: Row[] = (result.assets ?? []).map((a) => ({
        ...a,
        add: true,
        duplicateOf: findDuplicate(a, buildingId, existingAssets),
      }));
      setRows(next);
      if (next.length === 0) toast.message("No assets detected", { description: "Only expenses were found in the document." });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Extraction failed");
    } finally {
      setRunning(false);
    }
  }

  function toggleRow(i: number, add: boolean) {
    setRows((prev) => prev?.map((r, idx) => (idx === i ? { ...r, add } : r)) ?? null);
  }

  async function handleDecision(i: number, decision: "link" | "new" | "ignore") {
    if (!rows) return;
    const row = rows[i];
    const dup = row.duplicateOf;
    if (decision === "ignore") {
      toggleRow(i, false);
      setRows((prev) => prev?.map((r, idx) => (idx === i ? { ...r, duplicateOf: undefined, add: false } : r)) ?? null);
      return;
    }
    if (decision === "link" && dup) {
      try {
        const { error } = await supabase.from("asset_cost_history").insert({
          asset_id: dup.id,
          capex_project_id: capexId || null,
          amount: row.estimated_cost ?? 0,
          description: row.name,
          source: "invoice",
          created_by: user?.id ?? null,
        });
        if (error) throw error;
        toast.success(`Linked to existing ${dup.name}`);
        setRows((prev) => prev?.filter((_, idx) => idx !== i) ?? null);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Failed to link");
      }
      return;
    }
    if (decision === "new") {
      setRows((prev) => prev?.map((r, idx) => (idx === i ? { ...r, duplicateOf: undefined, add: true } : r)) ?? null);
    }
  }

  async function commit() {
    if (!rows || !capexId || !buildingId) return;
    const toAdd = rows.filter((r) => r.add && !r.duplicateOf);
    const pendingDup = rows.find((r) => r.add && r.duplicateOf);
    if (pendingDup) {
      toast.error("Resolve duplicate warnings first");
      return;
    }
    if (toAdd.length === 0) { toast.message("Nothing to add"); return; }
    setSaving(true);
    try {
      const payload = toAdd.map((r) => {
        const warrantyMonths = r.warranty_months;
        const warranty_until = warrantyMonths
          ? new Date(Date.now() + warrantyMonths * 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
          : null;
        return {
          building_id: buildingId,
          capex_project_id: capexId,
          name: r.name,
          category: r.category ?? null,
          status: warranty_until ? "warranty" : "active",
          install_date: new Date().toISOString().slice(0, 10),
          useful_life_years: r.useful_life_years ?? null,
          warranty_until,
          cost: r.estimated_cost ?? null,
          created_by: user?.id ?? null,
        };
      });
      const { error } = await supabase.from("assets").insert(payload);
      if (error) throw error;
      toast.success(`${toAdd.length} asset(s) added to register`);
      onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Sparkles className="h-4 w-4" />Extract assets from document</DialogTitle>
        </DialogHeader>

        {!rows ? (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Building</Label>
              <Select value={buildingId} onValueChange={(v) => { setBuildingId(v); setCapexId(""); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{buildings.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Parent CAPEX project</Label>
              <Select value={capexId} onValueChange={setCapexId}>
                <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                <SelectContent>
                  {projectsForBuilding.map((p) => <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Quote / invoice text</Label>
              <Textarea
                rows={10}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste the line items from the quote or invoice here…"
              />
              <p className="text-xs text-muted-foreground">
                The AI will classify each line as an asset (with a lifecycle) or an expense (labor, delivery, consumables).
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Review the extracted items. Toggle to include in the register. Duplicate warnings let you link, add as new, or ignore.
            </p>
            {rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No assets detected.</p>
            ) : rows.map((r, i) => (
              <div key={i} className={`rounded-lg border p-3 ${r.duplicateOf ? "border-amber-500/50 bg-amber-500/5" : ""}`}>
                <div className="flex items-start gap-3">
                  <Checkbox
                    checked={r.add && !r.duplicateOf}
                    disabled={!!r.duplicateOf}
                    onCheckedChange={(v) => toggleRow(i, !!v)}
                  />
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{r.name}</span>
                      {r.category && <Badge variant="secondary">{r.category}</Badge>}
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                      {r.estimated_cost != null && <span>Est. cost: {r.estimated_cost}</span>}
                      {r.useful_life_years != null && <span>Life: {r.useful_life_years} yrs</span>}
                      {r.warranty_months != null && <span>Warranty: {r.warranty_months} mo</span>}
                    </div>
                    {r.duplicateOf && (
                      <div className="mt-2 space-y-2 rounded-md bg-background p-2">
                        <div className="flex items-center gap-2 text-xs">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                          <span>Looks similar to existing asset <strong>{r.duplicateOf.name}</strong>{r.duplicateOf.category ? ` (${r.duplicateOf.category})` : ""}</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button size="sm" variant="outline" onClick={() => void handleDecision(i, "link")}>Link / update</Button>
                          <Button size="sm" variant="outline" onClick={() => handleDecision(i, "new")}>Add as new</Button>
                          <Button size="sm" variant="ghost" onClick={() => handleDecision(i, "ignore")}>Ignore</Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={running || saving}>Cancel</Button>
          {!rows ? (
            <Button onClick={() => void runExtract()} disabled={running}>
              <Sparkles className="mr-1.5 h-4 w-4" />{running ? "Analyzing…" : "Analyze with AI"}
            </Button>
          ) : (
            <Button onClick={() => void commit()} disabled={saving}>
              {saving ? "Saving…" : "Add selected to register"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
