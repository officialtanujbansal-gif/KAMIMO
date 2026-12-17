import { useState, useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { AtheneumLogo } from "@/components/AtheneumLogo";
import { BackButton } from "@/components/BackButton";
import {
  Cookie,
  ShieldCheck,
  CheckCircle2,
  Lock,
  ArrowLeft,
  Mail,
  MapPin,
  Building,
} from "lucide-react";
import { getAnalyticsConsent, setAnalyticsConsent } from "@/lib/analytics";
import { toast } from "sonner";

export const Route = createFileRoute("/cookies")({
  head: () => ({
    meta: [
      { title: "Cookie Policy & Notice — Atheneum" },
      {
        name: "description",
        content:
          "Cookie Notice and preferences for Atheneum. Essential authentication cookies, optional anonymous analytics, and data privacy controls.",
      },
      { property: "og:title", content: "Cookie Policy & Notice — Atheneum" },
      {
        property: "og:description",
        content: "Transparent overview of cookies and tracking controls in the Atheneum workspace.",
      },
    ],
  }),
  component: CookiePolicyPage,
});

function CookiePolicyPage() {
  const [consent, setConsent] = useState<"granted" | "denied">("denied");

  useEffect(() => {
    const current = getAnalyticsConsent();
    setConsent(current === "granted" ? "granted" : "denied");
  }, []);

  const handleToggleConsent = (enabled: boolean) => {
    const nextState = enabled ? "granted" : "denied";
    setAnalyticsConsent(nextState);
    setConsent(nextState);
    toast.success(
      enabled
        ? "Analytics enabled. Thank you for helping improve Atheneum."
        : "Analytics disabled. Only essential session cookies will be stored.",
    );
  };

  return (
    <div className="relative min-h-screen bg-background text-foreground selection:bg-primary/20 selection:text-primary overflow-x-hidden">
      <header className="relative z-10 border-b border-border bg-background/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="flex items-center gap-3 group">
            <span className="flex items-center justify-center shrink-0">
              <AtheneumLogo size={32} />
            </span>
            <div className="flex flex-col">
              <span className="font-serif font-bold text-lg leading-tight tracking-tight text-foreground group-hover:text-primary transition-colors">
                Atheneum
              </span>
              <span className="font-mono text-[10px] text-muted-foreground tracking-wider uppercase">
                Personal Study Vault
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Button asChild variant="ghost" size="sm" className="text-xs h-8.5">
              <Link to="/">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back to Home
              </Link>
            </Button>
            <Button asChild size="sm" className="text-xs h-8.5">
              <Link to="/auth">Sign in</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <BackButton label="Back to previous" fallback="/" />

        <div className="space-y-4 border-b border-border pb-8">
          <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-primary">
            <Cookie className="h-3.5 w-3.5" />
            <span>Cookie Disclosure &amp; Preferences</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-foreground">
            Cookie Notice &amp; Preferences
          </h1>
          <p className="text-sm text-muted-foreground">Effective Date: March 2025 · Version 1.0</p>
        </div>

        {/* Legal Entity Placeholders Banner */}
        <div className="mt-8 rounded-xl border border-primary/30 bg-primary/5 p-4 space-y-2 text-xs">
          <div className="font-semibold text-foreground flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" /> Operator Identification &amp; Contact
            Placeholders
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <Building className="h-3.5 w-3.5 text-primary" />
              <span>
                Operator: <strong className="text-foreground font-mono">[BUSINESS_NAME]</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              <span>
                Address: <strong className="text-foreground font-mono">[BUSINESS_ADDRESS]</strong>
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-primary" />
              <span>
                Contact: <strong className="text-foreground font-mono">[CONTACT_EMAIL]</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Preferences Card */}
        <div className="mt-8 rounded-xl border border-border/80 bg-card p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-serif text-lg font-bold text-foreground">
                Your Analytics Cookie Choice
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                You can toggle anonymous usage analytics on or off at any time.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-foreground">
                {consent === "granted" ? "Analytics: Enabled" : "Analytics: Disabled"}
              </span>
              <Switch
                checked={consent === "granted"}
                onCheckedChange={handleToggleConsent}
                aria-label="Toggle anonymous analytics cookies"
              />
            </div>
          </div>
        </div>

        {/* Policy Text */}
        <div className="mt-10 space-y-8 text-sm sm:text-base leading-relaxed text-muted-foreground">
          <section className="space-y-3">
            <h2 className="font-serif text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <Lock className="h-5 w-5 text-primary" /> 1. What Are Cookies?
            </h2>
            <p>
              Cookies are small data files placed on your browser or device when you visit an online
              service. They enable web applications to remember your login session, maintain user
              security, and preserve your chosen display theme across visits.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" /> 2. Essential Cookies (Strictly
              Necessary)
            </h2>
            <p>
              These cookies and local storage tokens are essential to provide you with secure access
              to Atheneum. They cannot be turned off because the platform cannot function without
              them:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-xs sm:text-sm">
              <li>
                <strong>Authentication &amp; Session Tokens:</strong> Session identifiers issued by
                your local PC vault or Firebase Auth to verify your identity across page
                navigations.
              </li>
              <li>
                <strong>Theme Preferences:</strong> Local storage flags (
                <code className="text-xs font-mono bg-muted px-1 py-0.5 rounded">
                  atheneum_device_theme
                </code>
                ) preserving your light, dark, or parchment reading preferences.
              </li>
              <li>
                <strong>Cookie Consent Choice:</strong> A local token recording whether you have
                opted into or out of optional analytics.
              </li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="font-serif text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <Cookie className="h-5 w-5 text-primary" /> 3. Analytics Cookies (Optional / Opt-In)
            </h2>
            <p>
              With your permission, Atheneum records aggregate, privacy-friendly event metrics (such
              as page views and feature usage) to evaluate system stability and improve study
              workflows.
            </p>
            <p>
              <strong className="text-foreground">Strict Anti-Surveillance Guarantee:</strong> We
              never log marginalia notes, personal document contents, reading transcripts, or
              personal identifiers in analytics telemetry.
            </p>
          </section>

          <section className="space-y-3 border-t border-border/80 pt-8">
            <h2 className="font-serif text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <Mail className="h-5 w-5 text-primary" /> 4. Contacting the Operator
            </h2>
            <p>
              For inquiries regarding this Cookie Policy or your privacy preferences, please contact{" "}
              <strong className="text-foreground font-mono">[BUSINESS_NAME]</strong> at{" "}
              <strong className="text-foreground font-mono">[CONTACT_EMAIL]</strong> or by postal
              mail at <strong className="text-foreground font-mono">[BUSINESS_ADDRESS]</strong>.
            </p>
            <p className="text-xs text-muted-foreground">
              Governing Law: <strong className="text-foreground font-mono">[GOVERNING_LAW]</strong>.
            </p>
          </section>
        </div>
      </main>

      <footer className="relative z-10 border-t border-border/80 py-10 bg-background/60 backdrop-blur-xs mt-16">
        <div className="mx-auto flex max-w-5xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} Atheneum by [BUSINESS_NAME]. All rights reserved.</p>
          <div className="flex items-center gap-4 text-xs">
            <Link to="/privacy" className="hover:text-foreground transition-colors">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-foreground transition-colors">
              Terms of Service
            </Link>
            <Link to="/cookies" className="hover:text-foreground transition-colors">
              Cookie Notice
            </Link>
            <Link to="/contact" className="hover:text-foreground transition-colors">
              Contact
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
