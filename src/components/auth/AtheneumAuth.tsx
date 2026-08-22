import React, { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { AtheneumLogo } from "@/components/AtheneumLogo";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured, isFetchNetworkError } from "@/lib/authVault";
import {
  Eye,
  EyeOff,
  ArrowLeft,
  Mail,
  Lock,
  User,
  ShieldCheck,
  BookOpen,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Loader2,
  HardDrive,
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

export interface AtheneumAuthProps {
  /** Same-origin path to send the browser to after a successful auth round-trip. */
  redirectPath?: string;
}

export function AtheneumAuth({ redirectPath = "/dashboard" }: AtheneumAuthProps) {
  const navigate = useNavigate();
  const { signInEmail, signUpEmail, signInWithGoogle, signInGuest, resetPassword } = useAuth();

  // Mode: "signin" | "register" | "forgot"
  const [mode, setMode] = useState<"signin" | "register" | "forgot">("signin");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isLiveCloud = isSupabaseConfigured();
  const busy = loading || googleLoading;

  const navigateToTarget = (target: string) => {
    try {
      navigate({ to: target });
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
      const result = await signInWithGoogle(redirectPath);
      if (!result.requiresRedirect) {
        setStatusMessage("Welcome, Scholar! Loading your Google-linked vault...");
        setTimeout(() => {
          navigateToTarget(redirectPath);
        }, 150);
      }
    } catch (err: unknown) {
      if (isFetchNetworkError(err)) {
        // Fallback to guest mode
        await signInGuest();
        setStatusMessage("Network unavailable. Logged into Offline Scholar Vault.");
        setTimeout(() => navigateToTarget(redirectPath), 150);
      } else {
        setErrorMessage(
          err instanceof Error ? err.message : "Couldn't complete Google sign-in. Please retry.",
        );
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleGuestContinue = async () => {
    setStatusMessage("Opening workspace in Guest Scholar mode...");
    try {
      await signInGuest();
      setTimeout(() => {
        navigateToTarget(redirectPath);
      }, 150);
    } catch (err) {
      console.warn("Guest signin note:", err);
      navigateToTarget(redirectPath);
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

    if (!email) {
      setErrorMessage("Please provide a valid email address.");
      return;
    }

    if (mode === "forgot") {
      setLoading(true);
      try {
        const res = await resetPassword(email);
        setStatusMessage(res.message || "Password reset instructions processed.");
      } catch (err: unknown) {
        setErrorMessage(
          err instanceof Error ? err.message : "Password reset encountered an issue. Please retry.",
        );
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!password) {
      setErrorMessage("Please enter your password.");
      return;
    }

    if (mode === "register" && password.length < 6) {
      setErrorMessage("Password must be at least 6 characters long.");
      return;
    }

    setLoading(true);

    try {
      if (mode === "signin") {
        const res = await signInEmail(email, password);
        if (res.isLocalFallback) {
          setStatusMessage("Welcome back! Loading your Local Scholar Vault...");
        } else {
          setStatusMessage("Welcome back! Loading your cloud workspace...");
        }
        setTimeout(() => {
          navigateToTarget(redirectPath);
        }, 150);
      } else {
        const res = await signUpEmail(email, password, name);
        if (res.isLocalFallback) {
          setStatusMessage("Scholar account created in Local Vault! Loading your workspace...");
        } else {
          setStatusMessage("Account created successfully! Loading your cloud vault...");
        }
        setTimeout(() => {
          navigateToTarget(redirectPath);
        }, 150);
      }
    } catch (err: unknown) {
      let message = "Authentication encountered an error. Please retry.";
      if (err instanceof Error) {
        if (
          err.message.includes("Invalid login credentials") ||
          err.message.includes("invalid-credential")
        ) {
          message = "Invalid email or password. Please verify and try again.";
        } else if (
          err.message.includes("already registered") ||
          err.message.includes("already exists")
        ) {
          message = "An account with this email already exists. Please sign in instead.";
        } else if (isFetchNetworkError(err)) {
          // If a network error occurred despite attempts, let's gracefully sign them into local vault
          try {
            await signInEmail(email, password);
            setStatusMessage("Logged into Local Scholar Vault (Cloud sync paused).");
            setTimeout(() => navigateToTarget(redirectPath), 150);
            return;
          } catch {
            message = "Unable to reach the authentication service. Please check your connection.";
          }
        } else {
          message = err.message;
        }
      }
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      id="atheneum-auth-root"
      className="relative flex min-h-screen items-center justify-center bg-background px-4 py-8 sm:px-6 lg:px-8 text-foreground selection:bg-primary/20 selection:text-primary font-sans"
    >
      {/* Background Architectural Grid Accent */}
      <div
        className="fixed inset-0 pointer-events-none z-0 gridscape-bg opacity-50"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-4xl">
        {/* Navigation Bar */}
        <div className="mb-6 flex items-center justify-between">
          <Link
            id="auth-back-to-home"
            to="/"
            className="group inline-flex items-center gap-2 rounded-lg border border-border/60 bg-card/60 px-3 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur-xs transition-colors hover:border-border hover:bg-card hover:text-foreground"
            aria-label="Return to Atheneum Home"
          >
            <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
            <span>Return to Atheneum</span>
          </Link>

          <div className="flex items-center gap-2">
            {isLiveCloud ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                <span>Supabase Auth Cloud Secured</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                <HardDrive className="h-3 w-3" />
                <span>Local Scholar Vault Ready</span>
              </span>
            )}
          </div>
        </div>

        {/* Unified Card Container */}
        <div
          id="auth-container-card"
          className="grid grid-cols-1 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-lg lg:grid-cols-12"
        >
          {/* Left Feature Showcase Pane (Desktop) */}
          <div
            id="auth-hero-pane"
            className="relative hidden flex-col justify-between border-r border-border/70 bg-muted/40 p-8 lg:col-span-5 lg:flex"
          >
            <div>
              <div className="flex items-center gap-3">
                <AtheneumLogo size={36} />
                <div>
                  <div className="font-bold text-xl tracking-tight text-foreground">Atheneum</div>
                  <div className="gridscape-coord text-[10px] tracking-wider text-muted-foreground">
                    STUDY MANAGEMENT
                  </div>
                </div>
              </div>

              <div className="mt-8 space-y-6">
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    Precision Study Workspace
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                    Organize your academic materials, YouTube playlists, lecture notes, and document
                    telemetry in one focused space.
                  </p>
                </div>

                <div className="space-y-3.5">
                  <div className="flex items-start gap-3 rounded-lg border border-border/50 bg-background/50 p-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <BookOpen className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-foreground">Curated Playlists</div>
                      <div className="text-[11px] text-muted-foreground">
                        Structured video courses with synced playback timestamps.
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-lg border border-border/50 bg-background/50 p-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-foreground">
                        Scholarly Marginalia
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Take granular notes beside every lecture and syllabus module.
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-lg border border-border/50 bg-background/50 p-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                      <KeyRound className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-foreground">Personal Vault</div>
                      <div className="text-[11px] text-muted-foreground">
                        High-performance persistence with isolated user profiles.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-border/60 text-[11px] text-muted-foreground">
              {isLiveCloud
                ? "Encrypted session management powered by Supabase Auth."
                : "Safe local persistence with instant offline access."}
            </div>
          </div>

          {/* Right Main Authentication Form Pane */}
          <div id="auth-form-pane" className="p-6 sm:p-8 lg:col-span-7">
            {/* Mobile Header Branding */}
            <div className="mb-6 flex items-center gap-3 lg:hidden">
              <AtheneumLogo size={32} />
              <div>
                <div className="font-bold text-lg text-foreground">Atheneum</div>
                <div className="text-[10px] text-muted-foreground">STUDY MANAGEMENT</div>
              </div>
            </div>

            {/* Mode Header */}
            <div className="mb-6">
              <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                {mode === "signin" && "Sign in to your account"}
                {mode === "register" && "Create your scholar account"}
                {mode === "forgot" && "Reset your password"}
              </h1>
              <p className="mt-1 text-xs text-muted-foreground">
                {mode === "signin" && "Access your subjects, lectures, and active study telemetry."}
                {mode === "register" && "Begin organizing your courses, notes, and playlists."}
                {mode === "forgot" &&
                  "Enter your email address to receive password reset instructions."}
              </p>
            </div>

            {/* Google OAuth / Quick Sign-In */}
            {mode !== "forgot" && (
              <div className="mb-6">
                <button
                  id="auth-google-btn"
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleSignIn}
                  className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-input bg-background py-2.5 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {googleLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
                  <span>Continue with Google</span>
                </button>

                <div className="relative my-5">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-border/60" />
                  </div>
                  <div className="relative flex justify-center">
                    <span className="bg-card px-2.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      Or continue with email
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Segmented Mode Selector */}
            {mode !== "forgot" && (
              <div
                id="auth-mode-tabs"
                className="mb-6 grid grid-cols-2 rounded-lg border border-border/60 bg-muted/60 p-1 text-xs font-semibold"
              >
                <button
                  id="tab-btn-signin"
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setErrorMessage(null);
                    setStatusMessage(null);
                  }}
                  className={`rounded-md py-2 transition-all ${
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
                  }}
                  className={`rounded-md py-2 transition-all ${
                    mode === "register"
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Register
                </button>
              </div>
            )}

            {/* Error Notification Banner */}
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

            {/* Status / Success Notification Banner */}
            {statusMessage && (
              <div
                id="auth-status-banner"
                role="status"
                className="mb-4 flex items-start gap-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-medium text-emerald-800 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="flex-1">{statusMessage}</div>
              </div>
            )}

            {/* Native Form */}
            <form id="atheneum-auth-form" onSubmit={handleSubmit} className="space-y-4">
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
                    autoCapitalize="words"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder="Ada Lovelace"
                    className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
                  />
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
                  required
                  disabled={busy}
                  autoComplete="username email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="scholar@atheneum.study"
                  aria-invalid={!!errorMessage}
                  className="w-full rounded-lg border border-input bg-background px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
                />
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
                        }}
                        className="text-[11px] font-medium text-primary hover:underline"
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
                      required
                      minLength={6}
                      disabled={busy}
                      autoComplete={mode === "signin" ? "current-password" : "new-password"}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      placeholder="••••••••"
                      aria-invalid={!!errorMessage}
                      className="w-full rounded-lg border border-input bg-background py-2.5 pl-3.5 pr-10 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <button
                      id="auth-toggle-pwd-visibility"
                      type="button"
                      disabled={busy}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>

                  {mode === "register" && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Must be at least 6 characters.
                    </p>
                  )}
                </div>
              )}

              {/* Submit Action Button */}
              <button
                id="auth-submit-btn"
                type="submit"
                disabled={busy}
                className="mt-2 flex w-full items-center justify-center rounded-lg bg-primary py-2.5 text-xs font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Processing request…</span>
                  </span>
                ) : (
                  <span>
                    {mode === "signin" && "Sign In to Vault"}
                    {mode === "register" && "Create Scholar Account"}
                    {mode === "forgot" && "Send Reset Link"}
                  </span>
                )}
              </button>

              {/* Guest / Offline Scholar Mode */}
              {mode !== "forgot" && (
                <div className="pt-2">
                  <button
                    id="auth-guest-btn"
                    type="button"
                    disabled={busy}
                    onClick={handleGuestContinue}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-border/80 bg-muted/40 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span>Continue as Guest Scholar (Offline Vault)</span>
                  </button>
                </div>
              )}

              {/* Back to sign in link when in forgot mode */}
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
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Remember your password? Sign in
                  </button>
                </div>
              )}
            </form>

            {/* Footer Terms & Privacy Policy Links */}
            <div className="mt-8 border-t border-border/60 pt-4 flex items-center justify-center gap-4 text-[11px] text-muted-foreground">
              <Link to="/privacy" className="hover:text-foreground transition-colors">
                Privacy Policy
              </Link>
              <span>•</span>
              <Link to="/terms" className="hover:text-foreground transition-colors">
                Terms of Service
              </Link>
              <span>•</span>
              <Link to="/contact" className="hover:text-foreground transition-colors">
                Support & Contact
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
