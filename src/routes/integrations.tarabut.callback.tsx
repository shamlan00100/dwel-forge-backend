import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { confirmTarabutPayment } from "@/lib/tarabut.functions";

type Search = { paymentId?: string; status?: string; error?: string };

export const Route = createFileRoute("/integrations/tarabut/callback")({
  head: () => ({ meta: [{ title: "dwelbh — Bank payment" }] }),
  validateSearch: (search: Record<string, unknown>): Search => ({
    paymentId: typeof search.paymentId === "string" ? search.paymentId : undefined,
    status: typeof search.status === "string" ? search.status : undefined,
    error: typeof search.error === "string" ? search.error : undefined,
  }),
  component: TarabutCallback,
  errorComponent: ({ error }) => (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertCircle className="h-5 w-5" /> Payment status unavailable
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{error.message}</p>
          <Button asChild>
            <Link to="/tenant">Back to rent</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  ),
  notFoundComponent: () => <div>Not found</div>,
});

function TarabutCallback() {
  const search = useSearch({ from: "/integrations/tarabut/callback" });
  const confirm = useServerFn(confirmTarabutPayment);
  const [state, setState] = useState<
    | { kind: "loading" }
    | { kind: "success"; status: string; reference?: string }
    | { kind: "error"; message: string }
  >({ kind: "loading" });

  useEffect(() => {
    if (search.error) {
      setState({ kind: "error", message: search.error });
      return;
    }
    if (!search.paymentId) {
      setState({ kind: "error", message: "Missing payment reference from Tarabut." });
      return;
    }
    let cancelled = false;
    void confirm({ data: { paymentId: search.paymentId } })
      .then((res) => {
        if (cancelled) return;
        setState({
          kind: "success",
          status: String(res.invoiceStatus ?? res.status),
          reference: res.reference,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({
          kind: "error",
          message: err instanceof Error ? err.message : "Failed to confirm payment",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [search.paymentId, search.error, confirm]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background to-muted/40 p-4">
      <Card className="w-full max-w-md">
        {state.kind === "loading" && (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Loader2 className="h-5 w-5 animate-spin" /> Confirming your bank payment…
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Hold on — we're checking with Tarabut.
            </CardContent>
          </>
        )}
        {state.kind === "success" && (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
                {state.status === "paid" ? "Payment received" : "Payment authorised"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {state.status === "paid"
                  ? "Your rent invoice has been marked paid."
                  : "Your bank has authorised the transfer. We'll mark the invoice paid once it settles."}
              </p>
              {state.reference && (
                <p className="font-mono text-xs">Reference: {state.reference}</p>
              )}
              <Button asChild>
                <Link to="/tenant">Back to rent</Link>
              </Button>
            </CardContent>
          </>
        )}
        {state.kind === "error" && (
          <>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-destructive">
                <AlertCircle className="h-5 w-5" /> Payment not completed
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">{state.message}</p>
              <Button asChild>
                <Link to="/tenant">Try again</Link>
              </Button>
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}
