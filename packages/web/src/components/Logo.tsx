import { useId } from "react";

export function LogoMark({ className = "size-8" }: { className?: string }) {
  // Unique ids: a gradient defined inside a hidden copy of the logo wouldn't paint.
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b6cff" />
          <stop offset="1" stopColor="#5b34f0" />
        </linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffab7a" />
          <stop offset="1" stopColor="#ff7442" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="32" r="18" fill={`url(#${id}a)`} />
      <circle cx="40" cy="32" r="18" fill={`url(#${id}b)`} opacity="0.9" />
      <path d="M24.5 32.5l5 5 10-11" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight ${className}`}>
      <LogoMark className="size-8" />
      <span className="text-lg">
        Double<span className="text-accent">Task</span>
      </span>
    </span>
  );
}
