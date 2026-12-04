import type { Overview } from "@doubletask/shared";
import { useQuery } from "@tanstack/react-query";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { CalendarClock, Flame, Settings, Sun, Timer } from "lucide-react";
import { useEffect } from "react";
import { useNow } from "../lib/hooks";
import { setAppBadge } from "../lib/pwa";
import { meQuery, overviewQuery } from "../lib/queries";
import { ActivityBell } from "./ActivityBell";
import { Logo, LogoMark } from "./Logo";
import { StreakFlame } from "./StreakFlame";
import { UserAvatar } from "./UserAvatar";
import { VerifyEmailBanner } from "./VerifyEmailBanner";

const NAV = [
  { to: "/", label: "Today", icon: Sun },
  { to: "/plan", label: "Plan", icon: CalendarClock },
  { to: "/focus", label: "Focus", icon: Timer },
  { to: "/progress", label: "Progress", icon: Flame },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

/** Tomorrow is still empty and the deadline is close: worth a dot on the Plan tab. */
function usePlanNeedsAttention(overview: Overview | undefined) {
  const now = useNow(60_000);
  if (!overview) return false;
  const { tomorrow } = overview.me;
  return tomorrow.editable && tomorrow.tasks.length === 0 && tomorrow.lockAt - now < 4 * 3600_000;
}

export function AppShell() {
  const { data: me } = useQuery(meQuery);
  const { data: overview } = useQuery(overviewQuery);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const planAlert = usePlanNeedsAttention(overview);
  const focusMode = pathname === "/focus";

  // App icon badge + tab title reflect what's left today.
  const remaining = overview?.me.today.tasks.filter((t) => t.status !== "done").length ?? 0;
  useEffect(() => {
    setAppBadge(remaining);
    document.title = remaining ? `(${remaining}) DoubleTask` : "DoubleTask";
  }, [remaining, pathname]);

  const navLink = (item: (typeof NAV)[number], variant: "side" | "bottom") => {
    const Icon = item.icon;
    const dot = item.to === "/plan" && planAlert;
    return (
      <Link
        key={item.to}
        to={item.to}
        activeOptions={{ exact: item.to === "/" }}
        className={
          variant === "side"
            ? "outline-none focus-visible:focus-ring group relative flex items-center gap-3 rounded-xl px-3 py-2.5 font-semibold text-muted transition-colors hover:bg-surface-secondary hover:text-foreground data-[status=active]:bg-accent-soft data-[status=active]:text-accent-soft-foreground"
            : "outline-none focus-visible:focus-ring group relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold text-muted transition-colors data-[status=active]:text-accent"
        }
      >
        <span className="relative">
          <Icon className={variant === "side" ? "size-5" : "size-6 transition-transform group-active:scale-90"} aria-hidden />
          {dot && <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-danger ring-2 ring-background" aria-label="Plan locks soon" />}
        </span>
        {item.label}
      </Link>
    );
  };

  return (
    <div className="wco-offset min-h-dvh">
      <div className="titlebar items-center gap-2 px-3 text-xs font-semibold text-muted">
        <LogoMark className="size-4" /> DoubleTask
      </div>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-separator bg-surface/60 px-4 pt-6 pb-4 backdrop-blur-xl lg:flex wco-offset">
        <Link to="/" className="outline-none focus-visible:focus-ring mb-8 rounded-lg px-2">
          <Logo />
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {NAV.map((item) => navLink(item, "side"))}
        </nav>
        <div className="mt-auto space-y-2">
          {overview?.buddy && (
            <div className="flex items-center gap-3 rounded-2xl bg-surface-secondary p-3">
              <UserAvatar name={overview.buddy.user.name} who="buddy" size="sm" online={overview.buddy.online} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{overview.buddy.user.name}</p>
                <p className="text-xs text-muted">Your buddy</p>
              </div>
              <StreakFlame streak={overview.buddy.streak} name={overview.buddy.user.name} size="sm" />
            </div>
          )}
          {me && overview && (
            <div className="flex items-center gap-3 rounded-2xl p-3">
              <UserAvatar name={me.name} who="me" size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{me.name}</p>
                <p className="truncate text-xs text-muted">{me.email}</p>
              </div>
              <StreakFlame streak={overview.me.streak} size="sm" />
            </div>
          )}
        </div>
      </aside>

      <div className="lg:pl-64">
        {/* Top bar */}
        <header
          className={`sticky top-0 z-20 border-b border-separator/60 bg-background/80 pt-safe backdrop-blur-xl ${focusMode ? "lg:hidden" : ""}`}
        >
          <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6">
            <Link to="/" className="outline-none focus-visible:focus-ring rounded-lg lg:hidden" aria-label="DoubleTask home">
              <LogoMark className="size-8" />
            </Link>
            <div className="flex-1" />
            {overview && (
              <div className="flex items-center gap-1.5 lg:hidden">
                <StreakFlame streak={overview.me.streak} />
              </div>
            )}
            <ActivityBell />
          </div>
        </header>

        <main className="mx-auto max-w-5xl px-4 pt-5 pb-28 sm:px-6 lg:pt-8 lg:pb-12">
          {me && !me.emailVerified && !focusMode && <VerifyEmailBanner email={me.email} />}
          <Outlet />
        </main>
      </div>

      {/* Mobile tab bar */}
      <nav
        className="tab-bar fixed inset-x-0 bottom-0 z-30 border-t border-separator/60 bg-background/85 pb-safe backdrop-blur-xl lg:hidden"
        aria-label="Main"
      >
        <div className="mx-auto flex max-w-md px-2 pt-1.5">{NAV.map((item) => navLink(item, "bottom"))}</div>
      </nav>
    </div>
  );
}
