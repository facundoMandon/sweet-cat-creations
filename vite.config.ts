// Configuración de Vite sin dependencias de Lovable.
// TanStack Start (SSR) + React + Tailwind v4 + alias "@/..." + Nitro para el build.
// Producción: Netlify (ver netlify.toml). Fuera de Netlify, Nitro elige el
// destino con NITRO_PRESET (p. ej. "cloudflare_module" o "node_server").
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";
import netlify from "@netlify/vite-plugin-tanstack-start";

// En Netlify (variable NETLIFY=true durante el build) se usa su plugin oficial;
// en cualquier otro lado, Nitro.
const enNetlify = process.env["NETLIFY"] === "true";

export default defineConfig({
  server: { port: 8080 },
  plugins: [
    tsConfigPaths(),
    tanstackStart({
      // Entrada del servidor: src/server.ts (envoltorio de errores de SSR).
      server: { entry: "server" },
    }),
    enNetlify ? netlify() : nitro(),
    viteReact(),
    tailwindcss(),
  ],
});
