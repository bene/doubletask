import { Button, Toast, useMediaQuery } from "@heroui/react";
import { useQuery, type QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { LogoMark } from "../components/Logo";
import { OfflineBanner, UpdatePrompt } from "../components/PwaPrompts";
import { useLiveUpdates } from "../lib/events";
import { isNative } from "../lib/native";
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
  return (
    <ThemeProvider>
      <Outlet />
      <Toast.Provider placement={desktop ? "bottom end" : "top"} />
      {/* The native apps ship their assets in the bundle — no service worker. */}
      {!isNative && <UpdatePrompt />}
      <OfflineBanner />
    </ThemeProvider>
  );
}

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
