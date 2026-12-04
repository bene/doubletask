import { CalendarClock, Flame, Users, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Logo, LogoMark } from "./Logo";

const POINTS = [
  { icon: CalendarClock, title: "Plan by 10 PM", body: "Both of you commit to tomorrow's tasks the night before." },
  { icon: Users, title: "Work side by side", body: "See what your buddy is working on, live — and cheer them on." },
  { icon: Flame, title: "Keep the streak", body: "Finish every planned task to grow your streak, together." },
];

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="wco-offset grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="titlebar items-center gap-2 px-3 text-xs font-semibold text-muted">
        <LogoMark className="size-4" /> DoubleTask
      </div>
      <aside className="relative hidden overflow-hidden bg-[#120f1d] p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -top-32 -left-24 size-[28rem] rounded-full bg-[#6d4aff] opacity-50 blur-3xl" aria-hidden />
        <div className="absolute -right-24 -bottom-40 size-[30rem] rounded-full bg-[#ff7a45] opacity-40 blur-3xl" aria-hidden />
        <div className="relative">
          <Logo className="text-white [&_.text-accent]:text-[#b4a2ff]" />
        </div>
        <div className="relative my-auto max-w-md space-y-10">
          <h1 className="text-5xl leading-[1.05] font-extrabold tracking-tight">
            Get things done.
            <br />
            <span className="bg-gradient-to-r from-[#b4a2ff] to-[#ffab7a] bg-clip-text text-transparent">Together.</span>
          </h1>
          <ul className="space-y-6">
            {POINTS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-white/10 backdrop-blur">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div>
                  <p className="font-bold">{title}</p>
                  <p className="text-white/70">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/50">Body doubling, digitalized.</p>
      </aside>
      <main className="flex flex-col items-center px-5 pt-[max(env(safe-area-inset-top),2.5rem)] pb-10 sm:px-8 lg:justify-center lg:py-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

/** A large icon above the heading of a status screen, like "Check your inbox". */
export function AuthIcon({ icon: Icon, tone = "accent" }: { icon: LucideIcon; tone?: "accent" | "danger" }) {
  return (
    <span
      className={`mb-6 grid size-14 place-items-center rounded-2xl ${
        tone === "danger" ? "bg-danger-soft text-danger" : "bg-accent-soft text-accent"
      }`}
    >
      <Icon className="size-7" aria-hidden />
    </span>
  );
}
