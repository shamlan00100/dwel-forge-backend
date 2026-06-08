import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Home, KeyRound, DoorOpen, Copy, CheckCircle2, Share2, FileText, Ruler, Mail } from "lucide-react";
import { toast } from "sonner";
import { LeaseDetailsDialog } from "./LeaseDetailsDialog";
import { InviteOwnerDialog } from "@/components/pm/InviteOwnerDialog";

type Property = {
  id: string;
  unit_number: string;
  unit_key: string | null;
  building_id: string;
  is_leased: boolean;
  is_owner_occupied: boolean;
  is_vacant_and_seeking: boolean;
  status: "vacant" | "occupied" | "maintenance";
  area_sqm: number | null;
  buildings: { name: string; address: string } | null;
};

type Lease = { property_id: string; tenant_id: string };
type Mode = "owner" | "leased" | "vacant";

function modeOf(p: Property): Mode {
  if (p.is_owner_occupied) return "owner";
  if (p.is_leased) return "leased";
  return "vacant";
}

export function PropertiesPanel() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [savingId, setSavingId] = useState<string | null>(null);
  const [leaseFor, setLeaseFor] = useState<{ id: string; label: string } | null>(null);
  const [inviteFor, setInviteFor] = useState<{ id: string; label: string } | null>(null);

  const { data: properties = [], isLoading } = useQuery<Property[]>({
    enabled: !!user,
    queryKey: ["landlord-properties", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("properties")
        .select("id, unit_number, unit_key, building_id, is_leased, is_owner_occupied, is_vacant_and_seeking, status, area_sqm, buildings:building_id ( name, address )");
      if (error) throw error;
      return (data ?? []) as unknown as Property[];
    },
  });

  const { data: leases = [] } = useQuery<Lease[]>({
    enabled: !!user && properties.length > 0,
    queryKey: ["landlord-leases", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("leases")
        .select("property_id, tenant_id")
        .in("property_id", properties.map((p) => p.id));
      if (error) throw error;
      return (data ?? []) as Lease[];
    },
  });

  const tenantByProperty = new Map<string, string>();
  leases.forEach((l) => {
    if (l.tenant_id) tenantByProperty.set(l.property_id, l.tenant_id);
  });

  const setMode = async (propertyId: string, mode: Mode, label: string) => {
    setSavingId(propertyId);
    try {
      const { error } = await supabase.rpc("landlord_set_unit_mode", {
        p_property_id: propertyId,
        p_mode: mode,
      });
      if (error) throw error;
      toast.success(t("landlord.modeUpdated"));
      await qc.invalidateQueries({ queryKey: ["landlord-properties"] });
      await qc.invalidateQueries({ queryKey: ["landlord-mode"] });
      if (mode === "leased") {
        setLeaseFor({ id: propertyId, label });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setSavingId(null);
    }
  };

  const shareCode = async (code: string, unit: string) => {
    const msg = t("landlord.shareMessage", { code, unit });
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ text: msg });
        return;
      } catch {
        /* fall through to copy */
      }
    }
    await navigator.clipboard.writeText(msg);
    toast.success(t("landlord.shareCopied"));
  };

  if (isLoading) return <p className="text-sm text-muted-foreground">{t("common.loading")}</p>;
  if (properties.length === 0) {
    return <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">{t("landlord.noProperties")}</CardContent></Card>;
  }

  const modes: { value: Mode; icon: typeof Home; key: string }[] = [
    { value: "owner", icon: Home, key: "landlord.modeResident" },
    { value: "leased", icon: KeyRound, key: "landlord.modeInvestor" },
    { value: "vacant", icon: DoorOpen, key: "landlord.modeVacant" },
  ];

  return (
    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      {properties.map((p) => {
        const mode = modeOf(p);
        const Icon = mode === "owner" ? Home : mode === "leased" ? KeyRound : DoorOpen;
        const label = mode === "owner" ? t("landlord.modeResident") : mode === "leased" ? t("landlord.modeInvestor") : t("landlord.modeVacant");
        const variant = mode === "vacant" ? "destructive" : mode === "leased" ? "default" : "secondary";
        const tenantLinked = tenantByProperty.has(p.id);
        const showInvite = mode === "leased" && !tenantLinked && !!p.unit_key;
        const unitLabel = `${p.buildings?.name ?? "—"} · ${p.unit_number}`;
        return (
          <Card key={p.id}>
            <CardHeader className="flex flex-row items-center gap-3 space-y-0">
              <div className="rounded-md bg-primary/10 p-2"><Icon className="h-5 w-5 text-primary" /></div>
              <div className="flex-1">
                <CardTitle className="text-base">{p.buildings?.name ?? "—"} · {p.unit_number}</CardTitle>
                <p className="text-xs text-muted-foreground">{p.buildings?.address}</p>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <Badge variant={variant}>{label}</Badge>
              <AreaEditor property={p} onSaved={() => qc.invalidateQueries({ queryKey: ["landlord-properties"] })} />
              <div>
                <p className="mb-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                  {t("landlord.unitMode")}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {modes.map((m) => (
                    <Button
                      key={m.value}
                      type="button"
                      size="sm"
                      variant={mode === m.value ? "default" : "outline"}
                      disabled={savingId === p.id || mode === m.value}
                      onClick={() => setMode(p.id, m.value, unitLabel)}
                      className="h-auto flex-col gap-1 py-2"
                    >
                      <m.icon className="h-3.5 w-3.5" />
                      <span className="text-[10px]">{t(m.key)}</span>
                    </Button>
                  ))}
                </div>
              </div>


              {mode === "leased" && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => setLeaseFor({ id: p.id, label: unitLabel })}
                >
                  <FileText className="mr-1.5 h-3.5 w-3.5" />
                  {t("landlord.editLease")}
                </Button>
              )}

              {mode === "leased" && !tenantLinked && (
                <Button
                  variant="default"
                  size="sm"
                  className="w-full"
                  onClick={() => setInviteFor({ id: p.id, label: unitLabel })}
                >
                  <Mail className="mr-1.5 h-3.5 w-3.5" />
                  Invite tenant
                </Button>
              )}

              {mode === "leased" && tenantLinked && (
                <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  <span className="font-medium">{t("landlord.tenantLinked")}</span>
                </div>
              )}

              {showInvite && (
                <div className="space-y-2 rounded-md border border-dashed border-primary/40 bg-primary/5 p-3">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-primary">
                    {t("landlord.inviteTenantTitle")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("landlord.inviteTenantHint")}
                  </p>
                  <div className="flex items-center justify-between rounded-md border bg-background px-3 py-2">
                    <p className="font-mono text-sm">{p.unit_key}</p>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        void navigator.clipboard.writeText(p.unit_key!);
                        toast.success(t("landlord.unitKeyCopied"));
                      }}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={() => void shareCode(p.unit_key!, p.unit_number)}
                  >
                    <Share2 className="mr-1.5 h-3.5 w-3.5" />
                    {t("landlord.shareWithTenant")}
                  </Button>
                </div>
              )}

              {!showInvite && p.unit_key && mode !== "leased" && (
                <div className="flex items-center justify-between rounded-md border bg-muted/40 px-3 py-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      {t("landlord.unitKeyLabel")}
                    </p>
                    <p className="font-mono text-sm">{p.unit_key}</p>
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => {
                      void navigator.clipboard.writeText(p.unit_key!);
                      toast.success(t("landlord.unitKeyCopied"));
                    }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
      {leaseFor && (
        <LeaseDetailsDialog
          open={!!leaseFor}
          onOpenChange={(o) => { if (!o) setLeaseFor(null); }}
          propertyId={leaseFor.id}
          unitLabel={leaseFor.label}
        />
      )}
      {inviteFor && (
        <InviteOwnerDialog
          open={!!inviteFor}
          onOpenChange={(o) => { if (!o) setInviteFor(null); }}
          propertyId={inviteFor.id}
          unitLabel={inviteFor.label}
          role="tenant"
          onInvited={() => qc.invalidateQueries({ queryKey: ["landlord-properties"] })}
        />
      )}
    </div>
  );
}

function AreaEditor({ property, onSaved }: { property: Property; onSaved: () => void }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(property.area_sqm != null ? String(property.area_sqm) : "");
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    const { error } = await supabase
      .from("properties")
      .update({ area_sqm: value ? Number(value) : null })
      .eq("id", property.id);
    setSaving(false);
    if (error) return toast.error(error.message);
    setEditing(false);
    toast.success(t("common.saved"));
    onSaved();
  }

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="flex w-full items-center justify-between rounded-md border bg-muted/30 px-3 py-1.5 text-xs hover:bg-muted/60"
      >
        <span className="flex items-center gap-1.5 text-muted-foreground"><Ruler className="h-3 w-3" />{t("finance.unitArea")}</span>
        <span className="font-medium">{property.area_sqm != null ? `${property.area_sqm} m²` : t("finance.notSet")}</span>
      </button>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Input
        type="number"
        step="0.01"
        min="0"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="m²"
        className="h-8 text-sm"
      />
      <Button size="sm" onClick={() => void save()} disabled={saving}>{saving ? "…" : t("common.save")}</Button>
      <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>{t("common.cancel")}</Button>
    </div>
  );
}

