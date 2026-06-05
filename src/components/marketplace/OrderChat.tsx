import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type Msg = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

// Lightweight heuristic that flags phone numbers / emails so we can warn the user.
const CONTACT_RE = /(\b\+?\d[\d\s().-]{6,}\d\b|[\w.+-]+@[\w-]+\.[\w.-]+|wa\.me|whatsapp|t\.me|telegram)/i;

export function OrderChat({ orderId, counterpartyName }: { orderId: string; counterpartyName?: string | null }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("marketplace_order_messages")
      .select("id,sender_id,body,created_at")
      .eq("order_id", orderId)
      .order("created_at", { ascending: true });
    if (error) return;
    setMsgs((data ?? []) as Msg[]);
  }, [orderId]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const ch = supabase
      .channel(`order-msgs-${orderId}`)
      .on("postgres_changes",
        { event: "INSERT", schema: "public", table: "marketplace_order_messages", filter: `order_id=eq.${orderId}` },
        () => { void load(); })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [orderId, load]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs.length]);

  async function send() {
    if (!user) return;
    const text = body.trim();
    if (!text) return;
    if (CONTACT_RE.test(text)) {
      toast.warning(t("chat.contactBlocked"));
      return;
    }
    setSending(true);
    const { error } = await supabase
      .from("marketplace_order_messages")
      .insert({ order_id: orderId, sender_id: user.id, body: text });
    setSending(false);
    if (error) { toast.error(error.message); return; }
    setBody("");
  }

  return (
    <div className="rounded-md border bg-muted/30">
      <div className="border-b px-3 py-2 text-xs font-medium text-muted-foreground">
        {t("chat.title")} {counterpartyName ? `· ${counterpartyName}` : ""}
      </div>
      <div className="max-h-56 space-y-1.5 overflow-y-auto p-3">
        {msgs.length === 0 && <p className="text-xs text-muted-foreground">{t("chat.empty")}</p>}
        {msgs.map((m) => {
          const mine = m.sender_id === user?.id;
          return (
            <div key={m.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div className={cn(
                "max-w-[80%] rounded-lg px-2.5 py-1.5 text-xs",
                mine ? "bg-primary text-primary-foreground" : "bg-background border"
              )}>
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className={cn("mt-0.5 text-[10px] opacity-70")}>
                  {new Date(m.created_at).toLocaleString()}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={endRef} />
      </div>
      <div className="flex gap-2 border-t p-2">
        <Input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
          placeholder={t("chat.placeholder")}
          maxLength={2000}
        />
        <Button size="sm" onClick={() => void send()} disabled={sending || !body.trim()}>
          {t("chat.send")}
        </Button>
      </div>
      <p className="px-3 pb-2 text-[10px] text-muted-foreground">
        <Badge variant="outline" className="mr-1">i</Badge>{t("chat.policyNote")}
      </p>
    </div>
  );
}
