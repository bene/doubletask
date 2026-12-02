import { Popover, Tooltip, useMediaQuery } from "@heroui/react";
import type { ReactNode } from "react";

/** A hover tooltip with a mouse; on touch screens, where tooltips never open, a tap-to-open popover. */
export function InfoTip({ tip, delay, children }: { tip: ReactNode; delay?: number; children: ReactNode }) {
  const hover = useMediaQuery("(hover: hover) and (pointer: fine)");
  if (hover) {
    return (
      <Tooltip delay={delay}>
        <Tooltip.Trigger>{children}</Tooltip.Trigger>
        <Tooltip.Content showArrow>{tip}</Tooltip.Content>
      </Tooltip>
    );
  }
  return (
    <Popover>
      <Popover.Trigger className="inline-flex rounded-full outline-none focus-visible:focus-ring">{children}</Popover.Trigger>
      <Popover.Content placement="top" className="max-w-xs">
        <Popover.Dialog className="p-2.5 text-sm">{tip}</Popover.Dialog>
      </Popover.Content>
    </Popover>
  );
}
