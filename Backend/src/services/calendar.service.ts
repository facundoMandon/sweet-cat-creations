import crypto from "node:crypto";
import { Cliente, Usuario, type Pedido } from "../models/index.js";
import { nombreCliente } from "./cliente.service.js";

/**
 * Recordatorios de entrega en el Google Calendar del emprendimiento.
 *
 * Se crean dos eventos de día completo por pedido: 7 y 1 día antes de la
 * fecha de entrega. Todo corre en el backend con una cuenta de servicio de
 * Google; el navegador nunca habla con Calendar.
 *
 * Variables de entorno:
 *  - GOOGLE_CALENDAR_ID: calendario donde se crean los eventos (p. ej. el
 *    mail del emprendimiento). Ese calendario tiene que estar compartido con
 *    la cuenta de servicio con permiso "Hacer cambios en los eventos".
 *  - GOOGLE_SERVICE_ACCOUNT_EMAIL
 *  - GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY (con los \n escapados, tal cual sale
 *    del JSON de la cuenta de servicio).
 *  - APP_BASE_URL: URL pública del sitio, para el link al pedido.
 *
 * Si falta alguna variable, los recordatorios se omiten (con un aviso en el
 * log) y el pedido se guarda igual. Las llamadas ocurren siempre después del
 * COMMIT, por lo que un fallo acá nunca deja el pedido inconsistente.
 */

const API = "https://www.googleapis.com/calendar/v3";
const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const APP_TAG = process.env["CALENDAR_APP_TAG"] ?? "blackcats";

export const RECORDATORIO_DIAS = [7, 1] as const;

export function calendarId(): string | null {
  return process.env["GOOGLE_CALENDAR_ID"]?.trim() || null;
}

/** URL pública del sitio (sin barra final). Se define con APP_BASE_URL. */
export function appBaseUrl(): string {
  return (process.env["APP_BASE_URL"] ?? "https://blackcats.lovable.app").replace(/\/+$/, "");
}

function credenciales(): { email: string; key: string } | null {
  const email = process.env["GOOGLE_SERVICE_ACCOUNT_EMAIL"]?.trim();
  const key = process.env["GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY"]?.replace(/\\n/g, "\n");
  if (!email || !key) return null;
  return { email, key };
}

export function calendarConfigurado(): boolean {
  return !!calendarId() && !!credenciales();
}

// ---------------------------------------------------------------------------
// Token OAuth de la cuenta de servicio (JWT RS256, sin dependencias)
// ---------------------------------------------------------------------------

let tokenCache: { token: string; expiresAt: number } | null = null;

