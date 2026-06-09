import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { runSeedDemoData } from "@/lib/seed.functions";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { toast } from "sonner";

export function AdminSeedTab() {
  const seed = useServerFn(runSeedDemoData);
  const [purge, setPurge] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof runSeedDemoData>> | null>(null);

  async function run() {
    if (purge && !confirmPurge) {
      toast.error("Please tick the confirmation to purge existing [SEED] data.");
      return;
    }
    setBusy(true);
    setSummary(null);
    try {
      const res = await seed({ data: { purge } });
      setSummary(res);
      toast.success(`Seed complete · ${res.units} units, ${res.vendors + res.reused.vendors} vendors`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Seed failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Demo data seeder</CardTitle>
          <CardDescription>
            Creates 2 buildings (Oasis Tower · 15 units, Palm Gardens · 25 units), owners, tenants,
            10 vendors and a few maintenance tickets. Uses a find-or-create loop so existing accounts
            are never overwritten. All seeded records are tagged with <code>[SEED]</code> and addresses begin with <code>SEED ·</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            <Switch id="purge" checked={purge} onCheckedChange={(v) => { setPurge(v); setConfirmPurge(false); }} />
            <Label htmlFor="purge">Purge existing <code>[SEED]</code> data first (Restart mode)</Label>
          </div>
          {purge && (
            <Alert variant="destructive">
              <AlertTitle>Destructive action</AlertTitle>
              <AlertDescription className="space-y-2">
                <p>
                  This deletes all <code>[SEED]</code>-tagged buildings, properties, leases, tickets and vendors
                  for the first PM company. Real accounts (without the tag) are untouched.
                </p>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={confirmPurge} onChange={(e) => setConfirmPurge(e.target.checked)} />
                  <span>I understand — purge seed data.</span>
                </label>
              </AlertDescription>
            </Alert>
          )}
          <Button onClick={run} disabled={busy}>
            {busy ? "Running…" : purge ? "Purge & seed" : "Append seed data"}
          </Button>
        </CardContent>
      </Card>

      {summary && (
        <Card>
          <CardHeader><CardTitle className="text-base">Last run</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <Metric label="Buildings" value={summary.buildings} />
            <Metric label="Units" value={summary.units} />
            <Metric label="Owners created" value={summary.owners} sub={`+${summary.reused.owners} reused`} />
            <Metric label="Tenants created" value={summary.tenants} sub={`+${summary.reused.tenants} reused`} />
            <Metric label="Vendors created" value={summary.vendors} sub={`+${summary.reused.vendors} reused`} />
            <Metric label="Tickets" value={summary.tickets} />
            <Metric label="Purged" value={summary.purged ? "yes" : "no"} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Metric({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="rounded-md border p-3">
      <div className="text-xs uppercase text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}
