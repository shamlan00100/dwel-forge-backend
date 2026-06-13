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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Switch } from "@/components/ui/switch";
import { formatBHD, bhd } from "@/lib/currency";
import { uploadToVault, getSignedUrl } from "@/lib/storage";
import {
  CheckCircle2, ShieldAlert, Gavel, AlertTriangle, CalendarPlus, Users, Hammer, Plus, Trash2,
  Clock, Vote,
} from "lucide-react";
import { toast } from "sonner";
import { DocAttachments } from "./DocAttachments";
import { HoaMaintenanceTab } from "./hoa/HoaMaintenanceTab";

type Building = { id: string; name: string };
type Board = {
  id: string; building_id: string; profile_id: string; role: string;
  good_conduct_status: boolean; is_resident: boolean; full_name?: string;
  term_start: string | null; term_end: string | null; created_at?: string;
};
type Backlog = {
  id: string; landlord_id: string; building_id: string;
  total_backlog_amount: number; suggested_monthly_add_on: number;
  plan_duration_months: number; warnings_count: number; is_active: boolean;
  landlord_name?: string;
};

type ResolutionType = "ordinary" | "special" | "termination";
type AgendaItem = { id: string; title: string; resolution_type: ResolutionType };
type Meeting = {
  id: string; building_id: string; title: string; scheduled_at: string;
  location: string | null; status: string; agenda: AgendaItem[];
  quorum_met: boolean | null; is_postponed_session: boolean;
  parent_meeting_id: string | null; minutes_path: string | null;
  voting_status: "not_open" | "open" | "closed";
};
type Rsvp = { id: string; meeting_id: string; owner_id: string; response: string };
type Proxy = {
  id: string; agm_meeting_id: string | null; building_id: string;
  owner_id: string; proxy_holder_id: string; status: string;
  agenda_votes: unknown;
};
type AgmVote = { id: string; meeting_id: string; agenda_item_id: string; owner_id: string; vote: "yes" | "no" | "abstain"; channel: "electronic" | "in_person" };
type Capex = {
  id: string; building_id: string; title: string; description: string | null;
  estimated_cost: number; actual_cost: number | null; status: string;
  start_date: string | null; end_date: string | null; contractor_name: string | null;
};
type Property = { id: string; building_id: string; unit_number: string; landlord_id: string | null; area_sqm: number | null };
type OwnerStatus = { building_id: string; landlord_id: string; units_count: number; total_area_sqm: number; has_arrears: boolean };
type BoardDoc = { id: string; board_member_id: string; doc_type: string; file_name: string; file_path: string };
type CapexDoc = { id: string; capex_project_id: string; doc_type: string; file_name: string; file_path: string };

const BOARD_ROLES = ["chairman", "vice_chairman", "treasurer", "secretary", "board_member"] as const;
const BOARD_DOC_TYPES = ["appointment_letter", "contract", "good_conduct_certificate", "registration", "other"] as const;
const CAPEX_DOC_TYPES = ["quotation", "approval", "plan", "timetable", "contract", "other"] as const;
const CAPEX_STATUSES = ["proposed", "approved", "in_progress", "completed", "cancelled"] as const;
const RESOLUTION_TYPES: ResolutionType[] = ["ordinary", "special", "termination"];

function newAgendaItem(title = ""): AgendaItem {
  return { id: crypto.randomUUID(), title, resolution_type: "ordinary" };
}
function normalizeAgenda(raw: unknown): AgendaItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((r) => {
    if (typeof r === "string") return { id: crypto.randomUUID(), title: r, resolution_type: "ordinary" as const };
    const o = r as Partial<AgendaItem>;
    return {
      id: o.id ?? crypto.randomUUID(),
      title: String(o.title ?? ""),
      resolution_type: (o.resolution_type ?? "ordinary") as ResolutionType,
    };
  });
}

