// Demo build for GitHub Pages: `npm run build:demo` writes a static site to dist-demo/.
// The real app's server calls run in the browser against sample data (src/demo). The Lovable
// build (vite.config.ts) never uses this file or anything in src/demo.
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const src = (p: string) => fileURLToPath(new URL(`./src/${p}`, import.meta.url));

export default defineConfig({
  root: src("demo"),
  base: "./",
  publicDir: fileURLToPath(new URL("./public", import.meta.url)),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      { find: /^@\/integrations\/supabase\/client\.server$/, replacement: src("demo/shims/supabase-admin.ts") },
      { find: /^@\/integrations\/supabase\/client$/, replacement: src("demo/shims/supabase-client.ts") },
      { find: /^@\/integrations\/supabase\/auth-middleware$/, replacement: src("demo/shims/auth-middleware.ts") },
      { find: /^@tanstack\/react-start$/, replacement: src("demo/shims/react-start.ts") },
      { find: /^@lovable\.dev\/ai-gateway$/, replacement: src("demo/shims/ai-gateway.ts") },
      { find: /^@\/lib\/gemini\.server$/, replacement: src("demo/shims/gemini.ts") },
      { find: /^@\/lib\/vault-pin$/, replacement: src("demo/shims/vault-pin.ts") },
      { find: /^@\//, replacement: `${src("")}` },
    ],
    dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-query"],
  },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  build: {
    outDir: fileURLToPath(new URL("./dist-demo", import.meta.url)),
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
  },
});
