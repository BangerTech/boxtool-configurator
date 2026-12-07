/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  if (mode === "embed") {
    // Single self-contained script for Shopify themes: no code splitting, CSS inlined into the Shadow DOM.
    // Runs after the app build and only replaces dist/embed.
    return {
      plugins: [react(), tailwindcss()],
      define: { "process.env.NODE_ENV": JSON.stringify("production") },
      publicDir: false,
      build: {
        outDir: "dist/embed",
        emptyOutDir: true,
        lib: {
          entry: "src/embed.tsx",
          formats: ["iife"],
          name: "BoxxtoolConfigurator",
          fileName: () => "boxxtool-configurator.js",
        },
        rollupOptions: { output: { inlineDynamicImports: true } },
      },
    };
  }
  return {
    plugins: [react(), tailwindcss()],
    test: { environment: "node" },
  };
});
