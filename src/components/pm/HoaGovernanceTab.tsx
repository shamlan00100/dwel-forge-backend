import { useEffect, useState, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatBHD, bhd } from "@/lib/currency";
import { uploadToVault, getSignedUrl } from "@/lib/storage";
import {
  CheckCircle2, ShieldAlert, Gavel, AlertTriangle, CalendarPlus, Users, Hammer, Plus, Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { DocAttachments } from "./DocAttachments";
import { HoaMaintenanceTab } from "./hoa/HoaMaintenanceTab";


type Building = { id: string; name: string };
type Board = {
  id: string; building_id: string; profile_id: string; role: string;
  good_conduct_status: boolean; is_resident: boolean; full_name?: string;
};
type Backlog = {
  id: string; landlord_id: string; building_id: string;
  total_backlog_amount: number; suggested_monthly_add_on: number;
  plan_duration_months: number; warnings_count: number; is_active: boolean;
  landlord_name?: string;
};
type Meeting = {
  id: string; building_id: string; title: string; scheduled_at: string;
  location: string | null; status: string; agenda: unknown;
};
type Rsvp = { id: string; meeting_id: string; owner_id: string; response: string };
type Capex = {
  id: string; building_id: string; title: string; description: string | null;
  estimated_cost: number; actual_cost: number | null; status: string;
  start_date: string | null; end_date: string | null; contractor_name: string | null;
};
type Property = { id: string; building_id: string; unit_number: string; landlord_id: string | null };
type BoardDoc = { id: string; board_member_id: string; doc_type: string; file_name: string; file_path: string };
type CapexDoc = { id: string; capex_project_id: string; doc_type: string; file_name: string; file_path: string };

const BOARD_ROLES = ["chairman", "vice_chairman", "treasurer", "secretary", "board_member"] as const;
const BOARD_DOC_TYPES = ["appointment_letter", "contract", "good_conduct_certificate", "registration", "other"] as const;
const CAPEX_DOC_TYPES = ["quotation", "approval", "plan", "timetable", "contract", "other"] as const;
const CAPEX_STATUSES = ["proposed", "approved", "in_progress", "completed", "cancelled"] as const;

export function HoaGovernanceTab() {
  const { t } = useTranslation();

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [board, setBoard] = useState<Board[]>([]);
  const [backlogs, setBacklogs] = useState<Backlog[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [rsvps, setRsvps] = useState<Rsvp[]>([]);
  const [capex, setCapex] = useState<Capex[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [boardDocs, setBoardDocs] = useState<BoardDoc[]>([]);
  const [capexDocs, setCapexDocs] = useState<CapexDoc[]>([]);

  const [calcAmount, setCalcAmount] = useState("120");
  const [calcMonths, setCalcMonths] = useState("6");

  // --- AGM meeting form
  const [meetBuilding, setMeetBuilding] = useState("");
  const [meetTitle, setMeetTitle] = useState("Annual General Meeting");
  const [meetAt, setMeetAt] = useState("");
  const [meetLoc, setMeetLoc] = useState("");
  const [meetAgenda, setMeetAgenda] = useState("Review financials\nVote on capex projects\nElect board members");

  // --- Board member form
  const [boardBuilding, setBoardBuilding] = useState("");
  const [boardProfile, setBoardProfile] = useState("");
  const [boardRole, setBoardRole] = useState<typeof BOARD_ROLES[number]>("board_member");
  const [boardResident, setBoardResident] = useState(true);
  const [boardConduct, setBoardConduct] = useState(false);

  // --- Capex form
  const [capexBuilding, setCapexBuilding] = useState("");
  const [capexTitle, setCapexTitle] = useState("");
  const [capexDesc, setCapexDesc] = useState("");
  const [capexCost, setCapexCost] = useState("0.000");
  const [capexContractor, setCapexContractor] = useState("");

  const load = useCallback(async () => {
    const [{ data: bs }, { data: bm }, { data: bl }, { data: ms }, { data: rs }, { data: cx }, { data: pr }, { data: bd }, { data: cd }] =
      await Promise.all([
        supabase.from("buildings").select("id,name"),
        supabase.from("oa_board_members").select("id,building_id,profile_id,role,good_conduct_status,is_resident"),
        supabase.from("hoa_backlog_plans").select("id,landlord_id,building_id,total_backlog_amount,suggested_monthly_add_on,plan_duration_months,warnings_count,is_active"),
        supabase.from("agm_meetings").select("id,building_id,title,scheduled_at,location,status,agenda").order("scheduled_at", { ascending: false }),
        supabase.from("agm_rsvps").select("id,meeting_id,owner_id,response"),
        supabase.from("capex_projects").select("id,building_id,title,description,estimated_cost,actual_cost,status,start_date,end_date,contractor_name").order("created_at", { ascending: false }),
        supabase.from("properties").select("id,building_id,unit_number,landlord_id"),
        supabase.from("oa_board_member_documents").select("id,board_member_id,doc_type,file_name,file_path"),
        supabase.from("capex_documents").select("id,capex_project_id,doc_type,file_name,file_path"),
      ]);
    setBuildings((bs ?? []) as Building[]);
    const props = (pr ?? []) as Property[];
    setProperties(props);
    const ids = Array.from(new Set([
      ...(bm ?? []).map((b) => b.profile_id),
      ...(bl ?? []).map((b) => b.landlord_id),
      ...props.map((p) => p.landlord_id).filter((x): x is string => !!x),
    ]));
    let nameMap = new Map<string, string>();
    if (ids.length) {
      const { data: ps } = await supabase.from("profiles").select("id,full_name").in("id", ids);
      nameMap = new Map((ps ?? []).map((p) => [p.id, p.full_name ?? ""]));
    }
    setBoard((bm ?? []).map((b) => ({ ...b, full_name: nameMap.get(b.profile_id) })));
    setBacklogs((bl ?? []).map((b) => ({ ...b, landlord_name: nameMap.get(b.landlord_id) })));
    setMeetings((ms ?? []) as Meeting[]);
    setRsvps((rs ?? []) as Rsvp[]);
    setCapex((cx ?? []) as Capex[]);
    setBoardDocs((bd ?? []) as BoardDoc[]);
    setCapexDocs((cd ?? []) as CapexDoc[]);
    setOwnerNames(nameMap);
  }, []);
  const [ownerNames, setOwnerNames] = useState<Map<string, string>>(new Map());

  const boardOwnerOptions = useMemo(() => {
    if (!boardBuilding) return [] as { profile_id: string; label: string }[];
    const byOwner = new Map<string, string[]>();
    for (const p of properties) {
      if (p.building_id !== boardBuilding || !p.landlord_id) continue;
      const arr = byOwner.get(p.landlord_id) ?? [];
      arr.push(p.unit_number);
      byOwner.set(p.landlord_id, arr);
    }
    return Array.from(byOwner.entries())
      .map(([profile_id, units]) => ({
        profile_id,
        label: `${ownerNames.get(profile_id) ?? profile_id.slice(0, 8)} — Unit ${units.sort().join(", ")}`,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [boardBuilding, properties, ownerNames]);

  useEffect(() => { void load(); }, [load]);

  const buildingName = useCallback((id: string) => buildings.find((b) => b.id === id)?.name ?? id.slice(0, 6), [buildings]);

  const suggested = useMemo(() => {
    const amt = Number(calcAmount) || 0;
    const m = Math.max(1, Number(calcMonths) || 1);
    return bhd(amt / m);
  }, [calcAmount, calcMonths]);

  const rsvpStats = useCallback((meetingId: string) => {
    const r = rsvps.filter((x) => x.meeting_id === meetingId);
    return {
      accepted: r.filter((x) => x.response === "accepted").length,
      declined: r.filter((x) => x.response === "declined").length,
      tentative: r.filter((x) => x.response === "tentative").length,
      total: r.length,
    };
  }, [rsvps]);

  async function sendWarning(b: Backlog) {
    const { error } = await supabase.from("hoa_backlog_plans").update({ warnings_count: b.warnings_count + 1 }).eq("id", b.id);
    if (error) toast.error(error.message);
    else { toast.success(t("pm.warningSent")); void load(); }
  }

  async function createMeeting() {
    if (!meetBuilding || !meetTitle || !meetAt) return toast.error("Building, title and date required");
    const agendaArr = meetAgenda.split("\n").map((s) => s.trim()).filter(Boolean);
    const { error } = await supabase.from("agm_meetings").insert({
      building_id: meetBuilding, title: meetTitle, scheduled_at: new Date(meetAt).toISOString(),
      location: meetLoc || null, agenda: agendaArr,
    });
    if (error) toast.error(error.message);
    else { toast.success("AGM scheduled"); setMeetTitle("Annual General Meeting"); setMeetAt(""); setMeetLoc(""); void load(); }
  }

  async function updateMeetingStatus(id: string, status: string) {
    const { error } = await supabase.from("agm_meetings").update({ status }).eq("id", id);
    if (error) toast.error(error.message); else void load();
  }

  async function deleteMeeting(id: string) {
    const { error } = await supabase.from("agm_meetings").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Meeting removed"); void load(); }
  }

  async function addBoardMember() {
    if (!boardBuilding || !boardProfile) return toast.error("Building and profile required");
    const { error } = await supabase.from("oa_board_members").insert({
      building_id: boardBuilding, profile_id: boardProfile, role: boardRole,
      is_resident: boardResident, good_conduct_status: boardConduct,
    });
    if (error) toast.error(error.message);
    else { toast.success("Board member added"); setBoardProfile(""); void load(); }
  }

  async function removeBoardMember(id: string) {
    const { error } = await supabase.from("oa_board_members").delete().eq("id", id);
    if (error) toast.error(error.message); else void load();
  }

  async function createCapex() {
    if (!capexBuilding || !capexTitle) return toast.error("Building and title required");
    const { error } = await supabase.from("capex_projects").insert({
      building_id: capexBuilding, title: capexTitle, description: capexDesc || null,
      estimated_cost: bhd(Number(capexCost) || 0), contractor_name: capexContractor || null,
    });
    if (error) toast.error(error.message);
    else { toast.success("Capex project added"); setCapexTitle(""); setCapexDesc(""); setCapexCost("0.000"); setCapexContractor(""); void load(); }
  }

  async function updateCapexStatus(id: string, status: string) {
    const { error } = await supabase.from("capex_projects").update({ status }).eq("id", id);
    if (error) toast.error(error.message); else void load();
  }

  async function deleteCapex(id: string) {
    const { error } = await supabase.from("capex_projects").delete().eq("id", id);
    if (error) toast.error(error.message); else void load();
  }

  async function uploadBoardDoc(member: Board, docType: string, file: File) {
    try {
      const path = await uploadToVault("documents", file);
      const { error } = await supabase.from("oa_board_member_documents").insert({
        board_member_id: member.id, building_id: member.building_id,
        doc_type: docType, file_name: file.name, file_path: path,
        uploaded_by: (await supabase.auth.getUser()).data.user?.id ?? null,
      });
      if (error) throw error;
      toast.success("Document uploaded");
      void load();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Upload failed"); }
  }

  async function deleteBoardDoc(d: BoardDoc) {
    await supabase.storage.from("dwel-vault").remove([d.file_path]);
    const { error } = await supabase.from("oa_board_member_documents").delete().eq("id", d.id);
    if (error) toast.error(error.message); else void load();
  }

  async function uploadCapexDoc(projectId: string, docType: string, file: File) {
    try {
      const path = await uploadToVault("documents", file);
      const { error } = await supabase.from("capex_documents").insert({
        capex_project_id: projectId, doc_type: docType, file_name: file.name, file_path: path,
        uploaded_by: (await supabase.auth.getUser()).data.user?.id ?? null,
      });
      if (error) throw error;
      toast.success("Document uploaded");
      void load();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Upload failed"); }
  }

  async function deleteCapexDoc(d: CapexDoc) {
    await supabase.storage.from("dwel-vault").remove([d.file_path]);
    const { error } = await supabase.from("capex_documents").delete().eq("id", d.id);
    if (error) toast.error(error.message); else void load();
  }

  async function openDoc(path: string) {
    try { window.open(await getSignedUrl(path), "_blank", "noopener"); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Cannot open file"); }
  }

  const inputCls = "w-full rounded-md border bg-background p-2 text-sm";

  return (
    <div className="space-y-4">
      <Alert>
        <Gavel className="h-4 w-4" />
        <AlertTitle>{t("pm.votingCap")}</AlertTitle>
        <AlertDescription>{t("pm.votingCapDesc")}</AlertDescription>
      </Alert>

      <Tabs defaultValue="meetings" className="w-full space-y-4">
        <TabsList className="flex h-auto w-full flex-nowrap overflow-x-auto justify-start gap-1 sm:flex-wrap">
          <TabsTrigger value="meetings">Meetings</TabsTrigger>
          <TabsTrigger value="board">Board</TabsTrigger>
          <TabsTrigger value="capex">CAPEX</TabsTrigger>
          <TabsTrigger value="maintenance">Maintenance</TabsTrigger>
          <TabsTrigger value="backlog">Backlog</TabsTrigger>
        </TabsList>

        <TabsContent value="maintenance" className="space-y-4">
          <HoaMaintenanceTab />
        </TabsContent>

        <TabsContent value="meetings" className="space-y-4">
      {/* AGM MEETINGS */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarPlus className="h-4 w-4" /> AGM meetings
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label>Building</Label>
              <select className={inputCls} value={meetBuilding} onChange={(e) => setMeetBuilding(e.target.value)}>
                <option value="">Select…</option>
                {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div className="space-y-1"><Label>Title</Label><Input value={meetTitle} onChange={(e) => setMeetTitle(e.target.value)} /></div>
            <div className="space-y-1"><Label>Date & time</Label><Input type="datetime-local" value={meetAt} onChange={(e) => setMeetAt(e.target.value)} /></div>
            <div className="space-y-1"><Label>Location</Label><Input value={meetLoc} onChange={(e) => setMeetLoc(e.target.value)} placeholder="Lobby, Tower A" /></div>
            <div className="space-y-1 md:col-span-2">
              <Label>Agenda (one item per line)</Label>
              <Textarea rows={3} value={meetAgenda} onChange={(e) => setMeetAgenda(e.target.value)} />
            </div>
            <div className="md:col-span-2 flex justify-end">
              <Button onClick={createMeeting}><Plus className="mr-1 h-4 w-4" /> Schedule</Button>
            </div>
          </div>

          <div className="space-y-2">
            {meetings.length === 0 ? (
              <p className="text-sm text-muted-foreground">No meetings scheduled.</p>
            ) : meetings.map((m) => {
              const s = rsvpStats(m.id);
              const agenda = Array.isArray(m.agenda) ? (m.agenda as string[]) : [];
              return (
                <div key={m.id} className="rounded-md border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">{m.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {buildingName(m.building_id)} · {new Date(m.scheduled_at).toLocaleString()}{m.location ? ` · ${m.location}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge variant={m.status === "scheduled" ? "default" : m.status === "completed" ? "secondary" : "outline"}>{m.status}</Badge>
                      <select className="rounded-md border bg-background p-1 text-xs" value={m.status} onChange={(e) => void updateMeetingStatus(m.id, e.target.value)}>
                        <option value="scheduled">scheduled</option>
                        <option value="completed">completed</option>
                        <option value="cancelled">cancelled</option>
                      </select>
                      <Button size="icon" variant="ghost" onClick={() => void deleteMeeting(m.id)}><Trash2 className="h-4 w-4" /></Button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs">
                    <Badge variant="secondary">Accepted {s.accepted}</Badge>
                    <Badge variant="outline">Tentative {s.tentative}</Badge>
                    <Badge variant="destructive">Declined {s.declined}</Badge>
                    <Badge variant="outline">Total responses {s.total}</Badge>
                  </div>
                  {agenda.length > 0 && (
                    <ul className="mt-2 list-disc pl-5 text-xs text-muted-foreground">
                      {agenda.map((a, i) => <li key={i}>{a}</li>)}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
        </TabsContent>

        <TabsContent value="board" className="space-y-4">
      {/* OA BOARD */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4" /> {t("pm.boardRegistry")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-5">
            <div className="space-y-1 md:col-span-2">
              <Label>Building</Label>
              <select className={inputCls} value={boardBuilding} onChange={(e) => setBoardBuilding(e.target.value)}>
                <option value="">Select…</option>
                {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div className="space-y-1 md:col-span-2">
              <Label>Owner</Label>
              <select
                className={inputCls}
                value={boardProfile}
                onChange={(e) => setBoardProfile(e.target.value)}
                disabled={!boardBuilding}
              >
                <option value="">
                  {boardBuilding
                    ? boardOwnerOptions.length
                      ? "Select owner…"
                      : "No owners registered for this building"
                    : "Select a building first"}
                </option>
                {boardOwnerOptions.map((o) => (
                  <option key={o.profile_id} value={o.profile_id}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Role</Label>
              <select className={inputCls} value={boardRole} onChange={(e) => setBoardRole(e.target.value as typeof BOARD_ROLES[number])}>
                {BOARD_ROLES.map((r) => <option key={r} value={r}>{r.replace("_", " ")}</option>)}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm md:col-span-2">
              <input type="checkbox" checked={boardResident} onChange={(e) => setBoardResident(e.target.checked)} /> Resident
            </label>
            <label className="flex items-center gap-2 text-sm md:col-span-2">
              <input type="checkbox" checked={boardConduct} onChange={(e) => setBoardConduct(e.target.checked)} /> Good conduct verified
            </label>
            <div className="md:col-span-1 flex justify-end">
              <Button onClick={addBoardMember}><Plus className="mr-1 h-4 w-4" /> Add</Button>
            </div>
          </div>

          {board.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("pm.noBoard")}</p>
          ) : (
            <div className="grid gap-2">
              {board.map((m) => {
                const compliant = m.good_conduct_status && m.is_resident;
                const docs = boardDocs.filter((d) => d.board_member_id === m.id);
                return (
                  <div key={m.id} className="space-y-2 rounded-md border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">{m.full_name ?? m.profile_id.slice(0, 8)}</p>
                        <p className="text-xs text-muted-foreground capitalize">{m.role.replace("_", " ")} · {buildingName(m.building_id)}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge variant={m.is_resident ? "secondary" : "destructive"}>{m.is_resident ? t("pm.resident") : t("pm.nonResident")}</Badge>
                        <Badge variant={m.good_conduct_status ? "secondary" : "destructive"}>
                          {m.good_conduct_status ? <><CheckCircle2 className="mr-1 h-3 w-3" />{t("pm.goodConduct")}</> : <><ShieldAlert className="mr-1 h-3 w-3" />{t("pm.goodConductMissing")}</>}
                        </Badge>
                        <Badge variant={compliant ? "default" : "outline"}>{compliant ? t("pm.reraVerified") : t("pm.reviewNeeded")}</Badge>
                        <Button size="icon" variant="ghost" onClick={() => void removeBoardMember(m.id)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </div>
                    <DocAttachments
                      docs={docs}
                      types={BOARD_DOC_TYPES as readonly string[]}
                      onUpload={(type, file) => void uploadBoardDoc(m, type, file)}
                      onOpen={openDoc}
                      onDelete={(d) => void deleteBoardDoc(d as BoardDoc)}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
        </TabsContent>

        <TabsContent value="capex" className="space-y-4">
      {/* CAPEX */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Hammer className="h-4 w-4" /> Capital expenditure projects
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label>Building</Label>
              <select className={inputCls} value={capexBuilding} onChange={(e) => setCapexBuilding(e.target.value)}>
                <option value="">Select…</option>
                {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div className="space-y-1"><Label>Title</Label><Input value={capexTitle} onChange={(e) => setCapexTitle(e.target.value)} placeholder="Roof waterproofing" /></div>
            <div className="space-y-1"><Label>Estimated cost (BHD)</Label><Input type="number" step="0.001" value={capexCost} onChange={(e) => setCapexCost(e.target.value)} /></div>
            <div className="space-y-1"><Label>Contractor</Label><Input value={capexContractor} onChange={(e) => setCapexContractor(e.target.value)} /></div>
            <div className="space-y-1 md:col-span-2">
              <Label>Description</Label>
              <Textarea rows={2} value={capexDesc} onChange={(e) => setCapexDesc(e.target.value)} />
            </div>
            <div className="md:col-span-2 flex justify-end">
              <Button onClick={createCapex}><Plus className="mr-1 h-4 w-4" /> Add project</Button>
            </div>
          </div>

          {capex.length === 0 ? (
            <p className="text-sm text-muted-foreground">No capex projects yet.</p>
          ) : (
            <div className="space-y-2">
              {capex.map((c) => {
                const docs = capexDocs.filter((d) => d.capex_project_id === c.id);
                return (
                  <div key={c.id} className="space-y-2 rounded-md border p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{c.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {buildingName(c.building_id)} · est. {formatBHD(c.estimated_cost)}{c.contractor_name ? ` · ${c.contractor_name}` : ""}
                        </p>
                        {c.description && <p className="mt-1 text-sm">{c.description}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <Badge variant={c.status === "completed" ? "secondary" : c.status === "cancelled" ? "outline" : "default"}>{c.status.replace("_", " ")}</Badge>
                        <select className="rounded-md border bg-background p-1 text-xs" value={c.status} onChange={(e) => void updateCapexStatus(c.id, e.target.value)}>
                          {CAPEX_STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
                        </select>
                        <Button size="icon" variant="ghost" onClick={() => void deleteCapex(c.id)}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    </div>
                    <DocAttachments
                      docs={docs}
                      types={CAPEX_DOC_TYPES as readonly string[]}
                      onUpload={(type, file) => void uploadCapexDoc(c.id, type, file)}
                      onOpen={openDoc}
                      onDelete={(d) => void deleteCapexDoc(d as CapexDoc)}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
        </TabsContent>

        <TabsContent value="backlog" className="space-y-4">
      {/* BACKLOG */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("pm.backlogAssistant")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2 md:grid-cols-3 md:items-end">
            <div>
              <Label>{t("pm.backlogTotal")} (BHD)</Label>
              <Input type="number" step="0.001" value={calcAmount} onChange={(e) => setCalcAmount(e.target.value)} />
            </div>
            <div>
              <Label>{t("pm.months")}</Label>
              <Input type="number" value={calcMonths} onChange={(e) => setCalcMonths(e.target.value)} />
            </div>
            <p className="text-sm">{t("pm.suggestedMonthly")}: <strong>{formatBHD(suggested)}</strong></p>
          </div>

          {backlogs.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("pm.noBacklog")}</p>
          ) : (
            <div className="space-y-2">
              {backlogs.map((b) => (
                <div key={b.id} className="rounded-md border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">{b.landlord_name ?? b.landlord_id.slice(0, 8)}</p>
                      <p className="text-xs text-muted-foreground">
                        {t("pm.backlogTotal")}: {formatBHD(b.total_backlog_amount)} · {formatBHD(b.suggested_monthly_add_on)} × {b.plan_duration_months}m
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {b.warnings_count >= 3 && (
                        <Badge variant="destructive"><AlertTriangle className="mr-1 h-3 w-3" />{t("pm.dueDirectDebit")}</Badge>
                      )}
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button size="sm" variant="outline">{t("pm.sendWarning")} ({b.warnings_count}/3)</Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader><DialogTitle>{t("pm.sendWarning")}</DialogTitle></DialogHeader>
                          <p className="text-sm">{t("pm.warningConfirm")}</p>
                          <DialogFooter><Button onClick={() => void sendWarning(b)}>{t("common.continue")}</Button></DialogFooter>
                        </DialogContent>
                      </Dialog>
                    </div>
                  </div>
                  <Progress className="mt-2" value={Math.min(100, (b.warnings_count / 3) * 100)} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
