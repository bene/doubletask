import { Avatar } from "@heroui/react";
import type { Who } from "../lib/queries";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

const SIZES = { sm: "size-8 text-xs", md: "size-10 text-sm", lg: "size-14 text-lg", xl: "size-20 text-2xl" };

export function UserAvatar({
  name,
  who,
  size = "md",
  online,
  className = "",
}: {
  name: string;
  who: Who;
  size?: keyof typeof SIZES;
  online?: boolean;
  className?: string;
}) {
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <Avatar className={`${SIZES[size]} rounded-full ring-2 ring-background`}>
        <Avatar.Fallback
          className={`rounded-full font-bold ${who === "me" ? "bg-accent text-accent-foreground" : "bg-buddy text-buddy-foreground"}`}
        >
          {initials(name)}
        </Avatar.Fallback>
      </Avatar>
      {online !== undefined && (
        <span
          className={`absolute right-0 bottom-0 size-3 rounded-full ring-2 ring-background ${online ? "bg-success" : "bg-default"}`}
          role="img"
          aria-label={online ? `${name} is online` : `${name} is offline`}
        />
      )}
    </span>
  );
}
