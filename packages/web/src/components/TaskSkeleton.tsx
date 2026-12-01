import { Skeleton } from "@heroui/react";

export function TaskSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <ul className="space-y-1" aria-busy="true" aria-label="Loading tasks">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-3 px-3 py-2.5">
          <Skeleton className="size-7 rounded-full" />
          <Skeleton className="h-4 rounded-md" style={{ width: `${60 - i * 12}%` }} />
        </li>
      ))}
    </ul>
  );
}
