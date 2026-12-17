import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { AtheneumLogo } from "@/components/AtheneumLogo";
import { BackButton } from "@/components/BackButton";
import { BookOpen, ShieldCheck, Scale, ArrowLeft, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Service — Atheneum Study Management" },
      {
        name: "description",
        content:
          "Terms of Service for Atheneum. Educational use guidelines, study tools, intellectual property, and service terms.",
      },
      { property: "og:title", content: "Terms of Service — Atheneum" },
      {
        property: "og:description",
        content: "Terms governing the scholarly use of the Atheneum study workspace.",
      },
    ],
  }),
  component: TermsOfServicePage,
});

function TermsOfServicePage() {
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
            <Scale className="h-3.5 w-3.5" />
            <span>Terms &amp; Conditions of Use</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-foreground">
            Terms of Service
          </h1>
          <p className="text-sm text-muted-foreground">
            Last Updated: March 2025 · Effective Immediately
          </p>
        </div>

        <div className="mt-10 space-y-10 text-sm sm:text-base leading-relaxed text-muted-foreground">
          {/* Section 1 */}
          <section className="space-y-3">
            <h2 className="font-sans text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" /> 1. Acceptance of Terms & Educational
              Purpose
            </h2>
            <p>
              By accessing or using Atheneum, you agree to be bound by these Terms of Service and
              our Privacy Policy. Atheneum is an academic productivity and study workspace built to
              assist learners in tracking syllabus courses, educational YouTube lectures, personal
              notes, and academic readings.
            </p>
            <p>
              You agree to use Atheneum solely for lawful educational, research, and personal study
              purposes.
            </p>
          </section>

          {/* Section 2 */}
          <section className="space-y-3">
            <h2 className="font-sans text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" /> 2. User Accounts &amp; Security
            </h2>
            <p>
              To access saved curriculum features, you must register using a valid email address and
              password. You are responsible for maintaining the confidentiality of your login
              credentials and for all activities occurring under your account.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
              <li>You must provide accurate and current registration information.</li>
              <li>You may not share your account or access another user&apos;s workspace.</li>
              <li>Notify us promptly if you suspect unauthorized access to your account.</li>
            </ul>
          </section>

          {/* Section 3 */}
          <section className="space-y-3">
            <h2 className="font-sans text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <Scale className="h-5 w-5 text-primary" /> 3. Google Drive Integration & User Content
            </h2>
            <p>
              Atheneum provides an optional direct-to-cloud integration with personal Google Drive
              accounts:
            </p>
            <div className="rounded-xl border border-border/80 bg-card p-5 space-y-3 shadow-xs">
              <ul className="space-y-2 text-xs sm:text-sm">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                  <span>
                    <strong>Ownership:</strong> You retain full ownership and intellectual property
                    rights of all study materials, PDFs, notes, and documents you upload to your
                    personal Google Drive or create in Atheneum.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                  <span>
                    <strong>Responsibility for Materials:</strong> You represent that you have the
                    right to store and reference the academic materials and media links you import
                    into your study vault.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                  <span>
                    <strong>Third-Party Content:</strong> Embedded lectures from YouTube or external
                    links remain subject to the respective terms and policies of their third-party
                    hosts.
                  </span>
                </li>
              </ul>
            </div>
          </section>

          {/* Section 4 */}
          <section className="space-y-3">
            <h2 className="font-sans text-xl font-bold text-foreground tracking-tight">
              4. AI Tutor & Educational Assistance
            </h2>
            <p>
              The built-in scholarly AI tutor (AthenAI) generates summaries, study guides, and
              concept breakdowns to aid your learning process. AI-generated explanations are
              provided as supplementary educational aids. Users are encouraged to verify important
              formulas, historical citations, and academic claims against primary academic
              literature and course curricula.
            </p>
          </section>

          {/* Section 5 */}
          <section className="space-y-3 border-t border-border/80 pt-8">
            <h2 className="font-sans text-xl font-bold text-foreground tracking-tight">
              5. Service Availability & Modifications
            </h2>
            <p>
              We continually refine and improve Atheneum&apos;s workspace tools. We reserve the
              right to modify features, update performance metrics, and enhance security as
              educational needs evolve.
            </p>
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-1.5 text-xs text-muted-foreground mt-4">
              <p>
                <strong>Service Operator:</strong>{" "}
                <span className="font-mono text-foreground">[BUSINESS_NAME]</span>
              </p>
              <p>
                <strong>Principal Address:</strong>{" "}
                <span className="font-mono text-foreground">[BUSINESS_ADDRESS]</span>
              </p>
              <p>
                <strong>Legal Notices &amp; Inquiries:</strong>{" "}
                <span className="font-mono text-foreground">[CONTACT_EMAIL]</span>
              </p>
              <p>
                <strong>Governing Law &amp; Jurisdiction:</strong>{" "}
                <span className="font-mono text-foreground">[GOVERNING_LAW]</span>
              </p>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              For any questions regarding these Terms of Service, please visit our{" "}
              <Link
                to="/contact"
                className="text-primary underline hover:text-primary/80 font-medium"
              >
                Contact Page
              </Link>
              .
            </p>
          </section>
        </div>
      </main>

      <footer className="relative z-10 border-t border-border/80 py-10 bg-background/60 backdrop-blur-xs">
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
