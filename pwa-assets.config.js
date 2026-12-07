import { defineConfig, minimal2023Preset } from "@vite-pwa/assets-generator/config";

// Icônes PWA générées depuis le logo : `npm run generate-pwa-assets`
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: {
      ...minimal2023Preset.maskable,
      resizeOptions: { background: "#f5f0ff" },
    },
    apple: {
      ...minimal2023Preset.apple,
      resizeOptions: { background: "#f5f0ff" },
    },
  },
  images: ["public/favicon.svg"],
});
