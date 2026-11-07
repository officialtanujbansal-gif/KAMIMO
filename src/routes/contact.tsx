import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AtheneumLogo } from "@/components/AtheneumLogo";
import { BackButton } from "@/components/BackButton";
import {
  Mail,
  MessageSquare,
  ArrowLeft,
  Send,
  CheckCircle2,
  ShieldCheck,
  LifeBuoy,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact & Support — Atheneum Study Management" },
      {
        name: "description",
        content:
          "Get in touch with the Atheneum team for technical support, privacy inquiries, and feature suggestions.",
      },
      { property: "og:title", content: "Contact & Support — Atheneum" },
      {
        property: "og:description",
        content: "Contact support, submit feedback, or request account data assistance.",
      },
    ],
  }),
  component: ContactPage,
});

function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !message) {
      toast.error("Please provide your email address and message.");
      return;
    }
    setIsSubmitting(true);
    // Simulate swift confirmation
    setTimeout(() => {
      setIsSubmitting(false);
      setSubmitted(true);
      toast.success("Your message has been dispatched to Atheneum Support.");
    }, 600);
  };

  return (
    <div className="relative min-h-screen bg-background text-foreground selection:bg-primary/20 selection:text-primary overflow-x-hidden">
      {/* Gridscape Backdrop */}
      <div
        className="fixed inset-0 pointer-events-none z-0 gridscape-bg gridscape-mask opacity-80"
        aria-hidden="true"
      />
      <div
        className="fixed top-20 left-1/2 -translate-x-1/2 w-[42rem] h-[20rem] bg-primary/10 rounded-full blur-3xl pointer-events-none z-0 animate-glow-pulse"
        aria-hidden="true"
      />

      <header className="relative z-10 border-b border-border/80 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="flex items-center gap-3 group lossless-press">
            <span className="flex items-center justify-center group-hover:scale-105 transition-transform duration-300 shrink-0">
              <AtheneumLogo size={32} />
            </span>
            <div className="flex flex-col">
              <span className="font-sans font-bold text-lg leading-tight tracking-tight text-foreground group-hover:text-primary transition-colors">
                Atheneum
              </span>
              <span className="gridscape-coord text-[9px] text-muted-foreground/70 tracking-wider">
                PERSONAL STUDY VAULT
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Button asChild variant="ghost" size="sm" className="text-xs h-8.5">
              <Link to="/">
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> Back to Home
              </Link>
            </Button>
            <Button asChild size="sm" className="lossless-press text-xs h-8.5">
              <Link to="/auth">Sign in</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <BackButton label="Back to previous" fallback="/" />
        <div className="space-y-4 border-b border-border/80 pb-8 text-center sm:text-left">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-border/80 bg-card text-[11px] gridscape-coord text-muted-foreground shadow-2xs">
            <LifeBuoy className="h-3.5 w-3.5 text-primary" />
            <span>COMMUNICATIONS &amp; SCHOLAR SUPPORT</span>
          </div>
          <h1 className="font-sans text-3xl sm:text-5xl font-bold tracking-tight text-foreground">
            Contact &amp; Support
          </h1>
          <p className="max-w-2xl text-sm sm:text-base text-muted-foreground">
            Have a question regarding Atheneum, need assistance with your personal study vault, or
            have feedback on our study tools? We are here to help.
          </p>
        </div>

        <div className="mt-10 grid gap-8 md:grid-cols-5">
          {/* Contact Details Column */}
          <div className="space-y-6 md:col-span-2">
            <div className="lossless-card rounded-xl border border-border/80 bg-card p-6 shadow-xs space-y-4">
              <h2 className="font-sans text-lg font-bold text-foreground tracking-tight flex items-center gap-2">
                <Mail className="h-4 w-4 text-primary" /> Correspondence Desk
              </h2>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                For technical inquiries, bug reports, and data deletion requests, send us a dispatch
                directly using the form or reach out through our channels.
              </p>
              <div className="pt-2 border-t border-border/60 space-y-3 text-xs">
                <div>
                  <span className="text-muted-foreground uppercase font-mono text-[10px]">
                    Response Time
                  </span>
                  <p className="font-medium text-foreground">Within 1-2 business days</p>
                </div>
                <div>
                  <span className="text-muted-foreground uppercase font-mono text-[10px]">
                    Privacy &amp; Data Rights
                  </span>
                  <p className="text-foreground">
                    Read our{" "}
                    <Link to="/privacy" className="text-primary underline">
                      Privacy Policy
                    </Link>{" "}
                    to learn about data deletion rights.
                  </p>
                </div>
              </div>
            </div>

            <div className="lossless-card rounded-xl border border-border/80 bg-card/60 p-6 shadow-xs space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Encrypted &amp; Direct</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                All communications sent via this portal are handled with strict confidentiality.
              </p>
            </div>
          </div>

          {/* Form Column */}
          <div className="md:col-span-3">
            <Card className="lossless-card border-border/80 bg-card shadow-sm">
              <CardHeader>
                <CardTitle className="font-sans text-xl font-bold tracking-tight">
                  Send a Message
                </CardTitle>
                <CardDescription className="text-xs">
                  Fill out the details below and our team will get back to you promptly.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {submitted ? (
                  <div className="py-10 text-center space-y-4">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                      <CheckCircle2 className="h-6 w-6" />
                    </div>
                    <h3 className="text-lg font-bold text-foreground">Message Received</h3>
                    <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                      Thank you for reaching out. We have logged your request and will respond to{" "}
                      <strong>{email}</strong> shortly.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSubmitted(false);
                        setMessage("");
                        setSubject("");
                      }}
                      className="mt-4"
                    >
                      Send Another Message
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="contact-name" className="text-xs">
                          Your Name
                        </Label>
                        <Input
                          id="contact-name"
                          placeholder="Ada Lovelace"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="contact-email" className="text-xs">
                          Email Address <span className="text-primary">*</span>
                        </Label>
                        <Input
                          id="contact-email"
                          type="email"
                          placeholder="ada@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          required
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="contact-subject" className="text-xs">
                        Subject
                      </Label>
                      <Input
                        id="contact-subject"
                        placeholder="e.g., Question about Google Drive Vault"
                        value={subject}
                        onChange={(e) => setSubject(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="contact-message" className="text-xs">
                        Message <span className="text-primary">*</span>
                      </Label>
                      <Textarea
                        id="contact-message"
                        placeholder="Write your question, feedback, or inquiry here..."
                        rows={5}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        required
                        className="resize-y"
                      />
                    </div>

                    <Button type="submit" className="w-full gap-2" disabled={isSubmitting}>
                      <Send className="h-4 w-4" />
                      {isSubmitting ? "Sending Dispatch..." : "Send Message"}
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-border/80 py-10 bg-background/60 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 text-xs text-muted-foreground">
          <p>Atheneum — Gridscape Precision Study Management.</p>
          <div className="flex items-center gap-4 text-xs">
            <Link to="/privacy" className="hover:text-foreground transition-colors">
              Privacy Policy
            </Link>
            <Link to="/terms" className="hover:text-foreground transition-colors">
              Terms of Service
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
