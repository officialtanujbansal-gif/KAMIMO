import { useEffect } from "react";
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

  useEffect(() => {
    if (!loading && !user) {
      const cleanRedirectPath =
        location.pathname &&
        location.pathname !== "/auth" &&
        !location.pathname.startsWith("/auth/")
          ? location.pathname
          : "/dashboard";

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
      <LoadingScreen
        message="Loading Scholar Workspace…"
        subtext="Authenticating vault session and course materials"
      />
    );
  }

  if (!user) {
    return (
      <LoadingScreen
        message="Redirecting to Sign In…"
        subtext="Please sign in to access your personal study vault"
      />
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
