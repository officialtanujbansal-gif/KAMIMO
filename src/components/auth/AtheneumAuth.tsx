import React, { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { AtheneumBrandLockup } from "@/components/AtheneumLogo";
import { useAuth } from "@/hooks/useAuth";
import { useDeviceTheme } from "@/lib/deviceTheme";
import {
  Eye,
  EyeOff,
  ArrowLeft,
  Mail,
  Lock,
  User,
  BookOpen,
  FileText,
  HardDrive,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sun,
  Moon,
} from "lucide-react";

function GoogleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" {...props}>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.28 1.48-1.13 2.73-2.4 3.58v2.98h3.88c2.27-2.09 3.54-5.17 3.54-8.8z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.87-2.99c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.94H1.28v3.09C3.25 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.31A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.58.38-2.31V6.6H1.28A11.98 11.98 0 0 0 0 12c0 1.93.46 3.76 1.28 5.4z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0 7.31 0 3.25 2.7 1.28 6.6l4 3.09C6.23 6.86 8.88 4.75 12 4.75z"
      />
    </svg>
  );
}

import { ActionTooltip } from "@/components/ui/icon-tooltip";

export interface AtheneumAuthProps {
  redirectPath?: string;
}

export function AtheneumAuth({ redirectPath = "/home" }: AtheneumAuthProps) {
  const navigate = useNavigate();
  const { signInEmail, signUpEmail, signInWithGoogle, signInGuest, resetPassword } = useAuth();
  const { isDark, toggleDarkMode } = useDeviceTheme();

  const [mode, setMode] = useState<"signin" | "register" | "forgot">("signin");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
  }>({});

  const busy = loading || googleLoading;

  const navigateToTarget = (target: string) => {
    try {
      void navigate({ to: target });
    } catch {
      window.location.href = target;
    }
  };

  const handleGoogleSignIn = async () => {
    if (busy) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      setStatusMessage("Signed in with Google. Opening your study workspace...");
      setTimeout(() => navigateToTarget(redirectPath), 120);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Could not complete Google sign-in. Please retry.",
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleLocalPcContinue = async () => {
    if (busy) return;
    setErrorMessage(null);
    setStatusMessage("Opening your Local PC Scholar Vault...");
    try {
      await signInGuest("Local Scholar");
      setTimeout(() => navigateToTarget(redirectPath), 120);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Could not open Local PC Vault.");
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const formData = new FormData(e.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const name = String(formData.get("name") ?? "").trim();

    const nextFieldErrors: { name?: string; email?: string; password?: string } = {};

    if (mode === "register" && !name) {
      nextFieldErrors.name = "Please enter your full name.";
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      nextFieldErrors.email = "Please enter a valid email address (e.g. scholar@university.edu).";
    }
    if (mode !== "forgot") {
      if (!password) {
        nextFieldErrors.password = "Please enter your password.";
      } else if (mode === "register" && password.length < 6) {
        nextFieldErrors.password = "Password must be at least 6 characters long.";
      }
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      const firstErrorId = nextFieldErrors.name
        ? "field-name"
        : nextFieldErrors.email
          ? "field-email"
          : "field-password";
      document.getElementById(firstErrorId)?.focus();
      return;
    }

    setFieldErrors({});

    if (mode === "forgot") {
      setLoading(true);
      try {
        const res = await resetPassword(email);
        setStatusMessage(res.message);
      } catch (err: unknown) {
        setErrorMessage(
          err instanceof Error ? err.message : "Password reset encountered an issue. Please retry.",
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      if (mode === "signin") {
        const res = await signInEmail(email, password);
        setStatusMessage(
          res.isLocalFallback
            ? "Signed into your Local PC Vault..."
            : "Signed in. Opening your workspace...",
        );
      } else {
        const res = await signUpEmail(email, password, name);
        setStatusMessage(
          res.isLocalFallback
            ? "Local PC Vault account created..."
            : "Scholar account created. Opening your workspace...",
        );
      }
      setTimeout(() => navigateToTarget(redirectPath), 120);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Authentication failed. Please check your details.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      id="atheneum-auth-root"
      className="atheneum-css-scene relative flex min-h-screen items-center justify-center px-4 py-8 sm:px-6 lg:px-8 text-foreground selection:bg-primary/20 selection:text-primary font-sans overflow-hidden"
    >
      <div aria-hidden="true" className="atheneum-css-grid pointer-events-none fixed inset-0" />
      <div
        aria-hidden="true"
        className="hero-orb-amber pointer-events-none fixed -top-24 -left-24 h-[420px] w-[420px] rounded-full blur-[95px] opacity-40 dark:opacity-65"
      />
      <div
        aria-hidden="true"
        className="hero-orb-blue pointer-events-none fixed bottom-[-12%] right-[-8%] h-[460px] w-[460px] rounded-full blur-[100px] opacity-35 dark:opacity-65"
      />

      <div className="relative z-10 w-full max-w-4xl">
        {/* Top Bar */}
        <div className="mb-6 flex items-center justify-between">
          <Link
            id="auth-back-to-home"
            to="/"
            className="group inline-flex items-center gap-2 rounded-full border border-border bg-card/85 backdrop-blur-sm px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:border-primary/50"
            aria-label="Return to Kamimo Home"
          >
            <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span>Return to Kamimo</span>
          </Link>

          <button
            type="button"
            onClick={toggleDarkMode}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/85 backdrop-blur-sm px-3.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors cursor-pointer"
            aria-label="Toggle Kamimo theme"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{isDark ? "Paper Light" : "Midnight Slate"}</span>
          </button>
        </div>

        {/* Unified Bento Bezel Card */}
        <div
          id="auth-container-card"
          className="atheneum-display-bezel overflow-hidden rounded-2xl"
        >
          <div aria-hidden="true" className="atheneum-prismatic-rule h-[3px] w-full" />
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Illustrated Editorial Pane */}
            <div
              id="auth-hero-pane"
              className="relative hidden flex-col justify-between border-r border-border/80 bg-muted/25 p-8 lg:col-span-5 lg:flex"
            >
              <div>
                <div className="flex flex-col items-start">
                  <AtheneumBrandLockup logoSize={96} />
                </div>

                <div className="mt-8 space-y-6">
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-foreground">
                      Quiet Reading &amp; Course Mastery
                    </h2>
                    <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
                      Read PDFs on archival paper, resume YouTube lectures at the exact second, and
                      keep every file stored safely on your PC.
                    </p>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-start gap-3 rounded-lg border border-border/80 bg-background/70 p-3">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-foreground">
                          Books, Shelves &amp; Chapters
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Shelve subjects as books, open chapters, and read files right inside.
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 rounded-lg border border-border/80 bg-background/70 p-3">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <HardDrive className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-foreground">
                          Saved Directly on Your PC
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Documents, notes, and backups persist locally on your machine.
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 rounded-lg border border-border/80 bg-background/70 p-3">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <BookOpen className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-foreground">
                          Course Playlists &amp; AI Recall
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Full YouTube syllabus tracking and grounded study summaries.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-border/70 text-[11px] text-muted-foreground">
                Login verifies your identity; all study data is stored directly on your device.
              </div>
            </div>

            {/* Right Form Pane */}
            <div id="auth-form-pane" className="p-6 sm:p-8 lg:col-span-7">
              <div className="mb-6 flex justify-center lg:hidden">
                <AtheneumBrandLockup logoSize={72} />
              </div>

              <div className="mb-6">
                <h1 className="font-serif text-2xl font-semibold tracking-tight text-foreground">
                  {mode === "signin" && "Sign in to your study desk"}
                  {mode === "register" && "Create your scholar account"}
                  {mode === "forgot" && "Reset your password"}
                </h1>
                <p className="mt-1 text-xs text-muted-foreground">
                  {mode === "signin" &&
                    "Sign in to verify your scholar profile, or continue directly on this device."}
                  {mode === "register" &&
                    "Create an account for identity verification—your courses, PDFs, and notes stay on this device."}
                  {mode === "forgot" &&
                    "Enter your email address to receive a password reset link."}
                </p>
              </div>

              {mode !== "forgot" && (
                <div className="mb-5">
                  <button
                    id="auth-google-btn"
                    type="button"
                    disabled={busy}
                    onClick={handleGoogleSignIn}
                    className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-border bg-background py-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    {googleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
                    <span>Continue with Google</span>
                  </button>

                  <div className="relative my-5">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-border" />
                    </div>
                    <div className="relative flex justify-center">
                      <span className="bg-card px-2.5 text-[10px] font-mono uppercase tracking-wider text-muted-foreground">
                        Or use email
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {mode !== "forgot" && (
                <div
                  id="auth-mode-tabs"
                  className="mb-5 grid grid-cols-2 rounded-lg border border-border bg-muted/50 p-1 text-xs font-semibold"
                >
                  <button
                    id="tab-btn-signin"
                    type="button"
                    onClick={() => {
                      setMode("signin");
                      setErrorMessage(null);
                      setStatusMessage(null);
                      setFieldErrors({});
                    }}
                    className={`rounded-md py-2 transition-all cursor-pointer ${
                      mode === "signin"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    id="tab-btn-register"
                    type="button"
                    onClick={() => {
                      setMode("register");
                      setErrorMessage(null);
                      setStatusMessage(null);
                      setFieldErrors({});
                    }}
                    className={`rounded-md py-2 transition-all cursor-pointer ${
                      mode === "register"
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Register
                  </button>
                </div>
              )}

              {errorMessage && (
                <div
                  id="auth-error-banner"
                  role="alert"
                  className="mb-4 flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="flex-1">{errorMessage}</div>
                </div>
              )}

              {statusMessage && (
                <div
                  id="auth-status-banner"
                  role="status"
                  className="mb-4 flex items-start gap-2.5 rounded-lg border border-emerald-600/30 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-800 dark:text-emerald-300"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <div className="flex-1">{statusMessage}</div>
                </div>
              )}

              <form
                id="atheneum-auth-form"
                noValidate
                onSubmit={handleSubmit}
                className="space-y-4"
              >
                {mode === "register" && (
                  <div>
                    <label
                      htmlFor="field-name"
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground"
                    >
                      <User className="h-3.5 w-3.5 text-muted-foreground" />
                      <span>Full Name</span>
                    </label>
                    <input
                      id="field-name"
                      name="name"
                      type="text"
                      disabled={busy}
                      autoComplete="name"
                      placeholder="Ada Lovelace"
                      aria-invalid={Boolean(fieldErrors.name)}
                      aria-describedby={fieldErrors.name ? "field-name-error" : undefined}
                      onChange={() => {
                        if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                      }}
                      className={`w-full rounded-lg border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 disabled:opacity-50 ${
                        fieldErrors.name
                          ? "border-destructive focus:border-destructive focus:ring-destructive"
                          : "border-input focus:border-primary focus:ring-primary"
                      }`}
                    />
                    {fieldErrors.name && (
                      <p
                        id="field-name-error"
                        role="alert"
                        className="mt-1 text-xs font-medium text-destructive"
                      >
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="field-email"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-foreground"
                  >
                    <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Email Address</span>
                  </label>
                  <input
                    id="field-email"
                    name="email"
                    type="email"
                    inputMode="email"
                    disabled={busy}
                    autoComplete="username email"
                    placeholder="scholar@university.edu"
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? "field-email-error" : undefined}
                    onChange={() => {
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                    }}
                    className={`w-full rounded-lg border bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 disabled:opacity-50 ${
                      fieldErrors.email
                        ? "border-destructive focus:border-destructive focus:ring-destructive"
                        : "border-input focus:border-primary focus:ring-primary"
                    }`}
                  />
                  {fieldErrors.email && (
                    <p
                      id="field-email-error"
                      role="alert"
                      className="mt-1 text-xs font-medium text-destructive"
                    >
                      {fieldErrors.email}
                    </p>
                  )}
                </div>

                {mode !== "forgot" && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="field-password"
                        className="flex items-center gap-1.5 text-xs font-medium text-foreground"
                      >
                        <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>Password</span>
                      </label>
                      {mode === "signin" && (
                        <button
                          id="auth-forgot-pwd-btn"
                          type="button"
                          onClick={() => {
                            setMode("forgot");
                            setErrorMessage(null);
                            setStatusMessage(null);
                            setFieldErrors({});
                          }}
                          className="text-[11px] font-medium text-primary hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>

                    <div className="relative">
                      <input
                        id="field-password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        disabled={busy}
                        autoComplete={mode === "signin" ? "current-password" : "new-password"}
                        placeholder="••••••••"
                        aria-invalid={Boolean(fieldErrors.password)}
                        aria-describedby={fieldErrors.password ? "field-password-error" : undefined}
                        onChange={() => {
                          if (fieldErrors.password) {
                            setFieldErrors((p) => ({ ...p, password: undefined }));
                          }
                        }}
                        className={`w-full rounded-lg border bg-background py-2.5 pl-3.5 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 disabled:opacity-50 ${
                          fieldErrors.password
                            ? "border-destructive focus:border-destructive focus:ring-destructive"
                            : "border-input focus:border-primary focus:ring-primary"
                        }`}
                      />
                      <ActionTooltip label={showPassword ? "Hide password" : "Show password"}>
                        <button
                          id="auth-toggle-pwd-visibility"
                          type="button"
                          disabled={busy}
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </ActionTooltip>
                    </div>
                    {fieldErrors.password && (
                      <p
                        id="field-password-error"
                        role="alert"
                        className="mt-1 text-xs font-medium text-destructive"
                      >
                        {fieldErrors.password}
                      </p>
                    )}
                  </div>
                )}

                <button
                  id="auth-submit-btn"
                  type="submit"
                  disabled={busy}
                  title={busy ? "Please wait for the current sign-in request to finish" : undefined}
                  className="atheneum-vault-btn mt-2 flex w-full items-center justify-center rounded-full py-2.5 text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Signing in…</span>
                    </span>
                  ) : (
                    <span>
                      {mode === "signin" && "Sign In"}
                      {mode === "register" && "Create Account"}
                      {mode === "forgot" && "Send Reset Link"}
                    </span>
                  )}
                </button>

                {mode !== "forgot" && (
                  <div className="pt-1">
                    <button
                      id="auth-guest-btn"
                      type="button"
                      disabled={busy}
                      onClick={handleLocalPcContinue}
                      className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-muted/40 py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted cursor-pointer"
                    >
                      <HardDrive className="h-3.5 w-3.5 text-primary" />
                      <span>Continue Locally on This PC</span>
                    </button>
                  </div>
                )}

                {mode === "forgot" && (
                  <div className="text-center">
                    <button
                      id="auth-back-to-signin-btn"
                      type="button"
                      onClick={() => {
                        setMode("signin");
                        setErrorMessage(null);
                        setStatusMessage(null);
                      }}
                      className="text-xs font-medium text-primary hover:underline cursor-pointer"
                    >
                      Back to Sign In
                    </button>
                  </div>
                )}
              </form>

              <div className="mt-8 border-t border-border pt-4 flex items-center justify-center gap-4 text-[11px] text-muted-foreground">
                <Link to="/privacy" className="hover:text-foreground transition-colors">
                  Privacy
                </Link>
                <span>·</span>
                <Link to="/terms" className="hover:text-foreground transition-colors">
                  Terms
                </Link>
                <span>·</span>
                <Link to="/contact" className="hover:text-foreground transition-colors">
                  Contact
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
