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
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-50 animate-in fade-in slide-in-from-bottom-5 duration-300"
    >
      <div className="rounded-2xl border border-primary/25 bg-card/95 backdrop-blur-md p-5 shadow-2xl shadow-primary/10 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Cookie className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-serif text-sm font-semibold text-foreground leading-tight">
                Scholar Privacy &amp; Cookies
              </h3>
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-mono">
                Respecting Your Research
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDecline}
            className="text-muted-foreground hover:text-foreground p-1 rounded-md transition-colors"
            aria-label="Dismiss cookie notice with essential only"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">
          Atheneum uses essential session cookies to keep you signed in. With your consent, we
          measure anonymous page views to improve study workflows.{" "}
          <strong className="text-foreground font-medium">
            We never inspect, log, or sell your personal notes or study documents.
          </strong>
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/50 text-xs">
          <Link to="/cookies" className="text-primary hover:underline font-medium text-[11px]">
            Read Cookie Policy
          </Link>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDecline}
              className="h-8 text-xs px-3 text-muted-foreground hover:text-foreground"
            >
              Essential Only
            </Button>
            <Button size="sm" onClick={handleAccept} className="h-8 text-xs px-3.5 font-medium">
              Accept Analytics
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
