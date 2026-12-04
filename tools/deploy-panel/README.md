# Panel de deploys (local)

Panel local para ver y relanzar los deploys de **Render** (backend), **Netlify** (front) y **Neon** (base de datos), con pipeline por etapas y barra de progreso estilo Jenkins.

Corre solo en tu máquina (`127.0.0.1`), sin dependencias: necesita Node 18 o superior.

## Arranque

```bash
cp tools/deploy-panel/.env.example tools/deploy-panel/.env   # completar tokens
npm run panel
```

Abrí http://localhost:4545

## De dónde sacar cada dato

| Variable | Dónde |
|---|---|
| `RENDER_API_KEY` | dashboard.render.com > Account Settings > API Keys > Create API Key |
| `RENDER_SERVICE_IDS` | Opcional. En la URL del servicio: `dashboard.render.com/web/srv-xxxx` |
| `NETLIFY_TOKEN` | app.netlify.com > User settings > Applications > Personal access tokens > New access token |
| `NETLIFY_SITE_ID` | Site configuration > General > Site ID (ya viene cargado) |
| `NEON_API_KEY` | console.neon.tech > Account settings > API keys |
| `NEON_PROJECT_ID` | Proyecto en Neon > Settings > General > Project ID |

Si falta el token de un servicio, esa tarjeta muestra el aviso y el resto sigue andando.

## Qué hace

- **Render y Netlify**: etapas En cola → Build → Deploy → Publicado, barra de progreso (tiempo transcurrido contra la mediana de los últimos deploys exitosos), último commit, historial de los últimos 8 deploys, botones Re-deploy, Limpiar caché y deploy, y Cancelar.
- **Neon**: estado del compute, branches, operaciones recientes, botón **Crear backup ahora** (crea un branch `backup-AAAAMMDD-HHMM`) y **Despertar**.
- **Salud**: ping a la API y al front cada 60 s.
- Refresca cada 4 s mientras hay algo corriendo y cada 20 s si no.

## Seguridad

- El `.env` está en `.gitignore`. Los tokens nunca llegan al navegador: el server local hace las llamadas.
- Escucha solo en `127.0.0.1` y las acciones exigen un header propio, así otra página web no puede dispararlas.
- Los tokens de Render y Netlify dan acceso a toda la cuenta: si se filtran, revocalos desde el mismo lugar donde los creaste.
