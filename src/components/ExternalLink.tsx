import type { ReactNode } from "react";
import { ExternalLink as ExternalLinkIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * Single place where external URLs are rendered: always opens in a new tab,
 * always safe rel attributes, always shows an icon + tooltip so the user knows.
 */
export function ExternalLink({
  href,
  children,
  className,
  showIcon = true,
  tooltip,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  showIcon?: boolean;
  tooltip?: string;
}) {
  let host = "";
  try {
    host = new URL(href).hostname.replace(/^www\./, "");
  } catch {
    host = "";
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline",
            className,
          )}
        >
          {children}
          {showIcon && <ExternalLinkIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />}
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      </TooltipTrigger>
      <TooltipContent>
        {tooltip ?? (host ? `Opens ${host} in a new tab` : "Opens in a new tab")}
      </TooltipContent>
    </Tooltip>
  );
}
