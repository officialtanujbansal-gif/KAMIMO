import { createFileRoute } from "@tanstack/react-router";
import { AtheneumAuth } from "@/components/auth/AtheneumAuth";

type AuthSearch = { redirect: string | undefined };

/**
 * Only ever redirect to a same-origin, relative path after auth — never
 * trust a raw URL search param as an open redirect target.
 */
function safeRedirectPath(raw: string | undefined): string {
  if (!raw) return "/dashboard";
  if (!raw.startsWith("/") || raw.startsWith("//")) return "/dashboard";
  return raw;
}

export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): AuthSearch => ({
    redirect: typeof search["redirect"] === "string" ? search["redirect"] : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Sign in — Atheneum" },
      {
        name: "description",
        content: "Sign in to Atheneum to access your subjects, lectures, and study materials.",
      },
    ],
  }),
  component: AuthRoute,
});

function AuthRoute() {
  const { redirect } = Route.useSearch();
  return <AtheneumAuth redirectPath={safeRedirectPath(redirect)} />;
}
