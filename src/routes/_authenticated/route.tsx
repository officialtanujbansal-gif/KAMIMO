import { useEffect, useRef } from "react";
import { createFileRoute, Outlet, useNavigate, useLocation } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";
import { SubjectPlaylistPreloader } from "@/components/SubjectPlaylistPreloader";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LoadingScreen } from "@/components/LoadingScreen";
import { ErrorComponent } from "../__root";

function AuthenticatedLayout() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const hasRedirectedRef = useRef(false);

  useEffect(() => {
    if (user) {
      hasRedirectedRef.current = false;
      return;
    }
    if (!loading && !user && !hasRedirectedRef.current) {
      hasRedirectedRef.current = true;
      const cleanRedirectPath =
        location.pathname &&
        location.pathname !== "/auth" &&
        !location.pathname.startsWith("/auth/")
          ? location.pathname
          : "/home";

      navigate({
        to: "/auth",
        search: {
          redirect: cleanRedirectPath,
        },
        replace: true,
      });
    }
  }, [user, loading, navigate, location.pathname]);

  if (loading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-background px-6 py-10">
        <LoadingScreen
          fullscreen={false}
          message="Loading Scholar Workspace…"
          subtext="Authenticating vault session and course materials"
        />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-background px-6 py-10">
        <LoadingScreen
          fullscreen={false}
          message="Redirecting to Sign In…"
          subtext="Please sign in to access your personal study vault"
        />
      </div>
    );
  }

  return (
    <TooltipProvider delayDuration={150}>
      <SubjectPlaylistPreloader />
      <Outlet />
    </TooltipProvider>
  );
}

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  component: AuthenticatedLayout,
  errorComponent: ErrorComponent,
});
