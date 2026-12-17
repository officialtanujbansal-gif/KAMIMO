import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { exchangeSpotifyCode } from "@/lib/focusMusic.functions";
import { CheckCircle2, RefreshCw, XCircle } from "lucide-react";

export const Route = createFileRoute("/auth/callback/spotify")({
  component: SpotifyOAuthCallbackPage,
});

function SpotifyOAuthCallbackPage() {
  const [status, setStatus] = useState<"processing" | "success" | "error">("processing");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const handleExchange = async () => {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get("code");
        const error = urlParams.get("error");

        if (error) {
          throw new Error(`Spotify authorization denied: ${error}`);
        }

        if (!code) {
          throw new Error("Missing authorization code from Spotify.");
        }

        const redirectUri = `${window.location.origin}/auth/callback/spotify`;
        await exchangeSpotifyCode({ data: { code, redirectUri } });

        setStatus("success");

        // Send postMessage to opener window (as required by oauth-integration skill)
        if (window.opener) {
          window.opener.postMessage({ type: "OAUTH_AUTH_SUCCESS", provider: "spotify" }, "*");
          setTimeout(() => {
            window.close();
          }, 800);
        } else {
          setTimeout(() => {
            window.location.href = "/settings?tab=music";
          }, 1200);
        }
      } catch (err) {
        console.error("[Spotify Callback Error]", err);
        setStatus("error");
        setErrorMsg(err instanceof Error ? err.message : "Authentication failed");
      }
    };

    void handleExchange();
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6 font-sans text-center">
      <div className="max-w-sm w-full p-6 rounded-2xl border border-border/80 bg-card shadow-lg space-y-4">
        {status === "processing" && (
          <>
            <RefreshCw className="h-8 w-8 animate-spin mx-auto text-primary" />
            <h2 className="font-serif text-base font-bold text-foreground">
              Connecting Your Spotify Account...
            </h2>
            <p className="text-xs text-muted-foreground">
              Securing authentication tokens on the Atheneum vault server.
            </p>
          </>
        )}

        {status === "success" && (
          <>
            <CheckCircle2 className="h-8 w-8 mx-auto text-emerald-500" />
            <h2 className="font-serif text-base font-bold text-foreground">
              Spotify Account Connected!
            </h2>
            <p className="text-xs text-muted-foreground">
              Closing authorization window and returning to your study session...
            </p>
          </>
        )}

        {status === "error" && (
          <>
            <XCircle className="h-8 w-8 mx-auto text-destructive" />
            <h2 className="font-serif text-base font-bold text-destructive">Connection Failed</h2>
            <p className="text-xs text-muted-foreground">{errorMsg}</p>
            <button
              type="button"
              onClick={() => window.close()}
              className="mt-2 px-3 py-1.5 rounded-lg border border-border text-xs text-foreground hover:bg-muted"
            >
              Close Window
            </button>
          </>
        )}
      </div>
    </div>
  );
}
