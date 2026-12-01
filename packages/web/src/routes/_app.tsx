import { useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { AppShell } from "../components/AppShell";
import { meQuery, overviewQuery } from "../lib/queries";

export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (!me) throw redirect({ to: "/login", search: { redirect: location.href } });
    if (!me.buddy) throw redirect({ to: "/onboarding" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(overviewQuery),
  component: AppLayout,
});

function AppLayout() {
  const { data: me } = useQuery(meQuery);
  const navigate = useNavigate();
  // Signed out elsewhere or the buddy ended the pairing while we're open.
  useEffect(() => {
    if (me === null) void navigate({ to: "/login" });
    else if (me && !me.buddy) void navigate({ to: "/onboarding" });
  }, [me, navigate]);
  return <AppShell />;
}
