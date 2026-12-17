import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/my-data")({
  beforeLoad: () => {
    throw redirect({
      to: "/settings",
      search: { tab: "data" },
    });
  },
});
