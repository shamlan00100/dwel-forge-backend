import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ShieldCheck, ShieldAlert, Check, X, HelpCircle } from "lucide-react";
import { formatBHD, bhd } from "@/lib/currency";
import { uploadToVault, getSignedUrl } from "@/lib/storage";
import { DocAttachments } from "@/components/pm/DocAttachments";
import { toast } from "sonner";

type Building = { id: string; name: string; rera_oa_number: string | null };
type BoardMember = {
  id: string; building_id: string; role: string;
  good_conduct_status: boolean; is_resident: boolean; profile_id: string;
  profiles: { full_name: string | null } | null;
};
type Backlog = {
  id: string; building_id: string; total_backlog_amount: number;
  suggested_monthly_add_on: number; plan_duration_months: number; is_active: boolean;
  direct_debit_status: string;
};
type Meeting = {
  id: string; building_id: string; title: string; scheduled_at: string;
  location: string | null; status: string; agenda: unknown;
};
type Rsvp = { id: string; meeting_id: string; response: string };
type Capex = {
  id: string; building_id: string; title: string; description: string | null;
  estimated_cost: number; status: string; contractor_name: string | null;
};

export function HoaAgmTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [proxyMeeting, setProxyMeeting] = useState<string>("");
  const [proxyHolder, setProxyHolder] = useState("");
  const [vote, setVote] = useState<"yes" | "no" | "abstain">("yes");
  const [proxyFile, setProxyFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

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
        .select("id,building_id,title,scheduled_at,location,status,agenda")
        .in("building_id", buildingIds).order("scheduled_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Meeting[];
    },
  });

  const { data: myRsvps = [] } = useQuery<Rsvp[]>({
    enabled: !!user && meetings.length > 0,
    queryKey: ["agm-rsvps-mine", user?.id, meetings.map((m) => m.id).join(",")],
    queryFn: async () => {
      const { data, error } = await supabase.from("agm_rsvps")
        .select("id,meeting_id,response").eq("owner_id", user!.id);
      if (error) throw error;
      return (data ?? []) as Rsvp[];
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

  const { data: backlogs = [] } = useQuery<Backlog[]>({
    enabled: !!user,
    queryKey: ["hoa-backlog", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("hoa_backlog_plans").select("*").eq("is_active", true);
      if (error) throw error;
      return (data ?? []) as Backlog[];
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

  const rsvpFor = (mid: string) => myRsvps.find((r) => r.meeting_id === mid)?.response;

  async function setRsvp(meetingId: string, response: "accepted" | "declined" | "tentative") {
    if (!user) return;
    const existing = myRsvps.find((r) => r.meeting_id === meetingId);
    const { error } = existing
      ? await supabase.from("agm_rsvps").update({ response }).eq("id", existing.id)
      : await supabase.from("agm_rsvps").insert({ meeting_id: meetingId, owner_id: user.id, response });
    if (error) toast.error(error.message);
    else { toast.success("Response saved"); qc.invalidateQueries({ queryKey: ["agm-rsvps-mine"] }); }
  }

  async function submitProxy() {
    if (!user || !proxyMeeting || !proxyHolder) return;
    const meeting = meetings.find((m) => m.id === proxyMeeting);
    if (!meeting) return;
    setBusy(true);
    try {
      let docPath: string | null = null;
      if (proxyFile) docPath = await uploadToVault("documents", proxyFile);
      const { error } = await supabase.from("agm_proxies").insert({
        building_id: meeting.building_id,
        owner_id: user.id,
        proxy_holder_id: proxyHolder,
        meeting_date: meeting.scheduled_at.slice(0, 10),
        agm_meeting_id: meeting.id,
        agenda_votes: { vote },
        document_url: docPath,
      });
      if (error) throw error;
      toast.success(t("landlord.proxySubmitted"));
      setProxyHolder(""); setProxyFile(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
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
          <CardContent className="space-y-4">
            <div>
              <h4 className="mb-2 text-sm font-medium text-muted-foreground">Upcoming AGM meetings</h4>
              {ms.length === 0 ? (
                <p className="text-sm text-muted-foreground">No meetings scheduled by your property manager.</p>
              ) : (
                <ul className="space-y-2">
                  {ms.map((m) => {
                    const mine = rsvpFor(m.id);
                    const agenda = Array.isArray(m.agenda) ? (m.agenda as string[]) : [];
                    return (
                      <li key={m.id} className="rounded-md border p-3 text-sm">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-medium">{m.title}</p>
                            <p className="text-xs text-muted-foreground">
                              {new Date(m.scheduled_at).toLocaleString()}{m.location ? ` · ${m.location}` : ""}
                            </p>
                          </div>
                          <Badge variant="outline">{m.status}</Badge>
                        </div>
                        {agenda.length > 0 && (
                          <ul className="mt-2 list-disc pl-5 text-xs text-muted-foreground">
                            {agenda.map((a, i) => <li key={i}>{a}</li>)}
                          </ul>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="text-xs text-muted-foreground">Your response:</span>
                          <Button size="sm" variant={mine === "accepted" ? "default" : "outline"} onClick={() => void setRsvp(m.id, "accepted")}><Check className="mr-1 h-3 w-3" />Accept</Button>
                          <Button size="sm" variant={mine === "tentative" ? "default" : "outline"} onClick={() => void setRsvp(m.id, "tentative")}><HelpCircle className="mr-1 h-3 w-3" />Tentative</Button>
                          <Button size="sm" variant={mine === "declined" ? "destructive" : "outline"} onClick={() => void setRsvp(m.id, "declined")}><X className="mr-1 h-3 w-3" />Decline</Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div>
              <h4 className="mb-2 text-sm font-medium text-muted-foreground">{t("landlord.board")}</h4>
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
            </div>

            {cx.length > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-medium text-muted-foreground">Capital projects</h4>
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
              </div>
            )}
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardHeader><CardTitle>{t("landlord.backlogTitle")}</CardTitle></CardHeader>
        <CardContent>
          {backlogs.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("landlord.noBacklog")}</p>
          ) : (
            <ul className="space-y-3">
              {backlogs.map((b) => (
                <li key={b.id} className="rounded-md border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium">{formatBHD(Number(b.total_backlog_amount))} {t("landlord.outstanding")}</p>
                      <p className="text-xs text-muted-foreground">
                        {t("landlord.backlogHelperBody", {
                          amount: bhd(Number(b.suggested_monthly_add_on)).toFixed(3),
                          months: b.plan_duration_months,
                        })}
                      </p>
                    </div>
                    <Badge variant="outline">{b.direct_debit_status}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("landlord.agmProxyTitle")}</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label>Meeting</Label>
            <select className="w-full rounded-md border bg-background p-2 text-sm" value={proxyMeeting} onChange={(e) => setProxyMeeting(e.target.value)}>
              <option value="">{t("common.continue")}…</option>
              {meetings.map((m) => <option key={m.id} value={m.id}>{m.title} — {new Date(m.scheduled_at).toLocaleDateString()}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label>{t("landlord.proxyHolder")}</Label>
            <Input value={proxyHolder} onChange={(e) => setProxyHolder(e.target.value)} placeholder="user-id (uuid)" />
          </div>
          <div className="space-y-2">
            <Label>{t("landlord.vote")}</Label>
            <select className="w-full rounded-md border bg-background p-2 text-sm" value={vote} onChange={(e) => setVote(e.target.value as "yes" | "no" | "abstain")}>
              <option value="yes">{t("landlord.voteYes")}</option>
              <option value="no">{t("landlord.voteNo")}</option>
              <option value="abstain">{t("landlord.voteAbstain")}</option>
            </select>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>{t("landlord.proxyDoc")}</Label>
            <Input type="file" accept="image/*,application/pdf" onChange={(e) => setProxyFile(e.target.files?.[0] ?? null)} />
          </div>
          <div className="md:col-span-2 flex justify-end">
            <Button onClick={submitProxy} disabled={busy || !proxyMeeting || !proxyHolder}>{busy ? t("common.loading") : t("landlord.submitProxy")}</Button>
          </div>
        </CardContent>
      </Card>

      <Alert>
        <AlertTitle>{t("landlord.capexTitle")}</AlertTitle>
        <AlertDescription>{t("landlord.capexBody")}</AlertDescription>
      </Alert>
    </div>
  );
}
