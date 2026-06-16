import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  subscribe,
  getDeferredPrompt,
  isStandalone,
  isIOS,
  triggerInstall,
} from "@/lib/pwa-install";

export function InstallAppButton() {
  const [, force] = useState(0);
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState<"ios" | "browser" | null>(null);

  useEffect(() => {
    const unsub = subscribe(() => force((n) => n + 1));
    return unsub;
  }, []);

  if (isStandalone()) return null;

  const handleClick = async () => {
    const prompt = getDeferredPrompt();
    if (prompt) {
      await triggerInstall();
      return;
    }
    setHint(isIOS() ? "ios" : "browser");
    setOpen(true);
  };

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={handleClick}
        className="gap-2"
        title="Install dwelbh as an app on this device"
      >
        <Download className="h-4 w-4" />
        <span className="hidden sm:inline">Install app</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Install dwelbh on your device</DialogTitle>
            <DialogDescription>
              {hint === "ios" ? (
                <span>
                  On iPhone/iPad: tap the <strong>Share</strong> icon in Safari,
                  then choose <strong>Add to Home Screen</strong>. dwelbh will
                  open like a native app, with your role icon.
                </span>
              ) : (
                <span>
                  Your browser hasn&apos;t offered the install prompt yet. Open
                  this page in <strong>Chrome</strong> or <strong>Edge</strong>{" "}
                  on your phone or desktop, then look for the install icon in
                  the address bar. On Android, use the browser menu and choose{" "}
                  <strong>Install app</strong> / <strong>Add to Home Screen</strong>.
                </span>
              )}
            </DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    </>
  );
}
