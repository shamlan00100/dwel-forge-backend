import { useEffect, useState, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

type Amenity = {
  id: string;
  building_id: string;
  name: string;
  is_active: boolean;
  offline_comment: string | null;
  opening_time: string;
  closing_time: string;
};

type Building = { id: string; name: string };

export function AmenitiesAdminTab() {
  const { t } = useTranslation();
  const [items, setItems] = useState<Amenity[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [loading, setLoading] = useState(true);
  const [offlineFor, setOfflineFor] = useState<Amenity | null>(null);
  const [comment, setComment] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    building_id: "",
    name: "",
    opening_time: "08:00",
    closing_time: "22:00",
  });

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: bs }, { data: am }] = await Promise.all([
      supabase.from("buildings").select("id,name").order("name"),
      supabase
        .from("amenities")
        .select("id,building_id,name,is_active,offline_comment,opening_time,closing_time")
        .order("name"),
    ]);
    setBuildings(bs ?? []);
    setItems(am ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function addAmenity() {
    if (!form.building_id || !form.name.trim()) {
      toast.error(t("pm.requiredFields"));
      return;
    }
    if (form.opening_time >= form.closing_time) {
      toast.error(t("tenant.invalidSlot"));
      return;
    }
    const { error } = await supabase.from("amenities").insert({
      building_id: form.building_id,
      name: form.name.trim(),
      opening_time: form.opening_time,
      closing_time: form.closing_time,
      is_active: true,
    });
    if (error) { toast.error(error.message); return; }
    toast.success(t("common.save"));
    setAddOpen(false);
    setForm({ building_id: "", name: "", opening_time: "08:00", closing_time: "22:00" });
    void load();
  }

  async function removeAmenity(a: Amenity) {
    if (!confirm(t("pm.confirmDelete"))) return;
    const { error } = await supabase.from("amenities").delete().eq("id", a.id);
    if (error) { toast.error(error.message); return; }
    void load();
  }

  async function updateHours(a: Amenity, opening: string, closing: string) {
    const { error } = await supabase
      .from("amenities")
      .update({ opening_time: opening, closing_time: closing })
      .eq("id", a.id);
    if (error) toast.error(error.message);
    else { toast.success(t("common.save")); void load(); }
  }

  async function toggle(a: Amenity, checked: boolean) {
    if (!checked) {
      setOfflineFor(a);
      setComment(a.offline_comment ?? "");
    } else {
      const { error } = await supabase
        .from("amenities")
        .update({ is_active: true, offline_comment: null })
        .eq("id", a.id);
      if (error) toast.error(error.message);
      else { toast.success(t("pm.amenityOnline")); void load(); }
    }
  }

  async function confirmOffline() {
    if (!offlineFor) return;
    if (!comment.trim()) { toast.error(t("pm.commentRequired")); return; }
    const { error } = await supabase
      .from("amenities")
      .update({ is_active: false, offline_comment: comment.trim() })
      .eq("id", offlineFor.id);
    if (error) toast.error(error.message);
    else {
      toast.success(t("pm.amenityOffline"));
      setOfflineFor(null); setComment(""); void load();
    }
  }

  const buildingName = (id: string) => buildings.find((b) => b.id === id)?.name ?? "—";

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button disabled={buildings.length === 0}>
              <Plus className="mr-2 h-4 w-4" />{t("pm.addAmenity")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("pm.addAmenity")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-2">
                <Label>{t("nav.buildings")}</Label>
                <select
                  className="w-full rounded-md border bg-background p-2 text-sm"
                  value={form.building_id}
                  onChange={(e) => setForm({ ...form, building_id: e.target.value })}
                >
                  <option value="">—</option>
                  {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <Label>{t("pm.amenityName")}</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Pool / Gym / BBQ"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">{t("pm.opening")}</Label>
                  <Input type="time" value={form.opening_time}
                    onChange={(e) => setForm({ ...form, opening_time: e.target.value })} />
                </div>
                <div>
                  <Label className="text-xs">{t("pm.closing")}</Label>
                  <Input type="time" value={form.closing_time}
                    onChange={(e) => setForm({ ...form, closing_time: e.target.value })} />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddOpen(false)}>{t("common.cancel")}</Button>
              <Button onClick={() => void addAmenity()}>{t("common.save")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {loading && <p className="text-sm text-muted-foreground">{t("common.loading")}</p>}
      {!loading && buildings.length === 0 && (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">{t("pm.noBuildings")}</CardContent></Card>
      )}
      {!loading && buildings.length > 0 && items.length === 0 && (
        <Card><CardContent className="p-6 text-sm text-muted-foreground">{t("pm.noAmenities")}</CardContent></Card>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((a) => (
          <Card key={a.id}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-base">{a.name}</CardTitle>
                <p className="text-xs text-muted-foreground">{buildingName(a.building_id)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={a.is_active ? "secondary" : "destructive"}>
                  {a.is_active ? t("pm.online") : t("pm.offline")}
                </Badge>
                <Switch checked={a.is_active} onCheckedChange={(c) => void toggle(a, c)} />
                <Button size="icon" variant="ghost" onClick={() => void removeAmenity(a)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">{t("pm.opening")}</Label>
                  <Input
                    type="time"
                    defaultValue={a.opening_time.slice(0, 5)}
                    onBlur={(e) => void updateHours(a, e.target.value, a.closing_time.slice(0, 5))}
                  />
                </div>
                <div>
                  <Label className="text-xs">{t("pm.closing")}</Label>
                  <Input
                    type="time"
                    defaultValue={a.closing_time.slice(0, 5)}
                    onBlur={(e) => void updateHours(a, a.opening_time.slice(0, 5), e.target.value)}
                  />
                </div>
              </div>
              {!a.is_active && a.offline_comment && (
                <p className="rounded-md bg-muted p-2 text-xs">{a.offline_comment}</p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={!!offlineFor} onOpenChange={(o) => !o && setOfflineFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("pm.offlineDialogTitle")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>{t("pm.offlineReason")}</Label>
            <Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={4} />
            <p className="text-xs text-muted-foreground">{t("pm.offlineBroadcast")}</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOfflineFor(null)}>{t("common.cancel")}</Button>
            <Button onClick={confirmOffline}>{t("pm.takeOffline")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
