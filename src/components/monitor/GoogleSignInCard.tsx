import { Loader2, ShieldCheck } from "lucide-react";

export function GoogleSignInButton({
  onClick,
  loading = false,
  label = "Sign in with Google",
  compact = false,
}: {
  onClick: () => void;
  loading?: boolean;
  label?: string;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className={
        compact
          ? "inline-flex h-8 items-center gap-2 rounded-full border border-[#747775]/50 bg-white px-3 text-[11px] font-semibold text-[#1f1f1f] shadow-xs hover:bg-[#f2f2f2] disabled:opacity-60 transition-colors cursor-pointer shrink-0"
          : "inline-flex h-10 items-center justify-center gap-3 rounded-full border border-[#747775]/45 bg-white px-5 text-sm font-medium text-[#1f1f1f] shadow-md hover:bg-[#f7f8f9] disabled:opacity-60 transition-all cursor-pointer"
      }
    >
      {loading ? (
        <Loader2 className={compact ? "h-3.5 w-3.5 animate-spin" : "h-4 w-4 animate-spin"} />
      ) : (
        <svg
          version="1.1"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 48 48"
          className={compact ? "h-3.5 w-3.5 shrink-0" : "h-4 w-4 shrink-0"}
          aria-hidden="true"
        >
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          />
        </svg>
      )}
      <span>{label}</span>
    </button>
  );
}

export function GoogleConnectCard({
  serviceName,
  description,
  onConnect,
  isConnecting,
  error,
}: {
  serviceName: string;
  description: string;
  onConnect: () => void;
  isConnecting: boolean;
  error?: string | null;
}) {
  return (
    <div className="flex h-full min-h-[280px] flex-col items-center justify-center p-6 text-center space-y-4">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/35 bg-cyan-400/10 text-cyan-200">
        <ShieldCheck className="h-6 w-6" />
      </div>
      <div className="max-w-md space-y-1.5">
        <h3 className="text-base font-bold text-white">Connect {serviceName}</h3>
        <p className="text-xs leading-relaxed text-slate-300">{description}</p>
      </div>
      {error && (
        <p className="max-w-md rounded-lg border border-rose-400/35 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-200">
          {error}
        </p>
      )}
      <GoogleSignInButton onClick={onConnect} loading={isConnecting} />
      <p className="text-[10.5px] text-slate-400">Read-only access · Token stays in memory only</p>
    </div>
  );
}