export function HoaGovernanceTab() {
  const { t } = useTranslation();

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [board, setBoard] = useState<Board[]>([]);
  const [backlogs, setBacklogs] = useState<Backlog[]>([]);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [rsvps, setRsvps] = useState<Rsvp[]>([]);
  const [proxies, setProxies] = useState<Proxy[]>([]);
  const [votes, setVotes] = useState<AgmVote[]>([]);
  const [capex, setCapex] = useState<Capex[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [ownerStatuses, setOwnerStatuses] = useState<OwnerStatus[]>([]);
  const [boardDocs, setBoardDocs] = useState<BoardDoc[]>([]);
  const [capexDocs, setCapexDocs] = useState<CapexDoc[]>([]);
  const [ownerNames, setOwnerNames] = useState<Map<string, string>>(new Map());

  const [calcAmount, setCalcAmount] = useState("120");
  const [calcMonths, setCalcMonths] = useState("6");

  // --- AGM meeting form
  const [meetBuilding, setMeetBuilding] = useState("");
  const [meetTitle, setMeetTitle] = useState("Annual General Meeting");
  const [meetAt, setMeetAt] = useState("");
  const [meetLoc, setMeetLoc] = useState("");
  const [agendaItems, setAgendaItems] = useState<AgendaItem[]>([
    newAgendaItem("Review financials"),
    newAgendaItem("Vote on capex projects"),
    newAgendaItem("Elect board members"),
  ]);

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
    const [
      { data: bs }, { data: bm }, { data: bl }, { data: ms }, { data: rs },
      { data: px }, { data: cx }, { data: pr }, { data: ov }, { data: bd }, { data: cd },
      { data: vt },
    ] = await Promise.all([
      supabase.from("buildings").select("id,name"),
      supabase.from("oa_board_members").select("id,building_id,profile_id,role,good_conduct_status,is_resident,term_start,term_end,created_at"),
      supabase.from("hoa_backlog_plans").select("id,landlord_id,building_id,total_backlog_amount,suggested_monthly_add_on,plan_duration_months,warnings_count,is_active"),
      supabase.from("agm_meetings").select("id,building_id,title,scheduled_at,location,status,agenda,quorum_met,is_postponed_session,parent_meeting_id,minutes_path,voting_status").order("scheduled_at", { ascending: false }),
      supabase.from("agm_rsvps").select("id,meeting_id,owner_id,response"),
      supabase.from("agm_proxies").select("id,agm_meeting_id,building_id,owner_id,proxy_holder_id,status,agenda_votes"),
      supabase.from("capex_projects").select("id,building_id,title,description,estimated_cost,actual_cost,status,start_date,end_date,contractor_name").order("created_at", { ascending: false }),
      supabase.from("properties").select("id,building_id,unit_number,landlord_id,area_sqm"),
      supabase.from("owner_voting_status").select("building_id,landlord_id,units_count,total_area_sqm,has_arrears"),
      supabase.from("oa_board_member_documents").select("id,board_member_id,doc_type,file_name,file_path"),
      supabase.from("capex_documents").select("id,capex_project_id,doc_type,file_name,file_path"),
      supabase.from("agm_votes").select("id,meeting_id,agenda_item_id,owner_id,vote,channel"),
    ]);
    setBuildings((bs ?? []) as Building[]);
    const props = (pr ?? []) as Property[];
    setProperties(props);
    const ids = Array.from(new Set([
      ...((bm ?? []) as { profile_id: string }[]).map((b) => b.profile_id),
      ...((bl ?? []) as { landlord_id: string }[]).map((b) => b.landlord_id),
      ...props.map((p) => p.landlord_id).filter((x): x is string => !!x),
    ]));
    let nameMap = new Map<string, string>();
    if (ids.length) {
      const { data: ps } = await supabase.from("profiles").select("id,full_name").in("id", ids);
      nameMap = new Map(((ps ?? []) as { id: string; full_name: string | null }[]).map((p) => [p.id, p.full_name ?? ""]));
    }
    setBoard(((bm ?? []) as Board[]).map((b) => ({ ...b, full_name: nameMap.get(b.profile_id) })));
    setBacklogs(((bl ?? []) as Backlog[]).map((b) => ({ ...b, landlord_name: nameMap.get(b.landlord_id) })));
    setMeetings(((ms ?? []) as unknown as Meeting[]).map((m) => ({ ...m, agenda: normalizeAgenda(m.agenda) })));
    setRsvps((rs ?? []) as Rsvp[]);
    setProxies((px ?? []) as Proxy[]);
    setCapex((cx ?? []) as Capex[]);
    setOwnerStatuses((ov ?? []) as OwnerStatus[]);
    setBoardDocs((bd ?? []) as BoardDoc[]);
    setCapexDocs((cd ?? []) as CapexDoc[]);
    setOwnerNames(nameMap);
    setVotes((vt ?? []) as AgmVote[]);
  }, []);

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

  async function sendWarning(b: Backlog) {
    const { error } = await supabase.from("hoa_backlog_plans").update({ warnings_count: b.warnings_count + 1 }).eq("id", b.id);
    if (error) toast.error(error.message);
    else { toast.success(t("pm.warningSent")); void load(); }
  }

  async function createMeeting() {
    if (!meetBuilding || !meetTitle || !meetAt) return toast.error("Building, title and date required");
    const items = agendaItems.map((a) => ({ ...a, title: a.title.trim() })).filter((a) => a.title);
    if (items.length === 0) return toast.error("Add at least one agenda item");
    const { error } = await supabase.from("agm_meetings").insert({
      building_id: meetBuilding, title: meetTitle, scheduled_at: new Date(meetAt).toISOString(),
      location: meetLoc || null, agenda: items as unknown as never,
    });
    if (error) toast.error(error.message);
    else {
      toast.success("AGM scheduled");
      setMeetTitle("Annual General Meeting"); setMeetAt(""); setMeetLoc("");
      setAgendaItems([newAgendaItem()]);
      void load();
    }
  }

  async function updateMeetingStatus(id: string, status: string) {
    const { error } = await supabase.from("agm_meetings").update({ status }).eq("id", id);
    if (error) toast.error(error.message); else void load();
  }

  async function deleteMeeting(id: string) {
    const { error } = await supabase.from("agm_meetings").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Meeting removed"); void load(); }
  }

  async function setVotingStatus(id: string, status: "not_open" | "open" | "closed") {
    const { error } = await supabase.rpc("set_agm_voting_status", { p_meeting_id: id, p_status: status });
    if (error) toast.error(error.message); else { toast.success(`Voting ${status.replace("_"," ")}`); void load(); }
  }

  async function recordInPersonVote(meetingId: string, agendaItemId: string, ownerId: string, vote: "yes" | "no" | "abstain") {
    const { error } = await supabase.rpc("cast_agm_vote", {
      p_meeting_id: meetingId, p_agenda_item_id: agendaItemId, p_vote: vote,
      p_channel: "in_person", p_owner_id: ownerId,
    });
    if (error) toast.error(error.message); else { toast.success("Vote recorded"); void load(); }
  }



  async function setQuorumMet(id: string, value: boolean) {
    const { error } = await supabase.from("agm_meetings").update({ quorum_met: value }).eq("id", id);
    if (error) toast.error(error.message); else void load();
  }

  async function postponeMeeting(m: Meeting) {
    const suggested = new Date(new Date(m.scheduled_at).getTime() + 7 * 24 * 60 * 60 * 1000);
    const input = window.prompt(
      `Schedule postponed session (Art 61 — 7 days minimum recommended). Format: YYYY-MM-DDTHH:MM`,
      suggested.toISOString().slice(0, 16),
    );
    if (!input) return;
    const dt = new Date(input);
    if (isNaN(dt.getTime())) return toast.error("Invalid date");
    const { error } = await supabase.rpc("create_postponed_session", {
      p_meeting_id: m.id, p_scheduled_at: dt.toISOString(), p_location: "",
    });
    if (error) toast.error(error.message); else { toast.success("Postponed session created"); void load(); }
  }

  async function addBoardMember() {
    if (!boardBuilding || !boardProfile) return toast.error("Building and profile required");

    if (boardRole === "treasurer") {
      const prior = board
        .filter((b) => b.building_id === boardBuilding && b.profile_id === boardProfile && b.role === "treasurer")
        .sort((a, b) => (b.term_end ?? "").localeCompare(a.term_end ?? ""))[0];
      if (prior) {
        const ok = window.confirm(
          `Heads up (Art 50): ${ownerNames.get(boardProfile) ?? "this profile"} held treasurer in the prior term (ended ${prior.term_end ?? "?"}). Consecutive treasurer terms are discouraged. Continue?`,
        );
        if (!ok) return;
      }
    }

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

  const noticeWarning = useMemo(() => {
    if (!meetAt) return null;
    const days = (new Date(meetAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
    return days < 14
      ? `Resolution 1/2020 Art 52 requires at least 14 days written notice to owners (currently ${Math.max(0, Math.floor(days))} days).`
      : null;
  }, [meetAt]);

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

                <div className="space-y-2 md:col-span-2">
                  <Label>Agenda items (set resolution type per Art 63/64/89)</Label>
                  {agendaItems.map((item, idx) => (
                    <div key={item.id} className="flex flex-wrap items-center gap-2">
                      <Input
                        className="min-w-[180px] flex-1"
                        value={item.title}
                        onChange={(e) => {
                          const v = e.target.value;
                          setAgendaItems((cur) => cur.map((c, i) => (i === idx ? { ...c, title: v } : c)));
                        }}
                        placeholder={`Agenda item ${idx + 1}`}
                      />
                      <select
                        className="rounded-md border bg-background p-2 text-sm"
                        value={item.resolution_type}
                        onChange={(e) => {
                          const v = e.target.value as ResolutionType;
                          setAgendaItems((cur) => cur.map((c, i) => (i === idx ? { ...c, resolution_type: v } : c)));
                        }}
                      >
                        {RESOLUTION_TYPES.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                      <Button size="icon" variant="ghost" onClick={() => setAgendaItems((cur) => cur.filter((_, i) => i !== idx))}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button size="sm" variant="outline" onClick={() => setAgendaItems((cur) => [...cur, newAgendaItem()])}>
                    <Plus className="mr-1 h-4 w-4" /> Add item
                  </Button>
                </div>

                {noticeWarning && (
                  <div className="md:col-span-2">
                    <Alert variant="default" className="border-amber-500/50">
                      <Clock className="h-4 w-4" />
                      <AlertTitle>Short notice warning</AlertTitle>
                      <AlertDescription className="text-xs">{noticeWarning}</AlertDescription>
                    </Alert>
                  </div>
                )}

                <div className="md:col-span-2 flex justify-end">
                  <Button onClick={createMeeting}><Plus className="mr-1 h-4 w-4" /> Schedule</Button>
                </div>
              </div>

              <div className="space-y-2">
                {meetings.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No meetings scheduled.</p>
                ) : meetings.map((m) => (
                  <MeetingCard
                    key={m.id}
                    meeting={m}
                    properties={properties}
                    ownerStatuses={ownerStatuses}
                    rsvps={rsvps}
                    proxies={proxies}
                    votes={votes.filter((v) => v.meeting_id === m.id)}
                    ownerNames={ownerNames}
                    buildingName={buildingName(m.building_id)}
                    onDelete={() => void deleteMeeting(m.id)}
                    onStatusChange={(s) => void updateMeetingStatus(m.id, s)}
                    onQuorumSet={(v) => void setQuorumMet(m.id, v)}
                    onPostpone={() => void postponeMeeting(m)}
                    onSetVoting={(s) => void setVotingStatus(m.id, s)}
                    onRecordVote={(itemId, ownerId, vote) => void recordInPersonVote(m.id, itemId, ownerId, vote)}
                  />
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="board" className="space-y-4">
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
                        ? boardOwnerOptions.length ? "Select owner…" : "No owners registered for this building"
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
                    const expired = m.term_end ? new Date(m.term_end) < new Date() : false;
                    return (
                      <div key={m.id} className="space-y-2 rounded-md border p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-medium">{m.full_name ?? m.profile_id.slice(0, 8)}</p>
                            <p className="text-xs text-muted-foreground capitalize">
                              {m.role.replace("_", " ")} · {buildingName(m.building_id)}
                              {m.term_start && m.term_end ? ` · term ${m.term_start} → ${m.term_end}` : ""}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            {expired && (
                              <Badge variant="destructive" className="gap-1">
                                <AlertTriangle className="h-3 w-3" /> term ended — re-election due (Art 40)
                              </Badge>
                            )}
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

// ---- Meeting card with quorum + per-item tally + postpone ----

function MeetingCard({
  meeting, properties, ownerStatuses, rsvps, proxies, votes, ownerNames,
  buildingName, onDelete, onStatusChange, onQuorumSet, onPostpone,
  onSetVoting, onRecordVote,
}: {
  meeting: Meeting;
  properties: Property[];
  ownerStatuses: OwnerStatus[];
  rsvps: Rsvp[];
  proxies: Proxy[];
  votes: AgmVote[];
  ownerNames: Map<string, string>;
  buildingName: string;
  onDelete: () => void;
  onStatusChange: (s: string) => void;
  onQuorumSet: (v: boolean) => void;
  onPostpone: () => void;
  onSetVoting: (s: "not_open" | "open" | "closed") => void;
  onRecordVote: (agendaItemId: string, ownerId: string, vote: "yes" | "no" | "abstain") => void;
}) {
  const [weighted, setWeighted] = useState(false);

  const bldgProps = properties.filter((p) => p.building_id === meeting.building_id);
  const bldgOwners = ownerStatuses.filter((o) => o.building_id === meeting.building_id);
  const totalOwners = bldgOwners.length;
  const totalArea = bldgProps.reduce((s, p) => s + (Number(p.area_sqm) || 0), 0);
  const hasIncompleteArea = bldgProps.some((p) => p.landlord_id && (p.area_sqm === null || Number(p.area_sqm) === 0));

  const accepted = new Set(
    rsvps.filter((r) => r.meeting_id === meeting.id && r.response === "accepted").map((r) => r.owner_id),
  );
  const activeProxies = proxies.filter((p) => p.agm_meeting_id === meeting.id && p.status === "active");
  const proxyGrantors = new Set(activeProxies.map((p) => p.owner_id));
  const electronicVoters = new Set(votes.filter((v) => v.channel === "electronic").map((v) => v.owner_id));
  const presentOwners = new Set<string>([...accepted, ...proxyGrantors, ...electronicVoters]);

  const required = Math.ceil(totalOwners * 0.5);
  const quorumOk = presentOwners.size >= required;

  const isPostponed = meeting.is_postponed_session;

  function ownerWeight(landlord_id: string): { raw: number; capped: number; wasCapped: boolean } {
    const own = bldgOwners.find((o) => o.landlord_id === landlord_id);
    const area = Number(own?.total_area_sqm ?? 0);
    const share = totalArea > 0 ? area / totalArea : 0;
    const capped = Math.min(share, 0.5);
    return { raw: share, capped, wasCapped: share > 0.5 };
  }

  // owner_id -> all building owners (for in-person voting controls)
  const ownerList = bldgOwners.map((o) => ({
    id: o.landlord_id,
    name: ownerNames.get(o.landlord_id) ?? o.landlord_id.slice(0, 6),
  }));

  // Compute per-agenda-item tally — one vote per owner max; proxy grantors counted via proxy only.
  const itemTallies = meeting.agenda.map((item) => {
    const eligibleArrears = item.resolution_type === "ordinary";
    type Voter = { owner_id: string; vote: "yes" | "no" | "abstain"; channel: "electronic" | "in_person" | "proxy" };
    const byOwner = new Map<string, Voter>();

    // Proxies first (authoritative for grantor)
    for (const p of activeProxies) {
      const o = bldgOwners.find((x) => x.landlord_id === p.owner_id);
      if (eligibleArrears && o?.has_arrears) continue;
      const av = (p.agenda_votes as { votes?: { agenda_item_id: string; vote: "yes" | "no" | "abstain" }[] } | null) ?? null;
      const entry = av?.votes?.find((v) => v.agenda_item_id === item.id);
      byOwner.set(p.owner_id, { owner_id: p.owner_id, vote: entry?.vote ?? "abstain", channel: "proxy" });
    }
    // Direct votes (skip if owner already counted via proxy)
    for (const v of votes.filter((vv) => vv.agenda_item_id === item.id)) {
      if (byOwner.has(v.owner_id)) continue;
      const o = bldgOwners.find((x) => x.landlord_id === v.owner_id);
      if (eligibleArrears && o?.has_arrears) continue;
      byOwner.set(v.owner_id, { owner_id: v.owner_id, vote: v.vote, channel: v.channel });
    }

    const voters = Array.from(byOwner.values());
    let yes = 0, no = 0, abstain = 0;
    let yesWeight = 0;
    let chElectronic = 0, chInPerson = 0, chProxy = 0;
    const cappedOwners: string[] = [];
    for (const v of voters) {
      if (weighted) {
        const w = ownerWeight(v.owner_id);
        if (w.wasCapped) cappedOwners.push(v.owner_id);
        if (v.vote === "yes") yesWeight += w.capped;
      }
      if (v.vote === "yes") yes++;
      else if (v.vote === "no") no++;
      else abstain++;
      if (v.channel === "electronic") chElectronic++;
      else if (v.channel === "in_person") chInPerson++;
      else chProxy++;
    }
    const cast = yes + no;
    const ordinaryPass = cast > 0 && yes > no;
    const specialPass = weighted
      ? (totalArea > 0 && (yesWeight / totalArea) >= 0.6 && (voters.length > 0 && yes / voters.length >= 0.6))
      : (voters.length > 0 && yes / voters.length >= 0.6);
    const terminationPass = weighted
      ? (totalArea > 0 && (yesWeight / totalArea) >= 0.9 && (voters.length > 0 && yes / voters.length >= 0.9))
      : (voters.length > 0 && yes / voters.length >= 0.9);
    const pass =
      item.resolution_type === "ordinary" ? ordinaryPass
      : item.resolution_type === "special" ? specialPass
      : terminationPass;
    const threshold =
      item.resolution_type === "ordinary" ? "majority of votes cast (Art 63)"
      : item.resolution_type === "special" ? "≥60% area + ≥60% owners (Art 64)"
      : "≥90% area + ≥90% owners (Art 89)";
    return { item, yes, no, abstain, voters: voters.length, pass, threshold, cappedOwners,
             chElectronic, chInPerson, chProxy, voterRecords: voters };
  });


  return (
    <div className="rounded-md border p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium flex items-center gap-2">
            {meeting.title}
            {isPostponed && <Badge variant="secondary">postponed session</Badge>}
          </p>
          <p className="text-xs text-muted-foreground">
            {buildingName} · {new Date(meeting.scheduled_at).toLocaleString()}{meeting.location ? ` · ${meeting.location}` : ""}
          </p>
          {isPostponed && (
            <p className="text-xs text-muted-foreground mt-1">Postponed session — any attendance valid (Art 61)</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Badge variant={meeting.status === "scheduled" ? "default" : meeting.status === "completed" ? "secondary" : "outline"}>{meeting.status}</Badge>
          <select className="rounded-md border bg-background p-1 text-xs" value={meeting.status} onChange={(e) => onStatusChange(e.target.value)}>
            <option value="scheduled">scheduled</option>
            <option value="completed">completed</option>
            <option value="cancelled">cancelled</option>
          </select>
          {!isPostponed && (
            <Button size="sm" variant="outline" onClick={onPostpone}>
              <Clock className="mr-1 h-3 w-3" /> Postpone (Art 61)
            </Button>
          )}
          <Badge variant={meeting.voting_status === "open" ? "default" : "outline"} className="gap-1">
            <Vote className="h-3 w-3" /> voting {meeting.voting_status.replace("_"," ")}
          </Badge>
          {meeting.voting_status !== "open" ? (
            <Button size="sm" variant="outline" onClick={() => onSetVoting("open")}>Open voting</Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => onSetVoting("closed")}>Close voting</Button>
          )}
          <Button size="icon" variant="ghost" onClick={onDelete}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>

      {/* Quorum */}
      <div className="mt-3 rounded-md border bg-muted/30 p-2 text-xs space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">Quorum (Art 61):</span>
          <span>{presentOwners.size} present (RSVP {accepted.size} + proxies {proxyGrantors.size} + electronic votes {electronicVoters.size}) of {totalOwners} owners — need {required}</span>
          {isPostponed ? (
            <Badge variant="secondary">postponed — any attendance valid</Badge>
          ) : (
            <Badge variant={quorumOk ? "secondary" : "destructive"}>{quorumOk ? "met" : "not met"}</Badge>
          )}
          <div className="ml-auto flex items-center gap-2">
            <Label className="text-xs">PM quorum decision:</Label>
            <select
              className="rounded-md border bg-background p-1 text-xs"
              value={meeting.quorum_met === null ? "" : meeting.quorum_met ? "yes" : "no"}
              onChange={(e) => onQuorumSet(e.target.value === "yes")}
            >
              <option value="">unset</option>
              <option value="yes">met</option>
              <option value="no">not met</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tally mode toggle */}
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
        <Vote className="h-3 w-3" />
        <span className="font-medium">Vote tally:</span>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="flex items-center gap-2">
                <Switch checked={weighted} onCheckedChange={setWeighted} disabled={hasIncompleteArea || totalArea === 0} />
                <Label className="text-xs">weighted by vote ratio (Art 63)</Label>
              </span>
            </TooltipTrigger>
            {(hasIncompleteArea || totalArea === 0) && (
              <TooltipContent>
                <p className="max-w-xs text-xs">Weighted mode disabled — at least one owner's unit has NULL or zero area. Fill in unit areas to enable.</p>
              </TooltipContent>
            )}
          </Tooltip>
        </TooltipProvider>
        {hasIncompleteArea && (
          <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-300">
            <AlertTriangle className="mr-1 h-3 w-3" /> entitlement data incomplete — proxy cap not enforced
          </Badge>
        )}
      </div>

      {/* Per-item tally */}
      {itemTallies.length > 0 ? (
        <ul className="mt-2 space-y-2">
          {itemTallies.map((it) => (
            <li key={it.item.id} className="rounded-md border p-2 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium text-sm">{it.item.title}</p>
                  <p className="text-muted-foreground">type: {it.item.resolution_type} · threshold: {it.threshold}</p>
                </div>
                <Badge variant={it.pass ? "secondary" : "outline"}>{it.pass ? "PASS" : "FAIL / pending"}</Badge>
              </div>
              <div className="mt-1 flex flex-wrap gap-2">
                <Badge variant="secondary">Yes {it.yes}</Badge>
                <Badge variant="outline">No {it.no}</Badge>
                <Badge variant="outline">Abstain {it.abstain}</Badge>
                <Badge variant="outline">Eligible voters {it.voters}</Badge>
                <Badge variant="outline">electronic {it.chElectronic}</Badge>
                <Badge variant="outline">in person {it.chInPerson}</Badge>
                <Badge variant="outline">via proxy {it.chProxy}</Badge>
                {it.cappedOwners.length > 0 && weighted && (
                  <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-300">
                    {it.cappedOwners.length} owner(s) capped at 50% (Decision 1/2026)
                  </Badge>
                )}
                {it.item.resolution_type === "ordinary" && (
                  <Badge variant="outline">arrears excluded (Art 59)</Badge>
                )}
              </div>
              {it.cappedOwners.length > 0 && weighted && (
                <p className="mt-1 text-muted-foreground">
                  Capped: {it.cappedOwners.map((id) => ownerNames.get(id) ?? id.slice(0, 6)).join(", ")}
                </p>
              )}
              {meeting.voting_status === "open" && (
                <div className="mt-2 space-y-1 border-t pt-2">
                  <p className="text-[11px] font-medium text-muted-foreground">Record in-person vote (Art 61)</p>
                  <div className="flex flex-wrap items-center gap-1">
                    <select
                      id={`vote-owner-${meeting.id}-${it.item.id}`}
                      className="rounded-md border bg-background p-1 text-xs"
                      defaultValue=""
                    >
                      <option value="">Select owner…</option>
                      {ownerList.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                    </select>
                    {(["yes","no","abstain"] as const).map((v) => (
                      <Button key={v} size="sm" variant="outline" onClick={() => {
                        const sel = document.getElementById(`vote-owner-${meeting.id}-${it.item.id}`) as HTMLSelectElement | null;
                        const ownerId = sel?.value ?? "";
                        if (!ownerId) { toast.error("Select an owner"); return; }
                        onRecordVote(it.item.id, ownerId, v);
                      }}>{v}</Button>
                    ))}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">No agenda items.</p>
      )}
    </div>
  );
}
