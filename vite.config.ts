import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => ({
  // Local `vite` dev only. Production and test builds inject an empty string so a key is never shipped.
  define: {
    __RELINK_DEV_GEMINI_KEY__: JSON.stringify(mode === "development" ? (process.env.VITE_GEMINI_API_KEY ?? "") : ""),
  },
  base: "./",
  plugins: [react()],
  server: {
    port: 43124,
    strictPort: true,
    proxy: {
      "/api": "http://127.0.0.1:43123",
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
}));
