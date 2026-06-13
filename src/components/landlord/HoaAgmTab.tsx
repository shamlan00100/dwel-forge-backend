import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ShieldCheck, ShieldAlert, Check, X, HelpCircle, FileSignature } from "lucide-react";
import { formatBHD } from "@/lib/currency";
import { getSignedUrl } from "@/lib/storage";
import { DocAttachments } from "@/components/pm/DocAttachments";
import { toast } from "sonner";

type Building = { id: string; name: string; rera_oa_number: string | null };
type BoardMember = {
  id: string; building_id: string; role: string;
  good_conduct_status: boolean; is_resident: boolean; profile_id: string;
  profiles: { full_name: string | null } | null;
};
type ResolutionType = "ordinary" | "special" | "termination";
type AgendaItem = { id: string; title: string; resolution_type: ResolutionType };
type Meeting = {
  id: string; building_id: string; title: string; scheduled_at: string;
  location: string | null; status: string; agenda: AgendaItem[];
  is_postponed_session?: boolean;
  voting_status: "not_open" | "open" | "closed";
};

type Rsvp = { id: string; meeting_id: string; response: string; notes: string | null };
type MyVote = { meeting_id: string; agenda_item_id: string; vote: "yes" | "no" | "abstain" };
type MyProxy = { id: string; agm_meeting_id: string | null; status: string };
type OwnerStatusRow = { building_id: string; has_arrears: boolean };
type Capex = {
  id: string; building_id: string; title: string; description: string | null;
  estimated_cost: number; status: string; contractor_name: string | null;
};
type CoOwner = { profile_id: string; full_name: string; units: string };

