import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { formatBHD } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { CalendarDays, User } from "lucide-react";

type Booking = {
  id: string;
  amount: number;
  status: string;
  scheduled_at: string;
  description: string | null;
  tenant_name?: string;
};

export function VendorCalendarTab() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data: vendor } = await supabase
      .from("vendors").select("id").eq("profile_id", user.id).maybeSingle();
    if (!vendor) { setBookings([]); setLoading(false); return; }
    const { data: orders } = await supabase
      .from("marketplace_orders")
      .select("id,amount,status,scheduled_at,description,tenant_id")
      .eq("vendor_id", vendor.id)
      .in("status", ["approved", "quoted", "paid", "completed"])
      .not("scheduled_at", "is", null)
      .order("scheduled_at", { ascending: true });
    const tenantIds = Array.from(new Set((orders ?? []).map((o) => o.tenant_id)));
    const { data: profs } = tenantIds.length
      ? await supabase.from("profiles").select("id,full_name").in("id", tenantIds)
      : { data: [] as Array<{ id: string; full_name: string }> };
    const nameMap = new Map((profs ?? []).map((p) => [p.id, p.full_name]));
    setBookings((orders ?? []).map((o) => ({
      id: o.id,
      amount: Number(o.amount),
      status: o.status,
      scheduled_at: o.scheduled_at as string,
      description: o.description,
      tenant_name: nameMap.get(o.tenant_id),
    })));
    setLoading(false);
  }, [user]);

  useEffect(() => { void load(); }, [load]);

  const day = date?.toDateString();
  const dayBookings = bookings.filter((b) => new Date(b.scheduled_at).toDateString() === day);
  const bookedDates = bookings.map((b) => new Date(b.scheduled_at));
  const locale = i18n.language.startsWith("ar") ? "ar-BH" : "en-BH";

  return (
    <div className="grid gap-4 md:grid-cols-[auto_1fr]">
      <Card>
        <CardContent className="p-2">
          <Calendar
            mode="single"
            selected={date}
            onSelect={setDate}
            modifiers={{ booked: bookedDates }}
            modifiersClassNames={{ booked: "bg-primary/15 font-semibold" }}
            className={cn("pointer-events-auto")}
          />
        </CardContent>
      </Card>
      <div className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <CalendarDays className="h-4 w-4" />
          {date?.toLocaleDateString(locale, { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </h3>
        {loading && <p className="text-sm text-muted-foreground">{t("common.loading")}</p>}
        {!loading && dayBookings.length === 0 && (
          <Card><CardContent className="p-6 text-sm text-muted-foreground">{t("vendor.noBookingsDay")}</CardContent></Card>
        )}
        {dayBookings.map((b) => (
          <Card key={b.id}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <User className="h-4 w-4" />{b.tenant_name ?? "—"}
              </CardTitle>
              <Badge variant={b.status === "completed" ? "secondary" : "default"}>
                {t(`orderStatus.${b.status}`)}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-1 text-xs text-muted-foreground">
              <p>{new Date(b.scheduled_at).toLocaleString(locale)}</p>
              {b.description && <p className="text-foreground">{b.description}</p>}
              <p className="font-medium text-foreground">{formatBHD(b.amount)}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
