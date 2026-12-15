import { defineConfig, minimal2023Preset } from "@vite-pwa/assets-generator/config";

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: "#1b1b1b" } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: "#1b1b1b" } },
  },
  images: ["public/favicon.svg"],
});
