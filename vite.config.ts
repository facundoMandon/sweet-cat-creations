// Configuración de Vite sin dependencias de Lovable.
// TanStack Start (SSR) + React + Tailwind v4 + alias "@/..." + Nitro para el build.
// El destino del build se elige con NITRO_PRESET (p. ej. "vercel", "netlify",
// "cloudflare-pages" o "node-server"); Nitro detecta Vercel/Netlify solo.
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

export default defineConfig({
  server: { port: 8080 },
  plugins: [
    tsConfigPaths(),
    tanstackStart({
      // Entrada del servidor: src/server.ts (envoltorio de errores de SSR).
      server: { entry: "server" },
    }),
    nitro(),
    viteReact(),
    tailwindcss(),
  ],
});
