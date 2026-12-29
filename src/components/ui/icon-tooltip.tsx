import type { ReactElement } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface ActionTooltipProps {
  label: string;
  side?: "top" | "right" | "bottom" | "left";
  children: ReactElement;
}

/**
 * Wraps icon-only or compact action controls in a styled Radix Tooltip.
 * Supports disabled buttons gracefully by wrapping in a focus-safe span when disabled,
 * or keeping direct Trigger asChild when enabled.
 */
export function ActionTooltip({ label, side = "top", children }: ActionTooltipProps) {
  if (!label) return children;
  const isDisabled = Boolean((children.props as { disabled?: boolean })?.disabled);

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {isDisabled ? <span className="inline-flex">{children}</span> : children}
      </TooltipTrigger>
      <TooltipContent side={side} className="max-w-[260px] text-center">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
