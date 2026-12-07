import type { Me } from "@doubletask/shared";
import { Button, Toast, useMediaQuery } from "@heroui/react";
import { hashKey, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { useEffect } from "react";
import { LogoMark } from "../components/Logo";
import { OfflineBanner, UpdatePrompt } from "../components/PwaPrompts";
import { useLiveUpdates } from "../lib/events";
import { syncPush } from "../lib/pwa";
import { meQuery } from "../lib/queries";
import { ThemeProvider } from "../lib/theme";

export interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: Root,
  errorComponent: RootError,
  notFoundComponent: NotFound,
});

function Root() {
  const { data: me } = useQuery(meQuery);
  const desktop = useMediaQuery("(min-width: 1024px)");
  useLiveUpdates(!!me);
  usePushSync();
  return (
    <ThemeProvider>
      <Outlet />
      <Toast.Provider placement={desktop ? "bottom end" : "top"} />
      <UpdatePrompt />
      <OfflineBanner />
    </ThemeProvider>
  );
}

/**
 * Hands this browser's push subscription to each session: on load while signed in, and whenever someone signs
 * in (the server drops it when a session ends). It watches the query cache rather than a query, because signing
 * out clears the cache, which leaves query observers behind on the old entry.
 */
function usePushSync() {
  const qc = useQueryClient();
  useEffect(() => {
    let syncedFor: string | null = null;
    const check = () => {
      const id = qc.getQueryData<Me | null>(meQuery.queryKey)?.id ?? null;
      if (id === syncedFor) return;
      syncedFor = id;
      if (id) syncPush().catch(() => undefined);
    };
    check();
    return qc.getQueryCache().subscribe((event) => {
      if (event.query.queryHash === meQueryHash) check();
    });
  }, [qc]);
}
const meQueryHash = hashKey(meQuery.queryKey);

function RootError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="max-w-sm space-y-4">
        <LogoMark className="mx-auto size-14" />
        <h1 className="text-xl font-bold">Something went sideways</h1>
        <p className="text-muted">{(error instanceof Error && error.message) || "We couldn't load this page."}</p>
        <Button
          onPress={() => {
            reset();
            void router.invalidate();
          }}
        >
          <RefreshCw className="size-4" /> Try again
        </Button>
      </div>
    </div>
  );
}

function NotFound() {
  const router = useRouter();
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="max-w-sm space-y-4">
        <LogoMark className="mx-auto size-14" />
        <h1 className="text-xl font-bold">This page took the day off</h1>
        <Button onPress={() => void router.navigate({ to: "/" })}>Back to today</Button>
      </div>
    </div>
  );
}
