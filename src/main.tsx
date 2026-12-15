import { createRoot } from "hono/jsx/dom/client";
import { registerSW } from "virtual:pwa-register";
import { App } from "./app/App";
import { Guard } from "./app/components/Guard";
import "./app/styles.css";

registerSW({ immediate: true });

// Ask the browser not to evict our IndexedDB data under storage pressure.
void navigator.storage?.persist?.();

createRoot(document.getElementById("root")!).render(
  <Guard>
    <App />
  </Guard>,
);
