import { useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** Goes back to the previous screen, falling back to the dashboard. */
export function BackButton({
  label = "Back to previous",
  fallback = "/dashboard",
  className,
}: {
  label?: string;
  fallback?: string;
  className?: string;
}) {
  const router = useRouter();

  return (
    <Button
      variant="outline"
      size="sm"
      className={cn(
        "group inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground border-border/80 bg-card/70 hover:bg-card hover:border-primary/40 shadow-2xs transition-all duration-200 cursor-pointer mb-4",
        className,
      )}
      onClick={() => {
        if (typeof window !== "undefined" && window.history.length > 1) {
          router.history.back();
        } else {
          void router.navigate({ to: fallback });
        }
      }}
      aria-label={`Go back: ${label}`}
    >
      <ArrowLeft
        className="h-3.5 w-3.5 transition-transform duration-200 group-hover:-translate-x-1 text-primary"
        aria-hidden
      />
      <span>{label}</span>
    </Button>
  );
}