export function HoaAgmTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [declineFor, setDeclineFor] = useState<Meeting | null>(null);
  const [declineNote, setDeclineNote] = useState("");
  const [proxyOpen, setProxyOpen] = useState<Meeting | null>(null);

  const { data: properties = [] } = useQuery({
    enabled: !!user,
    queryKey: ["landlord-buildings", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("properties").select("building_id, buildings:building_id ( id, name, rera_oa_number )");
      if (error) throw error;
      const map = new Map<string, Building>();
      ((data ?? []) as unknown as { buildings: Building | null }[]).forEach((row) => {
        if (row.buildings) map.set(row.buildings.id, row.buildings);
      });
      return Array.from(map.values());
    },
  });

  const buildingIds = useMemo(() => properties.map((p) => p.id), [properties]);

  const { data: boardMembers = [] } = useQuery<BoardMember[]>({
    enabled: buildingIds.length > 0,
    queryKey: ["board-members", buildingIds.join(",")],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("oa_board_members")
        .select("id, building_id, role, good_conduct_status, is_resident, profile_id, profiles:profile_id ( full_name )")
        .in("building_id", buildingIds);
      if (error) throw error;
      return (data ?? []) as unknown as BoardMember[];
    },
  });

  const { data: meetings = [] } = useQuery<Meeting[]>({
    enabled: buildingIds.length > 0,
    queryKey: ["agm-meetings", buildingIds.join(",")],
    queryFn: async () => {
      const { data, error } = await supabase.from("agm_meetings")
        .select("id,building_id,title,scheduled_at,location,status,agenda,is_postponed_session,voting_status")
        .in("building_id", buildingIds).order("scheduled_at", { ascending: false });
      if (error) throw error;
      return ((data ?? []) as unknown as Meeting[]).map((m) => ({
        ...m,
        agenda: Array.isArray(m.agenda)
          ? (m.agenda as unknown[]).map((r) => {
              if (typeof r === "string") return { id: crypto.randomUUID(), title: r, resolution_type: "ordinary" as ResolutionType };
              const o = r as Partial<AgendaItem>;
              return { id: o.id ?? crypto.randomUUID(), title: String(o.title ?? ""), resolution_type: (o.resolution_type ?? "ordinary") as ResolutionType };
            })
          : [],
      }));
    },
  });

  const { data: myRsvps = [] } = useQuery<Rsvp[]>({
    enabled: !!user && meetings.length > 0,
    queryKey: ["agm-rsvps-mine", user?.id, meetings.map((m) => m.id).join(",")],
    queryFn: async () => {
      const { data, error } = await supabase.from("agm_rsvps")
        .select("id,meeting_id,response,notes").eq("owner_id", user!.id);
      if (error) throw error;
      return (data ?? []) as Rsvp[];
    },
  });

  const meetingIds = meetings.map((m) => m.id);
  const { data: myVotes = [] } = useQuery<MyVote[]>({
    enabled: !!user && meetingIds.length > 0,
    queryKey: ["agm-votes-mine", user?.id, meetingIds.join(",")],
    queryFn: async () => {
      const { data, error } = await supabase.from("agm_votes")
        .select("meeting_id,agenda_item_id,vote").eq("owner_id", user!.id).in("meeting_id", meetingIds);
      if (error) throw error;
      return (data ?? []) as MyVote[];
    },
  });

  const { data: myProxies = [] } = useQuery<MyProxy[]>({
    enabled: !!user && meetingIds.length > 0,
    queryKey: ["agm-proxies-mine", user?.id, meetingIds.join(",")],
    queryFn: async () => {
      const { data, error } = await supabase.from("agm_proxies")
        .select("id,agm_meeting_id,status").eq("owner_id", user!.id).in("agm_meeting_id", meetingIds);
      if (error) throw error;
      return (data ?? []) as MyProxy[];
    },
  });

  const { data: myStatus = [] } = useQuery<OwnerStatusRow[]>({
    enabled: !!user && buildingIds.length > 0,
    queryKey: ["owner-status-mine", user?.id, buildingIds.join(",")],
    queryFn: async () => {
      const { data, error } = await supabase.from("owner_voting_status")
        .select("building_id,has_arrears").eq("landlord_id", user!.id).in("building_id", buildingIds);
      if (error) throw error;
      return (data ?? []) as OwnerStatusRow[];
    },
  });

  const { data: capex = [] } = useQuery<Capex[]>({
    enabled: buildingIds.length > 0,
    queryKey: ["capex", buildingIds.join(",")],
    queryFn: async () => {
      const { data, error } = await supabase.from("capex_projects")
        .select("id,building_id,title,description,estimated_cost,status,contractor_name")
        .in("building_id", buildingIds).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Capex[];
    },
  });

  const capexIds = capex.map((c) => c.id);
  const { data: capexDocs = [] } = useQuery({
    enabled: capexIds.length > 0,
    queryKey: ["capex-docs", capexIds.join(",")],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("capex_documents")
        .select("id,capex_project_id,doc_type,file_name,file_path")
        .in("capex_project_id", capexIds);
      if (error) throw error;
      return data ?? [];
    },
  });

  const boardIds = boardMembers.map((m) => m.id);
  const { data: boardDocs = [] } = useQuery({
    enabled: boardIds.length > 0,
    queryKey: ["board-docs", boardIds.join(",")],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("oa_board_member_documents")
        .select("id,board_member_id,doc_type,file_name,file_path")
        .in("board_member_id", boardIds);
      if (error) throw error;
      return data ?? [];
    },
  });

  const grouped = useMemo(() => properties.map((b) => ({
    building: b,
    members: boardMembers.filter((m) => m.building_id === b.id),
    meetings: meetings.filter((m) => m.building_id === b.id),
    capex: capex.filter((c) => c.building_id === b.id),
  })), [properties, boardMembers, meetings, capex]);

  const rsvpFor = (mid: string) => myRsvps.find((r) => r.meeting_id === mid);

  async function setRsvp(meetingId: string, response: "accepted" | "declined" | "tentative", notes?: string | null) {
    if (!user) return;
    const existing = myRsvps.find((r) => r.meeting_id === meetingId);
    const payload: { response: string; notes?: string | null | null } = { response };
    if (notes !== undefined) payload.notes = notes;
    const { error } = existing
      ? await supabase.from("agm_rsvps").update(payload).eq("id", existing.id)
      : await supabase.from("agm_rsvps").insert({ meeting_id: meetingId, owner_id: user.id, response, notes: notes ?? null });
    if (error) toast.error(error.message);
    else { toast.success("Response saved"); await qc.invalidateQueries({ queryKey: ["agm-rsvps-mine"] }); }
  }

  async function submitDecline() {
    if (!declineFor) return;
    await setRsvp(declineFor.id, "declined", declineNote.trim() || null);
    setDeclineFor(null); setDeclineNote("");
  }

  async function castVote(meetingId: string, agendaItemId: string, vote: "yes" | "no" | "abstain") {
    const { error } = await supabase.rpc("cast_agm_vote", {
      p_meeting_id: meetingId, p_agenda_item_id: agendaItemId, p_vote: vote,
      p_channel: "electronic",
    });
    if (error) toast.error(error.message);
    else { toast.success("Vote recorded"); await qc.invalidateQueries({ queryKey: ["agm-votes-mine"] }); }
  }



  function renderMeetingItem(m: Meeting) {
    const mine = rsvpFor(m.id);
    const status = mine?.response;
    const agenda = m.agenda;
    const hasActiveProxy = myProxies.some((p) => p.agm_meeting_id === m.id && p.status === "active");
    const hasArrears = myStatus.find((s) => s.building_id === m.building_id)?.has_arrears ?? false;
    const votingOpen = m.voting_status === "open";
    const voteFor = (itemId: string) => myVotes.find((v) => v.meeting_id === m.id && v.agenda_item_id === itemId)?.vote;
    return (
      <li key={m.id} className="rounded-md border p-3 text-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-medium flex items-center gap-2">
              {m.title}
              {m.is_postponed_session && <Badge variant="secondary">postponed</Badge>}
            </p>
            <p className="text-xs text-muted-foreground">
              {new Date(m.scheduled_at).toLocaleString()}{m.location ? ` · ${m.location}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-1">
            <Badge variant="outline">{m.status}</Badge>
            <Badge variant={votingOpen ? "default" : "outline"}>voting {m.voting_status.replace("_"," ")}</Badge>
          </div>
        </div>
        {agenda.length > 0 && (
          <ul className="mt-2 space-y-2 text-xs">
            {agenda.map((a) => {
              const my = voteFor(a.id);
              const ordinaryBlocked = a.resolution_type === "ordinary" && hasArrears;
              const blocked = !votingOpen || hasActiveProxy || ordinaryBlocked;
              const reason = !votingOpen
                ? "Voting is not open"
                : hasActiveProxy
                ? "Your proxy holder votes on your behalf"
                : ordinaryBlocked
                ? "You have unpaid service charges past due — cannot vote on ordinary resolutions (Art 59)"
                : "";
              return (
                <li key={a.id} className="rounded-md border p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-foreground">{a.title}</span>
                    {a.resolution_type !== "ordinary" && <Badge variant="outline" className="text-[10px]">{a.resolution_type}</Badge>}
                  </div>
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {(["yes","no","abstain"] as const).map((v) => (
                            <Button
                              key={v}
                              size="sm"
                              variant={my === v ? "default" : "outline"}
                              disabled={blocked}
                              onClick={() => void castVote(m.id, a.id, v)}
                            >{v}</Button>
                          ))}
                          {my && <Badge variant="secondary" className="self-center">your vote: {my}</Badge>}
                        </div>
                      </TooltipTrigger>
                      {blocked && reason && (
                        <TooltipContent><p className="max-w-xs text-xs">{reason}</p></TooltipContent>
                      )}
                    </Tooltip>
                  </TooltipProvider>
                </li>
              );
            })}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {status ? (
            <>
              <Badge
                variant={status === "accepted" ? "secondary" : status === "declined" ? "destructive" : "outline"}
                className="gap-1"
              >
                {status === "accepted" && <Check className="h-3 w-3" />}
                {status === "declined" && <X className="h-3 w-3" />}
                {status === "tentative" && <HelpCircle className="h-3 w-3" />}
                You {status}
              </Badge>
              {status === "declined" && mine?.notes && (
                <span className="text-xs text-muted-foreground">Suggested: {mine.notes}</span>
              )}
              <Button size="sm" variant="ghost" onClick={() => void setRsvp(m.id, "accepted", null)}>Change to accept</Button>
              {status !== "declined" && (
                <Button size="sm" variant="ghost" onClick={() => { setDeclineFor(m); setDeclineNote(mine?.notes ?? ""); }}>Decline instead</Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setProxyOpen(m)}><FileSignature className="mr-1 h-3 w-3" />Assign proxy</Button>
            </>
          ) : (
            <>
              <span className="text-xs text-muted-foreground">Your response:</span>
              <Button size="sm" onClick={() => void setRsvp(m.id, "accepted", null)}><Check className="mr-1 h-3 w-3" />Accept</Button>
              <Button size="sm" variant="outline" onClick={() => void setRsvp(m.id, "tentative", null)}><HelpCircle className="mr-1 h-3 w-3" />Tentative</Button>
              <Button size="sm" variant="outline" onClick={() => { setDeclineFor(m); setDeclineNote(""); }}><X className="mr-1 h-3 w-3" />Decline</Button>
              <Button size="sm" variant="outline" onClick={() => setProxyOpen(m)}><FileSignature className="mr-1 h-3 w-3" />Assign proxy</Button>
            </>
          )}
        </div>
      </li>
    );
  }

  return (
    <div className="space-y-4">
      {grouped.map(({ building, members, meetings: ms, capex: cx }) => (
        <Card key={building.id}>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span>{building.name}</span>
              <Badge variant="outline" className="font-mono text-xs">{building.rera_oa_number ?? t("landlord.noOA")}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="meetings">
              <TabsList className="flex h-auto w-full flex-nowrap overflow-x-auto justify-start gap-1 sm:flex-wrap">
                <TabsTrigger value="meetings">Meetings</TabsTrigger>
                <TabsTrigger value="board">Board</TabsTrigger>
                <TabsTrigger value="capex">CAPEX</TabsTrigger>
              </TabsList>

              <TabsContent value="meetings" className="mt-4">
                {ms.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No meetings scheduled by your property manager.</p>
                ) : (
                  <ul className="space-y-2">{ms.map(renderMeetingItem)}</ul>
                )}
              </TabsContent>

              <TabsContent value="board" className="mt-4">
                {members.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("landlord.noBoard")}</p>
                ) : (
                  <ul className="space-y-2">
                    {members.map((m) => {
                      const compliant = m.good_conduct_status && m.is_resident;
                      const mdocs = boardDocs.filter((d) => d.board_member_id === m.id);
                      return (
                        <li key={m.id} className="space-y-2 rounded-md border p-2 text-sm">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-medium">{m.profiles?.full_name ?? "—"}</p>
                              <p className="text-xs text-muted-foreground capitalize">{m.role.replace("_", " ")}</p>
                            </div>
                            <Badge variant={compliant ? "secondary" : "destructive"} className="gap-1">
                              {compliant ? <ShieldCheck className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />}
                              {compliant ? t("landlord.reraOk") : t("landlord.reraFail")}
                            </Badge>
                          </div>
                          {mdocs.length > 0 && (
                            <DocAttachments
                              docs={mdocs}
                              types={[]}
                              onUpload={() => {}}
                              onOpen={async (p) => {
                                try { window.open(await getSignedUrl(p), "_blank", "noopener"); }
                                catch (e) { toast.error(e instanceof Error ? e.message : "Cannot open file"); }
                              }}
                              readOnly
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </TabsContent>

              <TabsContent value="capex" className="mt-4">
                {cx.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No capital projects yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {cx.map((c) => {
                      const cdocs = capexDocs.filter((d) => d.capex_project_id === c.id);
                      return (
                        <li key={c.id} className="space-y-2 rounded-md border p-2 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="font-medium">{c.title}</p>
                              <p className="text-xs text-muted-foreground">est. {formatBHD(c.estimated_cost)}{c.contractor_name ? ` · ${c.contractor_name}` : ""}</p>
                            </div>
                            <Badge variant="outline">{c.status.replace("_", " ")}</Badge>
                          </div>
                          {c.description && <p className="mt-1 text-xs">{c.description}</p>}
                          {cdocs.length > 0 && (
                            <DocAttachments
                              docs={cdocs}
                              types={[]}
                              onUpload={() => {}}
                              onOpen={async (p) => {
                                try { window.open(await getSignedUrl(p), "_blank", "noopener"); }
                                catch (e) { toast.error(e instanceof Error ? e.message : "Cannot open file"); }
                              }}
                              readOnly
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      ))}

      <Alert>
        <AlertTitle>{t("landlord.capexTitle")}</AlertTitle>
        <AlertDescription>{t("landlord.capexBody")}</AlertDescription>
      </Alert>

      {/* Decline dialog */}
      <Dialog open={!!declineFor} onOpenChange={(o) => { if (!o) { setDeclineFor(null); setDeclineNote(""); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Decline & suggest a time</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">{declineFor?.title}</p>
            <Label htmlFor="decline-note">When would you be available?</Label>
            <Textarea
              id="decline-note"
              value={declineNote}
              onChange={(e) => setDeclineNote(e.target.value)}
              placeholder="e.g. Weekday evenings after 6pm, or Saturday mornings"
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setDeclineFor(null); setDeclineNote(""); }}>Cancel</Button>
            <Button variant="destructive" onClick={() => void submitDecline()}>Decline meeting</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Proxy assignment dialog */}
      {proxyOpen && user && (
        <ProxyDialog
          meeting={proxyOpen}
          ownerId={user.id}
          ownerName={user.user_metadata?.full_name ?? user.email ?? "Owner"}
          onClose={() => setProxyOpen(null)}
          onDone={() => { setProxyOpen(null); }}
        />
      )}
    </div>
  );
}

function ProxyDialog({
  meeting, ownerName, onClose, onDone,
}: {
  meeting: Meeting; ownerId: string; ownerName: string;
  onClose: () => void; onDone: () => void;
}) {
  const [holder, setHolder] = useState<string>("");
  const [votes, setVotes] = useState<Record<string, "yes" | "no" | "abstain">>(() =>
    Object.fromEntries(meeting.agenda.map((a) => [a.id, "abstain" as const])),
  );
  const [signature, setSignature] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: coOwners = [], isLoading } = useQuery<CoOwner[]>({
    queryKey: ["co-owners", meeting.building_id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("list_building_co_owners", { p_building: meeting.building_id });
      if (error) throw error;
      return (data ?? []) as CoOwner[];
    },
  });

  const selected = coOwners.find((c) => c.profile_id === holder);
  const meetingDate = new Date(meeting.scheduled_at).toLocaleString();

  async function submit() {
    if (!holder) { toast.error("Select a proxy holder"); return; }
    if (signature.trim().toLowerCase() !== ownerName.trim().toLowerCase()) {
      toast.error("Type your full name to e-sign");
      return;
    }
    setBusy(true);
    try {
      const votePayload = meeting.agenda.map((a) => ({ agenda_item_id: a.id, vote: votes[a.id] ?? "abstain" }));
      const { error } = await supabase.rpc("assign_agm_proxy", {
        p_meeting_id: meeting.id,
        p_holder_id: holder,
        p_votes: votePayload,
        p_signed_name: signature.trim(),
      });
      if (error) throw error;
      toast.success("Proxy authorization signed");
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    } finally { setBusy(false); }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Assign a proxy</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>Proxy holder (co-owner)</Label>
            <Select value={holder} onValueChange={setHolder} disabled={isLoading}>
              <SelectTrigger><SelectValue placeholder={isLoading ? "Loading owners…" : "Select a co-owner"} /></SelectTrigger>
              <SelectContent>
                {coOwners.length === 0 ? (
                  <div className="p-2 text-xs text-muted-foreground">No other owners found in this building.</div>
                ) : coOwners.map((c) => (
                  <SelectItem key={c.profile_id} value={c.profile_id}>
                    {c.full_name} — Unit {c.units}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Vote instruction per agenda item</Label>
            {meeting.agenda.length === 0 ? (
              <p className="text-xs text-muted-foreground">No agenda items.</p>
            ) : meeting.agenda.map((item) => (
              <div key={item.id} className="rounded-md border p-2 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">{item.title}</p>
                  <Badge variant="outline" className="text-[10px]">{item.resolution_type}</Badge>
                </div>
                <Select
                  value={votes[item.id] ?? "abstain"}
                  onValueChange={(v) => setVotes((cur) => ({ ...cur, [item.id]: v as "yes" | "no" | "abstain" }))}
                >
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="yes">Vote Yes</SelectItem>
                    <SelectItem value="no">Vote No</SelectItem>
                    <SelectItem value="abstain">Abstain</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>

          <div className="rounded-md border bg-muted/30 p-3 text-xs leading-relaxed">
            <p className="font-medium">Proxy Authorization</p>
            <p className="mt-1">
              I, <strong>{ownerName}</strong>, as a registered unit owner, hereby appoint{" "}
              <strong>{selected ? `${selected.full_name} (Unit ${selected.units})` : "[select a co-owner]"}</strong>{" "}
              as my proxy to attend and vote on my behalf at the meeting <em>{meeting.title}</em>{" "}
              scheduled for <strong>{meetingDate}</strong>, in accordance with my instructions above for each agenda item.
              This authorization is valid only for this meeting and is subject to Bahrain Resolution 1/2020 (as amended)
              including the Art 59 one-proxy and 10% caps, and the Art 59 bis / Decision 1/2026 50% cap.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="esign">Type your full name to e-sign</Label>
            <Input
              id="esign"
              value={signature}
              onChange={(e) => setSignature(e.target.value)}
              placeholder={ownerName}
            />
            <p className="text-[11px] text-muted-foreground">
              This is a simple e-signature. DocuSign integration will replace it in a future update.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={() => void submit()} disabled={busy || !holder}>{busy ? "Signing…" : "Sign & submit"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
