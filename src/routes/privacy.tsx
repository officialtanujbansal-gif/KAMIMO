import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { AtheneumLogo } from "@/components/AtheneumLogo";
import { BackButton } from "@/components/BackButton";
import {
  ShieldCheck,
  Lock,
  HardDrive,
  ArrowLeft,
  Mail,
  FileText,
  CheckCircle2,
} from "lucide-react";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Atheneum Study Management" },
      {
        name: "description",
        content:
          "Privacy Policy for Atheneum. Learn how Atheneum handles account information, optional personal Google Drive integration, and study data.",
      },
      { property: "og:title", content: "Privacy Policy — Atheneum" },
      {
        property: "og:description",
        content:
          "Transparent privacy details regarding personal Google Drive storage, authentication, and user data rights in Atheneum.",
      },
    ],
  }),
  component: PrivacyPolicyPage,
});

function PrivacyPolicyPage() {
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
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Transparency &amp; User Data Protection</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight text-foreground">
            Privacy Policy
          </h1>
          <p className="text-sm text-muted-foreground">
            Last Updated: March 2025 · Effective Immediately
          </p>
        </div>

        <div className="mt-10 space-y-10 text-sm sm:text-base leading-relaxed text-muted-foreground">
          {/* Section 1 */}
          <section className="space-y-3">
            <h2 className="font-sans text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <Lock className="h-5 w-5 text-primary" /> 1. Overview & Account Authentication
            </h2>
            <p>
              Atheneum is an architectural study workspace designed to help students, researchers,
              and scholars organize university courses, YouTube lectures, study notes, and personal
              academic documents in a focused environment.
            </p>
            <p>
              When you create an account on Atheneum, we collect your email address and an optional
              display name. Authentication is handled securely through standard email and password
              credentials. A Google account is not required to register or use Atheneum.
            </p>
          </section>

          {/* Section 2 */}
          <section className="space-y-3">
            <h2 className="font-sans text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <HardDrive className="h-5 w-5 text-primary" /> 2. Personal Google Drive Integration &
              Scopes
            </h2>
            <p>
              Google Drive integration in Atheneum is <strong>entirely optional</strong>. Google
              OAuth is only initiated when you explicitly click{" "}
              <em>&ldquo;Connect Google Drive&rdquo;</em> or upload a document to your personal
              study vault.
            </p>
            <div className="rounded-xl border border-border/80 bg-card p-5 space-y-3 shadow-xs">
              <h3 className="font-mono font-semibold text-foreground text-xs uppercase tracking-wider">
                Scope Limitation &amp; User Isolation
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                  <span>
                    <strong>Strict Scope:</strong> We request only{" "}
                    <code className="px-1.5 py-0.5 rounded bg-muted font-mono text-[11px]">
                      https://www.googleapis.com/auth/drive.file
                    </code>
                    . This permission allows Atheneum to access <em>only</em> the files and folders
                    created by Atheneum upon your instruction.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                  <span>
                    <strong>No Broad Access:</strong> Atheneum does <em>not</em> request or have
                    access to your broader Google Drive, Gmail, Google Calendar, Contacts, or Google
                    account settings.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                  <span>
                    <strong>Isolated Personal Storage:</strong> Files uploaded via Atheneum are sent
                    directly from your browser into a dedicated folder in your own Google Drive
                    titled <strong className="text-foreground">Atheneum Vault</strong>. We never
                    route files through shared storage buckets or service accounts.
                  </span>
                </li>
              </ul>
            </div>
          </section>

          {/* Section 3 */}
          <section className="space-y-3">
            <h2 className="font-sans text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" /> 3. Data Storage & Token Handling
            </h2>
            <p>
              To maintain strict multi-tenant privacy, Atheneum follows strict token and metadata
              rules:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
              <li>
                <strong>No Permanent Token Storage:</strong> Google OAuth access tokens are kept
                strictly in temporary, in-memory runtime state during your active browser session.
                Access tokens are <strong>never stored</strong> in our persistent database, in
                localStorage, in URLs, or in application logs.
              </li>
              <li>
                <strong>Drive Metadata in Atheneum:</strong> Atheneum only stores the document
                metadata necessary to organize your curriculum: document title, file size, MIME
                type, Google Drive file ID, webView link, and associated subject ID.
              </li>
              <li>
                <strong>Study Data:</strong> Your subjects, lecture watch percentages, timestamps,
                marginalia notes, and notification settings are stored securely in your private
                account database.
              </li>
            </ul>
          </section>

          {/* Section 4 */}
          <section className="space-y-3">
            <h2 className="font-sans text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" /> 4. Disconnecting Drive &amp; Data
              Deletion
            </h2>
            <p>You maintain total control over your connected storage and account data:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
              <li>
                <strong>Disconnecting Google Drive:</strong> You can disconnect Google Drive at any
                time from your Notification/Storage settings or Profile menu. Disconnecting clears
                all runtime tokens and disassociates your Drive.{" "}
                <em>Disconnecting does not delete</em> your files or the Atheneum Vault from your
                Google Drive.
              </li>
              <li>
                <strong>Revoking Google Access:</strong> You can also revoke Atheneum&apos;s
                authorization directly via Google Account Security settings (
                <a
                  href="https://myaccount.google.com/permissions"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline hover:text-primary/80"
                >
                  myaccount.google.com/permissions
                </a>
                ).
              </li>
              <li>
                <strong>Account Deletion:</strong> You can request complete deletion of your
                Atheneum account and all associated metadata at any time by contacting our support
                team. Upon request, all database rows, subjects, and study logs linked to your
                account will be permanently purged.
              </li>
            </ul>
          </section>

          {/* Section 5 */}
          <section className="space-y-3 border-t border-border/80 pt-8">
            <h2 className="font-sans text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
              <Mail className="h-5 w-5 text-primary" /> 5. Data Controller &amp; Contact Details
            </h2>
            <p>
              The data controller responsible for the processing of your personal information is{" "}
              <strong className="text-foreground font-mono">[BUSINESS_NAME]</strong>.
            </p>
            <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-1.5 text-xs text-muted-foreground">
              <p>
                <strong>Operator / Legal Entity:</strong>{" "}
                <span className="font-mono text-foreground">[BUSINESS_NAME]</span>
              </p>
              <p>
                <strong>Registered Office Address:</strong>{" "}
                <span className="font-mono text-foreground">[BUSINESS_ADDRESS]</span>
              </p>
              <p>
                <strong>Data Protection &amp; Support Inquiries:</strong>{" "}
                <span className="font-mono text-foreground">[CONTACT_EMAIL]</span>
              </p>
              <p>
                <strong>Governing Law &amp; Jurisdiction:</strong>{" "}
                <span className="font-mono text-foreground">[GOVERNING_LAW]</span>
              </p>
            </div>
            <p className="text-xs text-muted-foreground pt-1">
              You may also reach our team via our{" "}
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
          <p>Atheneum — Atelier Study Vault.</p>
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
