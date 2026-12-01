import { Alert, Button, CloseButton, toast } from "@heroui/react";
import { Download, Share, SquarePlus, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { useOnline } from "../lib/hooks";
import { persistStorage, registerPeriodicSync, useInstallPrompt } from "../lib/pwa";

/** Service worker registration + "new version available" prompt. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      void persistStorage();
      void registerPeriodicSync();
      // Check for new deploys hourly for long-lived installed sessions.
      if (registration) setInterval(() => void registration.update(), 60 * 60 * 1000);
    },
  });

  useEffect(() => {
    if (!offlineReady) return;
    toast.success("Ready to work offline", { description: "DoubleTask now loads even without a connection." });
    setOfflineReady(false);
  }, [offlineReady, setOfflineReady]);

  useEffect(() => {
    if (!needRefresh) return;
    const id = toast("A new version is ready", {
      description: "Reload to get the latest improvements.",
      timeout: 0,
      actionProps: {
        children: "Reload",
        onPress: () => {
          toast.close(id);
          void updateServiceWorker(true);
        },
      },
      onClose: () => setNeedRefresh(false),
    });
  }, [needRefresh, setNeedRefresh, updateServiceWorker]);

  return null;
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.75rem)] z-50 flex justify-center">
      <div className="flex items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background shadow-overlay" role="status">
        <WifiOff className="size-4" aria-hidden />
        You're offline — changes will sync when you're back
      </div>
    </div>
  );
}

const DISMISS_KEY = "dt-install-dismissed";

export function InstallCard({ compact }: { compact?: boolean }) {
  const { canPrompt, installed, needsManualInstall, install } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(() => !compact && localStorage.getItem(DISMISS_KEY) === "1");

  if (installed || dismissed || (!canPrompt && !needsManualInstall)) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  };

  return (
    <Alert status="accent" className="items-start">
      <Alert.Indicator>
        <Download className="size-5" />
      </Alert.Indicator>
      <Alert.Content>
        <Alert.Title>Install DoubleTask</Alert.Title>
        <Alert.Description>
          {needsManualInstall ? (
            <span className="inline-flex flex-wrap items-center gap-1">
              Tap <Share className="inline size-4" aria-label="Share" /> then <b>Add to Home Screen</b>
              <SquarePlus className="inline size-4" aria-hidden /> to get notifications when your buddy starts a task.
            </span>
          ) : (
            "Get notified the moment your buddy starts a task, see your remaining tasks on the app icon, and work offline."
          )}
        </Alert.Description>
        {canPrompt && (
          <Button size="sm" className="mt-3" onPress={() => void install()}>
            <Download className="size-4" />
            Install app
          </Button>
        )}
      </Alert.Content>
      {!compact && <CloseButton aria-label="Dismiss" onPress={dismiss} />}
    </Alert>
  );
}
