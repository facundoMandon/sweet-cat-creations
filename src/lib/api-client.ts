import axios from "axios";
import { storageKey } from "@/config";

/**
 * Cliente HTTP centralizado.
 * VITE_API_URL debe estar definida (backend real). Ejemplo:
 *   VITE_API_URL=https://api-blackcats.onrender.com
 */
export const API_URL = import.meta.env["VITE_API_URL"] as string | undefined;

if (!API_URL) {
  console.error(
    "VITE_API_URL no está definida. La app requiere el backend real para funcionar."
  );
}

const TOKEN_KEY = storageKey("token");

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

export const api = axios.create({
  baseURL: API_URL ? `${API_URL}/api` : "/api",
  headers: { "Content-Type": "application/json" },
  // Render (plan free) puede tardar ~50s en despertar tras inactividad.
  timeout: 60000,
  withCredentials: true,
});

// Agrega automáticamente el JWT a las peticiones
api.interceptors.request.use(
  (config) => {
    const token = getToken();

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

/** La API responde `{ success, data, meta }`; esto devuelve sólo `data`. */
export function unwrap<T>(payload: unknown): T {
  if (payload && typeof payload === "object" && "data" in payload) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

export function unwrapList<T>(payload: unknown): T[] {
  const data = unwrap<T[]>(payload);
  return Array.isArray(data) ? data : [];
}

/** Una página de un listado: `{ data, meta }` del servidor. */
export interface Pagina<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface PaginaParams {
  page?: number | undefined
  pageSize?: number | undefined
  q?: string | undefined
  sort?: string | undefined
  order?: 'asc' | 'desc' | undefined
  [extra: string]: string | number | boolean | undefined
}

export function unwrapPage<T>(payload: unknown, pedido: PaginaParams = {}): Pagina<T> {
  const items = unwrapList<T>(payload)
  const meta = (payload as { meta?: Partial<Omit<Pagina<T>, 'items'>> } | null)?.meta ?? {}
  const pageSize = meta.pageSize ?? pedido.pageSize ?? (items.length || 1)
  const total = meta.total ?? items.length
  return {
    items,
    page: meta.page ?? pedido.page ?? 1,
    pageSize,
    total,
    totalPages: meta.totalPages ?? Math.max(1, Math.ceil(total / pageSize)),
  }
}

/** Quita los filtros vacíos para no mandar `q=` o `estadoId=undefined`. */
export function limpiarParams(params: PaginaParams): PaginaParams {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  ) as PaginaParams
}

/** Trae todas las páginas de un listado (para selectores, no para grillas). */
export async function traerTodo<T>(url: string, params: PaginaParams = {}): Promise<T[]> {
  const out: T[] = []
  for (let page = 1; page <= 50; page++) {
    const { data } = await api.get(url, { params: limpiarParams({ ...params, page, pageSize: 100 }) })
    const p = unwrapPage<T>(data)
    out.push(...p.items)
    if (page >= p.totalPages) break
  }
  return out
}
