import { useState, useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Cookie, X } from "lucide-react";
import { getAnalyticsConsent, setAnalyticsConsent } from "@/lib/analytics";

export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Check initial consent state
    const consent = getAnalyticsConsent();
    if (consent === "undecided") {
      // Delay slightly for smooth entrance
      const timer = setTimeout(() => setVisible(true), 1200);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, []);

  const handleAccept = () => {
    setAnalyticsConsent("granted");
    setVisible(false);
  };

  const handleDecline = () => {
    setAnalyticsConsent("denied");
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Cookie and Privacy Consent"
      className="fixed bottom-3 left-3 right-3 sm:left-8 sm:right-8 z-50 mx-auto max-w-4xl animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="rounded-xl border border-primary/25 bg-card/96 backdrop-blur-md px-4 py-3 shadow-xl shadow-black/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="h-7 w-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
            <Cookie className="h-3.5 w-3.5" />
          </div>
          <p className="text-xs text-muted-foreground leading-snug">
            <strong className="text-foreground font-medium">Scholar Privacy:</strong> Essential
            cookies keep you signed in; optional analytics improve workflows.{" "}
            <Link to="/cookies" className="text-primary hover:underline font-medium">
              Cookie Policy
            </Link>
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={handleDecline}
            className="h-8 text-xs px-3 text-muted-foreground hover:text-foreground"
          >
            Essential Only
          </Button>
          <Button size="sm" onClick={handleAccept} className="h-8 text-xs px-3.5 font-medium">
            Accept
          </Button>
          <button
            type="button"
            onClick={handleDecline}
            className="text-muted-foreground hover:text-foreground p-1 rounded-md transition-colors"
            aria-label="Dismiss cookie notice with essential only"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
