# Black Cats – tienda de pedidos

Catálogo online de repostería que funciona como **organizador de pedidos**: el
cliente arma su pedido, carga dirección (Google Maps) y fecha de entrega; el
pedido queda guardado, se abre WhatsApp con el detalle para el vendedor y se
crean recordatorios en Google Calendar 7 y 1 día antes de la entrega. No cobra
online.

## Estructura

| Carpeta    | Qué es                                                                 |
| ---------- | ---------------------------------------------------------------------- |
| `/`        | Frontend: TanStack Start (React 19, SSR) + Tailwind v4 + Vite.          |
| `/Backend` | API REST: Express 5 + Sequelize + PostgreSQL (Neon).                    |
| `/Backend/sql` | Migraciones SQL a correr a mano en la base (idempotentes).          |
| `src/config`   | Marca, textos y tema (white-label). Ver `BRANDING.md`.              |

## Correr en local

```bash
# API
cd Backend
cp .env.example .env   # completar DATABASE_URL, JWT_*, etc.
npm install
npm run dev            # http://localhost:3001/api/health

# Frontend (otra terminal, en la raíz)
cp .env.example .env   # VITE_API_URL=http://localhost:3001
npm install
npm run dev            # http://localhost:8080
```

## Ambientes

| Ambiente   | Rama      | Frontend           | API (Render)        | Base (Neon)           |
| ---------- | --------- | ------------------ | ------------------- | --------------------- |
| Local      | cualquier | `localhost:8080`   | `localhost:3001`    | branch `dev`          |
| Staging    | `develop` | preview del hosting | servicio `-staging` | branch `staging`      |
| Producción | `main`    | dominio propio     | servicio de prod    | branch `main`         |

Cada ambiente tiene sus propias variables (ver los `.env.example`). Nunca se
suben archivos `.env` al repo.

## Base de datos

- Al arrancar, el backend sólo **crea tablas que no existen** (`sync` sin
  `alter`). Los cambios de columnas se hacen con los scripts de `Backend/sql`,
  con backup previo.
- **Backup de productos:** en *Admin → Productos* están los botones *Exportar
  backup* (descarga un JSON) e *Importar backup* (actualiza por ID y crea los
  que falten; no borra nada).

## Deploy del frontend

Producción en **Netlify** (ver `netlify.toml`): cada push a `main` despliega y
cada rama/PR genera una URL de preview. En Netlify el build usa
`@netlify/vite-plugin-tanstack-start`; fuera de Netlify usa Nitro y el destino
se elige con `NITRO_PRESET`.
