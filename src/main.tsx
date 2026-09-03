import "./lib/async-local-storage-polyfill";
import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { getRouter } from "./router";
import "./styles.css";

// Auto-recover from dynamic module import / chunk load failures in Vite SPAs
if (typeof window !== "undefined") {
  const triggerReload = () => {
    const key = "tsr_dynamic_import_recovery";
    const last = Number(sessionStorage.getItem(key) || 0);
    if (Date.now() - last > 4000) {
      sessionStorage.setItem(key, String(Date.now()));
      window.location.reload();
    }
  };

  window.addEventListener("vite:preloadError", () => {
    triggerReload();
  });

  window.addEventListener("error", (event) => {
    const msg = event?.message || "";
    if (
      msg.includes("Failed to fetch dynamically imported module") ||
      msg.includes("error loading dynamically imported module") ||
      msg.includes("Importing a module script failed")
    ) {
      triggerReload();
    }
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reasonMsg = String(event?.reason?.message || event?.reason || "");
    if (
      reasonMsg.includes("Failed to fetch dynamically imported module") ||
      reasonMsg.includes("error loading dynamically imported module") ||
      reasonMsg.includes("Importing a module script failed")
    ) {
      triggerReload();
    }
  });
}

const router = getRouter();

const rootElement = document.getElementById("root");
if (rootElement) {
  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <React.StrictMode>
      <RouterProvider router={router} />
    </React.StrictMode>,
  );
}
