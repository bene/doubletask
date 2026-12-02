import { describeActivity } from "@doubletask/shared";
import { Badge, Button, Drawer, Skeleton, useMediaQuery } from "@heroui/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff } from "lucide-react";
import { useState } from "react";
import { api } from "../lib/api";
import { relativeTime } from "../lib/format";
import { activityQuery } from "../lib/queries";

export function ActivityBell() {
  const qc = useQueryClient();
  const { data, isPending } = useQuery(activityQuery);
  const [open, setOpen] = useState(false);
  const desktop = useMediaQuery("(min-width: 1024px)");
  const unread = data?.filter((a) => !a.read).length ?? 0;

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next && unread > 0) {
      qc.setQueryData(activityQuery.queryKey, (list: typeof data) => list?.map((a) => ({ ...a, read: true })));
      void api("/activity/read", { body: {} });
    }
  };

  return (
    <Drawer isOpen={open} onOpenChange={onOpenChange}>
      <Badge.Anchor>
        <Button isIconOnly variant="ghost" aria-label={unread ? `Activity, ${unread} unread` : "Activity"}>
          <Bell className="size-5" />
        </Button>
        {unread > 0 && (
          <Badge color="danger" size="sm" className="pointer-events-none">
            {unread > 9 ? "9+" : unread}
          </Badge>
        )}
      </Badge.Anchor>
      <Drawer.Backdrop variant="blur">
        <Drawer.Content placement={desktop ? "right" : "bottom"}>
          <Drawer.Dialog className={desktop ? "w-[420px]" : "max-h-[85dvh]"}>
            {!desktop && <Drawer.Handle />}
            <Drawer.CloseTrigger />
            <Drawer.Header>
              <Drawer.Heading className="text-xl font-bold">Activity</Drawer.Heading>
            </Drawer.Header>
            <Drawer.Body className="pb-safe">
              {isPending ? (
                <div className="space-y-4">
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="flex gap-3">
                      <Skeleton className="size-9 rounded-full" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-3 w-4/5 rounded" />
                        <Skeleton className="h-3 w-2/5 rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : !data?.length ? (
                <div className="flex flex-col items-center gap-2 py-12 text-center text-muted">
                  <BellOff className="size-8" aria-hidden />
                  <p className="font-medium text-foreground">Nothing yet</p>
                  <p className="max-w-64 text-sm">When your buddy starts or finishes a task, it shows up here.</p>
                </div>
              ) : (
                <ul className="-mx-2 space-y-1">
                  {data.map((a) => {
                    const copy = describeActivity(a);
                    return (
                      <li key={a.id} className={`flex gap-3 rounded-xl px-2 py-2.5 ${a.read ? "" : "bg-accent-soft"}`}>
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-secondary text-lg" aria-hidden>
                          {copy.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold">{copy.title}</p>
                          <p className="text-xs text-muted">
                            {relativeTime(a.createdAt)} · {copy.body}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Drawer.Body>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer.Backdrop>
    </Drawer>
  );
}
