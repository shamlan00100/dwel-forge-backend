import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";

type Amenity = {
  id: string;
  name: string;
  is_active: boolean;
  offline_comment: string | null;
  opening_time: string;
  closing_time: string;
};

export function AmenitiesTab() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string>("");
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [start, setStart] = useState("18:00");
  const [end, setEnd] = useState("19:00");

  const { data: amenities = [] } = useQuery<Amenity[]>({
    enabled: !!user,
    queryKey: ["amenities"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("amenities")
        .select("id, name, is_active, offline_comment, opening_time, closing_time");
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: reservations = [] } = useQuery({
    enabled: !!user,
    queryKey: ["my-reservations", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("amenity_reservations")
        .select("id, amenity_id, reservation_date, start_time, end_time, status")
        .order("reservation_date", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const active = useMemo(() => amenities.find((a) => a.id === selected), [amenities, selected]);
  const offline = amenities.filter((a) => !a.is_active);

  async function book() {
    if (!active || !user) return;
    if (!active.is_active) {
      toast.error(t("tenant.amenityOffline"));
      return;
    }
    if (start < active.opening_time.slice(0, 5) || end > active.closing_time.slice(0, 5) || start >= end) {
      toast.error(t("tenant.invalidSlot"));
      return;
    }
    const { error } = await supabase.from("amenity_reservations").insert({
      amenity_id: active.id,
      reserved_by: user.id,
      reservation_date: date,
      start_time: start,
      end_time: end,
      status: "confirmed",
    });
    if (error) return toast.error(error.message);
    toast.success(t("tenant.reservationConfirmed"));
    qc.invalidateQueries({ queryKey: ["my-reservations"] });
  }

  return (
    <div className="space-y-4">
      {offline.map((a) => (
        <Alert key={a.id} variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>{a.name} — {t("tenant.amenityOffline")}</AlertTitle>
          <AlertDescription>{a.offline_comment ?? t("tenant.amenityOfflineDefault")}</AlertDescription>
        </Alert>
      ))}

      <Card>
        <CardHeader><CardTitle>{t("tenant.bookAmenity")}</CardTitle></CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          <div className="space-y-2">
            <Label>{t("tenant.amenity")}</Label>
            <select className="w-full rounded-md border bg-background p-2 text-sm" value={selected} onChange={(e) => setSelected(e.target.value)}>
              <option value="">{t("common.continue")}…</option>
              {amenities.map((a) => (
                <option key={a.id} value={a.id} disabled={!a.is_active}>
                  {a.name} ({a.opening_time.slice(0,5)}–{a.closing_time.slice(0,5)}){!a.is_active ? ` • ${t("tenant.amenityOffline")}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2"><Label>{t("tenant.date")}</Label><Input type="date" value={date} onChange={(e)=>setDate(e.target.value)} /></div>
          <div className="space-y-2"><Label>{t("tenant.from")}</Label><Input type="time" value={start} onChange={(e)=>setStart(e.target.value)} /></div>
          <div className="space-y-2"><Label>{t("tenant.to")}</Label><Input type="time" value={end} onChange={(e)=>setEnd(e.target.value)} /></div>
          <div className="md:col-span-2 flex justify-end"><Button onClick={book} disabled={!active}>{t("tenant.confirmBooking")}</Button></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t("tenant.myReservations")}</CardTitle></CardHeader>
        <CardContent>
          {reservations.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("tenant.noReservations")}</p>
          ) : (
            <ul className="divide-y">
              {reservations.map((r) => {
                const a = amenities.find((x) => x.id === r.amenity_id);
                return (
                  <li key={r.id} className="flex items-center justify-between py-2 text-sm">
                    <span>{a?.name ?? "—"} • {r.reservation_date} • {r.start_time.slice(0,5)}–{r.end_time.slice(0,5)}</span>
                    <Badge variant="secondary">{r.status}</Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
