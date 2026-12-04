import type { Pedido, PedidoEstado, ProdEstado, Producto } from './types'

/**
 * Los estados vienen de la base (Activo / Sin Stock / Inactivo y
 * Pendiente / Entregado / Cancelado). Se resuelven por nombre y no por ID,
 * porque los IDs dependen del orden en que se crearon las filas.
 */
const norm = (s: string | undefined | null) =>
  (s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()

export type EstadoProducto = 'activo' | 'sinStock' | 'inactivo' | 'otro'

export function estadoProducto(
  p: Pick<Producto, 'ProdEstadoID' | 'estado'>,
  estados?: ProdEstado[],
): EstadoProducto {
  const nombre =
    p.estado?.ProdEstadoDescripcion ??
    estados?.find((e) => e.ProdEstadoID === p.ProdEstadoID)?.ProdEstadoDescripcion
  const n = norm(nombre)
  if (n === 'activo' || n === 'disponible') return 'activo'
  if (n === 'sin stock' || n === 'agotado') return 'sinStock'
  if (n === 'inactivo') return 'inactivo'
  return 'otro'
}

export const ESTADO_PRODUCTO_UI: Record<
  EstadoProducto,
  { label: string; variant: 'success' | 'muted' | 'danger' | 'info' }
> = {
  activo: { label: 'Disponible', variant: 'success' },
  sinStock: { label: 'Sin stock', variant: 'muted' },
  inactivo: { label: 'Oculto', variant: 'danger' },
  otro: { label: 'Sin estado', variant: 'info' },
}

export type TonoEstadoPedido = 'warning' | 'success' | 'muted' | 'info'

/** Color de cada estado de pedido; uno nuevo cae en azul hasta que se le asigne. */
export function tonoEstadoPedido(nombre: string | undefined | null): TonoEstadoPedido {
  const n = norm(nombre)
  if (n === 'pendiente') return 'warning'
  if (n === 'entregado') return 'success'
  if (n === 'cancelado') return 'muted'
  return 'info'
}

export function nombreEstadoPedido(
  p: Pick<Pedido, 'PedidoEstadoID' | 'estado'>,
  estados?: PedidoEstado[],
): string {
  return (
    p.estado?.PedidoEstadoDescripcion ??
    estados?.find((e) => e.PedidoEstadoID === p.PedidoEstadoID)?.PedidoEstadoDescripcion ??
    'Sin estado'
  )
}

/** Clases para el punto de color que acompaña al badge. */
export const PUNTO_TONO: Record<TonoEstadoPedido, string> = {
  warning: 'bg-warning',
  success: 'bg-success',
  muted: 'bg-muted-foreground',
  info: 'bg-info',
}

/** Fondo y texto del selector de estado, en el mismo tono que el badge. */
export const SELECT_TONO: Record<TonoEstadoPedido, string> = {
  warning: 'bg-warning/15 text-warning-foreground',
  success: 'bg-success/15 text-success-foreground',
  muted: 'bg-muted text-muted-foreground',
  info: 'bg-info/12 text-info-foreground',
}

export function esPendiente(p: Pick<Pedido, 'PedidoEstadoID' | 'estado'>, estados?: PedidoEstado[]) {
  return tonoEstadoPedido(nombreEstadoPedido(p, estados)) === 'warning'
}
