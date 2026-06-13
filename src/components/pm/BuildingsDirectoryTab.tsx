import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BAHRAIN_AREAS } from "@/lib/bahrain-areas";
import { Textarea } from "@/components/ui/textarea";
import { Building2, Copy, Crown, FileUp, Layers, Loader2, Mail, Pencil, Plus, Receipt, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { InviteOwnerDialog } from "./InviteOwnerDialog";
import { ImportBuildingDataDialog } from "./ImportBuildingDataDialog";
import { UnitDetailSheet } from "./UnitDetailSheet";
import { useServerFn } from "@tanstack/react-start";
import { pmResendUnitInvite } from "@/lib/pm-import.functions";

const UNIT_QUOTA = 30;

type Building = {
  id: string;
  name: string;
  address: string;
  area: string | null;
  rera_oa_number: string | null;
  rera_strata_license: string | null;
  building_code: string | null;
  maintenance_coverage_policy: boolean | null;
};

type UnitRow = {
  id: string;
  unit_number: string;
  building_id: string;
  building_name: string;
  status: string;
  landlord_id: string | null;
  landlord_claimed_at: string | null;
};

async function getCurrentPmId(userId: string): Promise<string | null> {
  const { data } = await supabase
    .from("building_manager_pm")
    .select("pm_id")
    .eq("profile_id", userId)
    .maybeSingle();
  return data?.pm_id ?? null;
}

export function BuildingsDirectoryTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [pmId, setPmId] = useState<string | null>(null);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [units, setUnits] = useState<UnitRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Building | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", address: "", area: "", rera_oa_number: "", rera_strata_license: "", maintenance_coverage_policy: false });
  const [inviteUnit, setInviteUnit] = useState<UnitRow | null>(null);
  const [addUnitFor, setAddUnitFor] = useState<Building | null>(null);
  const [newUnitNumber, setNewUnitNumber] = useState("");
  const [addingUnit, setAddingUnit] = useState(false);
  const [bulkFor, setBulkFor] = useState<Building | null>(null);
  const [bulkPrefix, setBulkPrefix] = useState("");
  const [bulkStart, setBulkStart] = useState("1");
  const [bulkEnd, setBulkEnd] = useState("10");
  const [bulkPad, setBulkPad] = useState("0");
  const [bulkPaste, setBulkPaste] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [importFor, setImportFor] = useState<Building | null>(null);
  const [resendingUnitId, setResendingUnitId] = useState<string | null>(null);
  const [activeUnitId, setActiveUnitId] = useState<string | null>(null);
  const resendInvite = useServerFn(pmResendUnitInvite);

  async function handleResend(u: UnitRow) {
    setResendingUnitId(u.id);
    try {
      const res = await resendInvite({ data: { property_id: u.id, role: "landlord" } });
      const url = `${window.location.origin}/accept-invite?token=${res.token}`;
      try {
        await navigator.clipboard.writeText(url);
        toast.success(`Invite link for ${res.email} copied to clipboard`, {
          description: res.reused ? "Reusing existing pending invite." : "Fresh invite minted.",
        });
      } catch {
        toast.success("Invite ready", { description: url });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to resend invite");
    } finally {
      setResendingUnitId(null);
    }
  }

  function rangePreview(): string[] {
    const s = parseInt(bulkStart, 10);
    const e = parseInt(bulkEnd, 10);
    const pad = Math.max(0, parseInt(bulkPad, 10) || 0);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return [];
    if (e - s > 499) return [];
    const out: string[] = [];
    for (let i = s; i <= e; i++) {
      const n = pad > 0 ? String(i).padStart(pad, "0") : String(i);
      out.push(`${bulkPrefix}${n}`);
    }
    return out;
  }

  function pasteList(): string[] {
    return bulkPaste
      .split(/[\r\n,]+/)
      .map((x) => x.trim())
      .filter((x) => x.length > 0 && x.toLowerCase() !== "unit_number");
  }

  async function addUnit() {
    if (!addUnitFor || !newUnitNumber.trim()) return;
    setAddingUnit(true);
    const { error } = await supabase.rpc("pm_add_empty_unit", {
      p_building_id: addUnitFor.id,
      p_unit_number: newUnitNumber.trim(),
    });
    setAddingUnit(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Empty unit created — invite the owner next");
    setNewUnitNumber("");
    setAddUnitFor(null);
    void load();
  }

  async function bulkAdd(numbers: string[]) {
    if (!bulkFor || numbers.length === 0) return;
    if (numbers.length > 500) {
      toast.error("Maximum 500 units per batch");
      return;
    }
    setBulkBusy(true);
    const { data, error } = await supabase.rpc("pm_add_empty_units_bulk", {
      p_building_id: bulkFor.id,
      p_unit_numbers: numbers,
    });
    setBulkBusy(false);
    if (error) { toast.error(error.message); return; }
    const row = Array.isArray(data) ? data[0] : data;
    const created = (row as { created?: number } | null)?.created ?? 0;
    const skipped = (row as { skipped?: number } | null)?.skipped ?? 0;
    toast.success(`Created ${created} units${skipped ? `, skipped ${skipped} duplicates` : ""}`);
    setBulkFor(null);
    setBulkPaste("");
    void load();
  }

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const pid = await getCurrentPmId(user.id);
    setPmId(pid);
    const { data: bs } = await supabase
      .from("buildings")
      .select("id,name,address,area,rera_oa_number,rera_strata_license,building_code,maintenance_coverage_policy")
      .order("created_at", { ascending: true });
    setBuildings((bs ?? []) as Building[]);
    const ids = (bs ?? []).map((b) => b.id);
    if (ids.length) {
      const { data: ps } = await supabase
        .from("properties")
        .select("id,unit_number,building_id,status,landlord_id,landlord_claimed_at")
        .in("building_id", ids)
        .order("unit_number");
      const map = new Map((bs ?? []).map((b) => [b.id, b.name]));
      setUnits(
        (ps ?? []).map((p) => ({
          id: p.id,
          unit_number: p.unit_number,
          building_id: p.building_id,
          building_name: map.get(p.building_id) ?? "—",
          status: p.status,
          landlord_id: p.landlord_id,
          landlord_claimed_at: p.landlord_claimed_at,
        })),
      );
    } else {
      setUnits([]);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  function openAdd() {
    setEditing(null);
    setForm({ name: "", address: "", area: "", rera_oa_number: "", rera_strata_license: "", maintenance_coverage_policy: false });
    setOpen(true);
  }
  function openEdit(b: Building) {
    setEditing(b);
    setForm({
      name: b.name,
      address: b.address,
      area: b.area ?? "",
      rera_oa_number: b.rera_oa_number ?? "",
      rera_strata_license: b.rera_strata_license ?? "",
      maintenance_coverage_policy: b.maintenance_coverage_policy ?? false,
    });
    setOpen(true);
  }

  async function save() {
    if (!pmId) {
      toast.error(t("pm.noPm"));
      return;
    }
    if (!form.name.trim() || !form.address.trim() || !form.rera_oa_number.trim() || !form.area.trim()) {
      toast.error(t("pm.requiredFields"));
      return;
    }
    const payload = {
      pm_id: pmId,
      name: form.name.trim(),
      address: form.address.trim(),
      area: form.area.trim(),
      rera_oa_number: form.rera_oa_number.trim(),
      rera_strata_license: form.rera_strata_license.trim() || null,
      maintenance_coverage_policy: form.maintenance_coverage_policy,
    };
    const { error } = editing
      ? await supabase.from("buildings").update(payload).eq("id", editing.id)
      : await supabase.from("buildings").insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success(t("common.save"));
    setOpen(false);
    void load();
  }

  async function remove(id: string) {
    if (!confirm(t("pm.confirmDelete"))) return;
    const { error } = await supabase.from("buildings").delete().eq("id", id);
    if (error) { toast.error(error.message); return; }
    void load();
  }

  const overQuota = units.length > UNIT_QUOTA;
  const nearQuota = units.length >= UNIT_QUOTA - 5;

  const [setup, setSetup] = useState({ name: "", cr: "", email: "" });

  async function bootstrap() {
    if (!setup.name.trim() || !setup.cr.trim() || !setup.email.trim()) {
      toast.error(t("pm.requiredFields"));
      return;
    }
    const { error } = await supabase.rpc("pm_bootstrap_company", {
      p_name: setup.name.trim(),
      p_cr_number: setup.cr.trim(),
      p_contact_email: setup.email.trim(),
    });
    if (error) { toast.error(error.message); return; }
    toast.success(t("common.save"));
    setSetup({ name: "", cr: "", email: "" });
    void load();
  }

  if (!loading && !pmId) {
    return (
      <Card className="mx-auto max-w-xl border-dashed">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Building2 className="h-4 w-4 text-primary" /> {t("onboarding.pmCompany")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("onboarding.pmCompanyHint")}</p>
          <div className="space-y-2">
            <Label>{t("onboarding.companyName")}</Label>
            <Input value={setup.name} onChange={(e) => setSetup({ ...setup, name: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>{t("onboarding.crNumber")}</Label>
            <Input value={setup.cr} onChange={(e) => setSetup({ ...setup, cr: e.target.value })} placeholder="12345-1" />
          </div>
          <div className="space-y-2">
            <Label>{t("onboarding.contactEmail")}</Label>
            <Input type="email" value={setup.email} onChange={(e) => setSetup({ ...setup, email: e.target.value })} />
          </div>
          <Button className="w-full" onClick={() => void bootstrap()}>{t("common.save")}</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {(overQuota || nearQuota) && (
        <Alert variant={overQuota ? "destructive" : "default"}>
          <Crown className="h-4 w-4" />
          <AlertTitle>
            {overQuota ? t("pm.quotaExceeded") : t("pm.quotaNear")}
          </AlertTitle>
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>{t("pm.quotaUsage", { used: units.length, total: UNIT_QUOTA })}</span>
            <Button size="sm" variant={overQuota ? "secondary" : "default"}>
              {t("pm.upgrade")}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="buildings">
        <TabsList>
          <TabsTrigger value="buildings">{t("nav.buildings")}</TabsTrigger>
          <TabsTrigger value="units">{t("nav.units")}</TabsTrigger>
        </TabsList>

        <TabsContent value="buildings" className="space-y-3">
          <div className="flex justify-end">
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button onClick={openAdd}><Plus className="mr-2 h-4 w-4" />{t("pm.addBuilding")}</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{editing ? t("pm.editBuilding") : t("pm.addBuilding")}</DialogTitle>
                  <DialogDescription>{t("pm.buildingDesc")}</DialogDescription>
                </DialogHeader>
                <Tabs defaultValue="details">
                  <TabsList>
                    <TabsTrigger value="details">Details</TabsTrigger>
                    <TabsTrigger value="policy">Maintenance Policy</TabsTrigger>
                  </TabsList>
                  <TabsContent value="details" className="space-y-3 pt-3">
                    <div>
                      <Label>{t("pm.buildingName")}</Label>
                      <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                    </div>
                    <div>
                      <Label>{t("pm.address")}</Label>
                      <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
                    </div>
                    <div>
                      <Label>{t("pm.area")}</Label>
                      <Select value={form.area} onValueChange={(v) => setForm({ ...form, area: v })}>
                        <SelectTrigger><SelectValue placeholder={t("pm.areaPlaceholder")} /></SelectTrigger>
                        <SelectContent>
                          {BAHRAIN_AREAS.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>{t("pm.reraOa")}</Label>
                      <Input placeholder="OA2026/0620" value={form.rera_oa_number}
                        onChange={(e) => setForm({ ...form, rera_oa_number: e.target.value })} />
                    </div>
                    <div>
                      <Label>{t("pm.strataLicense")}</Label>
                      <Input placeholder="A-12345" value={form.rera_strata_license}
                        onChange={(e) => setForm({ ...form, rera_strata_license: e.target.value })} />
                    </div>
                  </TabsContent>
                  <TabsContent value="policy" className="space-y-3 pt-3">
                    <div className="rounded-md border p-3">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4"
                          checked={form.maintenance_coverage_policy}
                          onChange={(e) => setForm({ ...form, maintenance_coverage_policy: e.target.checked })}
                        />
                        <span className="flex-1 space-y-1">
                          <span className="block text-sm font-medium">Maintenance Coverage Policy</span>
                          <span className="block text-xs text-muted-foreground">
                            <strong>ON</strong>: Building-managed — all unit maintenance routes to the manager.<br />
                            <strong>OFF</strong>: Owner-managed (private) — owners handle their own unit issues via the RFQ marketplace.
                          </span>
                        </span>
                      </label>
                    </div>
                  </TabsContent>
                </Tabs>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setOpen(false)}>{t("common.cancel")}</Button>
                  <Button onClick={save}>{t("common.save")}</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {loading && <p className="text-sm text-muted-foreground">{t("common.loading")}</p>}
            {!loading && buildings.length === 0 && (
              <Card><CardContent className="p-6 text-sm text-muted-foreground">{t("pm.noBuildings")}</CardContent></Card>
            )}
            {buildings.map((b) => (
              <Card key={b.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                  <div className="flex items-start gap-2">
                    <Building2 className="mt-1 h-4 w-4 text-primary" />
                    <div>
                      <CardTitle className="text-base">{b.name}</CardTitle>
                      <p className="mt-1 text-xs text-muted-foreground">{b.address}</p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button size="icon" variant="ghost" onClick={() => openEdit(b)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="icon" variant="ghost" onClick={() => void remove(b.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {b.building_code && (
                    <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/50 p-2">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{t("pm.buildingCode")}</p>
                        <p className="font-mono text-sm">{b.building_code}</p>
                      </div>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => {
                          navigator.clipboard.writeText(b.building_code!);
                          toast.success(t("pm.codeCopied"));
                        }}
                      >
                        <Copy className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {b.area && <Badge variant="secondary">{b.area}</Badge>}
                    {b.rera_oa_number && <Badge variant="secondary">OA {b.rera_oa_number}</Badge>}
                    {b.rera_strata_license && <Badge variant="outline">Strata {b.rera_strata_license}</Badge>}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-muted-foreground">
                      {units.filter((u) => u.building_id === b.id).length} {t("nav.units")}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => { setAddUnitFor(b); setNewUnitNumber(""); }}>
                        <Plus className="mr-1.5 h-3.5 w-3.5" /> Add unit
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => { setBulkFor(b); setBulkPaste(""); }}>
                        <Layers className="mr-1.5 h-3.5 w-3.5" /> Bulk add
                      </Button>
                      <Button size="sm" variant="default" onClick={() => setImportFor(b)}>
                        <FileUp className="mr-1.5 h-3.5 w-3.5" /> Import CSV
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const { data, error } = await supabase.rpc("generate_rent_invoices", { p_property: undefined });
                          if (error) return toast.error(error.message);
                          const row = Array.isArray(data) ? data[0] : data;
                          toast.success(`Generated ${row?.created ?? 0} · skipped ${row?.skipped ?? 0}`);
                        }}
                      >
                        <Receipt className="mr-1.5 h-3.5 w-3.5" /> Generate rent
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="units">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("pm.unitDirectory")}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("pm.unit")}</TableHead>
                    <TableHead>{t("nav.buildings")}</TableHead>
                    <TableHead>{t("pm.status")}</TableHead>
                    <TableHead>Owner</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {units.length === 0 && (
                    <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">{t("pm.noUnits")}</TableCell></TableRow>
                  )}
                  {units.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-mono">{u.unit_number}</TableCell>
                      <TableCell>{u.building_name}</TableCell>
                      <TableCell>
                        <Badge variant={u.status === "vacant" ? "outline" : "secondary"}>{u.status}</Badge>
                      </TableCell>
                      <TableCell>
                        {!u.landlord_id ? (
                          <Badge variant="outline">Unassigned</Badge>
                        ) : u.landlord_claimed_at ? (
                          <Badge variant="secondary">Claimed</Badge>
                        ) : (
                          <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400">
                            Pending claim
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {!u.landlord_id && (
                          <Button size="sm" variant="outline" onClick={() => setInviteUnit(u)}>
                            <Mail className="mr-1.5 h-3.5 w-3.5" /> Invite owner
                          </Button>
                        )}
                        {u.landlord_id && !u.landlord_claimed_at && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={resendingUnitId === u.id}
                            onClick={() => void handleResend(u)}
                          >
                            {resendingUnitId === u.id ? (
                              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Mail className="mr-1.5 h-3.5 w-3.5" />
                            )}
                            Resend invite
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {inviteUnit && (
        <InviteOwnerDialog
          propertyId={inviteUnit.id}
          unitLabel={`${inviteUnit.unit_number} · ${inviteUnit.building_name}`}
          open={!!inviteUnit}
          onOpenChange={(o) => { if (!o) setInviteUnit(null); }}
          onInvited={() => void load()}
        />
      )}

      <Dialog open={!!addUnitFor} onOpenChange={(o) => { if (!o) setAddUnitFor(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add unit to {addUnitFor?.name}</DialogTitle>
            <DialogDescription>
              Create an empty unit. You'll send the owner an invite next; the owner
              picks Resident or Investor after accepting.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Unit number</Label>
            <Input
              value={newUnitNumber}
              onChange={(e) => setNewUnitNumber(e.target.value)}
              placeholder="A-101"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddUnitFor(null)}>Cancel</Button>
            <Button onClick={() => void addUnit()} disabled={addingUnit || !newUnitNumber.trim()}>
              {addingUnit ? "Adding…" : "Create empty unit"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!bulkFor} onOpenChange={(o) => { if (!o) setBulkFor(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Bulk add units to {bulkFor?.name}</DialogTitle>
            <DialogDescription>
              Generate units by range, or paste a list (one per line). Duplicates are skipped.
              Max 500 per batch.
            </DialogDescription>
          </DialogHeader>
          <Tabs defaultValue="range">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="range">Range</TabsTrigger>
              <TabsTrigger value="paste">Paste list</TabsTrigger>
            </TabsList>
            <TabsContent value="range" className="space-y-3 pt-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Prefix</Label>
                  <Input value={bulkPrefix} onChange={(e) => setBulkPrefix(e.target.value)} placeholder="A-" />
                </div>
                <div className="space-y-1.5">
                  <Label>Pad width</Label>
                  <Input type="number" min={0} max={6} value={bulkPad} onChange={(e) => setBulkPad(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Start</Label>
                  <Input type="number" value={bulkStart} onChange={(e) => setBulkStart(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>End</Label>
                  <Input type="number" value={bulkEnd} onChange={(e) => setBulkEnd(e.target.value)} />
                </div>
              </div>
              <div className="rounded-md border bg-muted/40 p-2 text-xs">
                <p className="mb-1 font-medium">
                  Preview ({rangePreview().length}{rangePreview().length === 0 ? " — invalid range" : ""})
                </p>
                <p className="font-mono text-[11px] text-muted-foreground line-clamp-2">
                  {rangePreview().slice(0, 12).join(", ")}{rangePreview().length > 12 ? "…" : ""}
                </p>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setBulkFor(null)}>Cancel</Button>
                <Button
                  onClick={() => void bulkAdd(rangePreview())}
                  disabled={bulkBusy || rangePreview().length === 0}
                >
                  {bulkBusy ? "Creating…" : `Create ${rangePreview().length} units`}
                </Button>
              </DialogFooter>
            </TabsContent>
            <TabsContent value="paste" className="space-y-3 pt-3">
              <div className="space-y-1.5">
                <Label>Unit numbers</Label>
                <Textarea
                  rows={8}
                  value={bulkPaste}
                  onChange={(e) => setBulkPaste(e.target.value)}
                  placeholder={"A-101\nA-102\nA-103\n…"}
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground">
                  {pasteList().length} unit{pasteList().length === 1 ? "" : "s"} detected.
                  Accepts newline or comma separated. A first line of "unit_number" is ignored (CSV header).
                </p>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setBulkFor(null)}>Cancel</Button>
                <Button
                  onClick={() => void bulkAdd(pasteList())}
                  disabled={bulkBusy || pasteList().length === 0}
                >
                  {bulkBusy ? "Creating…" : `Create ${pasteList().length} units`}
                </Button>
              </DialogFooter>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {importFor && (
        <ImportBuildingDataDialog
          open={!!importFor}
          onOpenChange={(o) => { if (!o) setImportFor(null); }}
          buildingId={importFor.id}
          buildingName={importFor.name}
          onImported={() => void load()}
        />
      )}
    </div>
  );
}