const b64url = (input: Buffer | string) =>
  Buffer.from(input).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function accessToken(): Promise<string> {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.token;
  const cred = credenciales();
  if (!cred) throw new Error("Google Calendar no está configurado");

  const iat = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: cred.email,
      scope: SCOPE,
      aud: "https://oauth2.googleapis.com/token",
      iat,
      exp: iat + 3600,
    })
  );
  const firma = crypto.createSign("RSA-SHA256").update(`${header}.${claims}`).sign(cred.key);
  const assertion = `${header}.${claims}.${b64url(firma)}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!res.ok) throw new Error(`Google OAuth [${res.status}]: ${await res.text()}`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  tokenCache = { token: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
  return body.access_token;
}

async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      "Content-Type": "application/json",
    },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
  if (!res.ok && res.status !== 404 && res.status !== 410) {
    throw new Error(`Google Calendar [${res.status}]: ${await res.text()}`);
  }
  if (res.status === 204 || res.status === 404 || res.status === 410) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

const eventsPath = () => `/calendars/${encodeURIComponent(calendarId() ?? "")}/events`;

// ---------------------------------------------------------------------------
// Recordatorios
// ---------------------------------------------------------------------------

export interface CalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: { date?: string; dateTime?: string };
  extendedProperties?: { private?: Record<string, string> };
}

function ymd(fecha: Date | string): string {
  return new Date(fecha).toISOString().slice(0, 10);
}

function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Eventos de recordatorio de un pedido, o de todos si no se indica. */
export async function listarRecordatorios(pedidoId?: number): Promise<CalendarEvent[]> {
  if (!calendarConfigurado()) return [];
  const params = new URLSearchParams({
    maxResults: "500",
    singleEvents: "true",
    orderBy: "startTime",
  });
  params.append("privateExtendedProperty", `app=${APP_TAG}`);
  if (pedidoId !== undefined) params.append("privateExtendedProperty", `pedidoId=${pedidoId}`);
  const data = await api<{ items?: CalendarEvent[] }>(`${eventsPath()}?${params.toString()}`);
  return data?.items ?? [];
}

async function borrarEventos(pedidoId: number): Promise<number> {
  const eventos = await listarRecordatorios(pedidoId);
  for (const ev of eventos) {
    await api<void>(`${eventsPath()}/${encodeURIComponent(ev.id)}`, { method: "DELETE" });
  }
  return eventos.length;
}

async function nombreDelCliente(pedido: Pedido, cliente: Cliente | null): Promise<string> {
  let c = cliente;
  if (!c || !(c as unknown as { usuario?: Usuario }).usuario) {
    c = await Cliente.findByPk(pedido.ClienteID, {
      include: [{ model: Usuario, as: "usuario" }],
    });
  }
  return nombreCliente(c) || `Cliente ${pedido.ClienteID}`;
}

/**
 * Crea o recrea los recordatorios del pedido (idempotente: borra los previos
 * y vuelve a crearlos con la fecha actual).
 */
export async function syncRecordatorios(pedido: Pedido, cliente: Cliente | null): Promise<void> {
  if (!calendarConfigurado()) {
    console.warn("[calendar] sin configurar: se omiten los recordatorios del pedido", pedido.PedidoID);
    return;
  }
  try {
    await borrarEventos(pedido.PedidoID);

    const nombre = await nombreDelCliente(pedido, cliente);
    const entrega = ymd(pedido.PedidoFechaEntrega);
    const url = `${appBaseUrl()}/admin/pedidos?pedido=${pedido.PedidoID}`;
    const tienePunto = pedido.PedidoLat != null && pedido.PedidoLng != null;
    const mapsUrl = tienePunto
      ? `https://www.google.com/maps/search/?api=1&query=${pedido.PedidoLat},${pedido.PedidoLng}`
      : pedido.PedidoDireccion
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(pedido.PedidoDireccion)}`
        : null;
    const hoy = ymd(new Date());
    const esRetiro = pedido.PedidoModalidad === "retiro";

    for (const dias of RECORDATORIO_DIAS) {
      const fecha = sumarDias(entrega, -dias);
      if (fecha < hoy) continue; // no crear recordatorios en el pasado
      await api(eventsPath(), {
        method: "POST",
        body: {
          summary: `${esRetiro ? "Recordatorio de Retiro" : "Recordatorio de Envío"}: Pedido N° ${pedido.PedidoID} - ${nombre}`,
          description:
            (esRetiro
              ? `${nombre} retira el pedido N° ${pedido.PedidoID} en el local en ${dias} ${dias === 1 ? "día" : "días"} (${entrega}).`
              : `El pedido N° ${pedido.PedidoID} de ${nombre} se entrega en ${dias} ${dias === 1 ? "día" : "días"} (${entrega}).`) +
            (pedido.PedidoDireccion ? `\n\nDirección: ${pedido.PedidoDireccion}` : "") +
            (pedido.PedidoReferencias ? `\nReferencias: ${pedido.PedidoReferencias}` : "") +
            (mapsUrl ? `\nCómo llegar: ${mapsUrl}` : "") +
            `\n\nVer pedido: ${url}`,
          location: pedido.PedidoDireccion ?? undefined,
          source: { title: `Pedido N° ${pedido.PedidoID}`, url },
          start: { date: fecha },
          end: { date: sumarDias(fecha, 1) },
          reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 9 * 60 }] },
          extendedProperties: {
            private: {
              app: APP_TAG,
              pedidoId: String(pedido.PedidoID),
              diasAntes: String(dias),
              fechaEntrega: entrega,
            },
          },
        },
      });
    }
  } catch (err) {
    console.error("[calendar] syncRecordatorios falló", err);
  }
}

/** Elimina los recordatorios del pedido (cancelación, entrega o baja). */
export async function deleteRecordatorios(pedidoId: number): Promise<void> {
  if (!calendarConfigurado()) return;
  try {
    await borrarEventos(pedidoId);
  } catch (err) {
    console.error("[calendar] deleteRecordatorios falló", err);
  }
}
