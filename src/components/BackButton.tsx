import { useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";

/** Goes back to the previous screen, falling back to the dashboard. */
export function BackButton({
  label = "Back",
  fallback = "/dashboard",
}: {
  label?: string;
  fallback?: string;
}) {
  const router = useRouter();

  return (
    <Button
      variant="ghost"
      size="sm"
      className="-ml-2 text-muted-foreground hover:text-foreground"
      onClick={() => {
        if (typeof window !== "undefined" && window.history.length > 1) {
          router.history.back();
        } else {
          void router.navigate({ to: fallback });
        }
      }}
    >
      <ArrowLeft className="mr-2 h-4 w-4" aria-hidden /> {label}
    </Button>
  );
}
