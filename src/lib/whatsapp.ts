import { formatCurrency, formatDate } from './format'
import type { CartItem } from './types'
import { brand, content } from '@/config'
import { mapsPlaceUrl } from './maps'

// Número del vendedor en formato internacional, solo dígitos (país + área + número)
export const VENDEDOR_WHATSAPP = brand.contact.whatsapp

export interface OrderMessageInput {
  pedidoId: number
  cliente: string
  direccion: string
  fechaEntrega: string | null
  items: CartItem[]
  total: number
  lat?: number | null
  lng?: number | null
  referencias?: string | null
  /** "retiro": lo busca en el local y el mensaje no lleva dirección. */
  modalidad?: 'envio' | 'retiro'
}

export function buildOrderMessage(input: OrderMessageInput): string {
  const lineas = input.items.map((it) => {
    const subtotal = it.producto.ProdPrecio * it.cantidad
    const texto = it.textoPersonalizado
      ? `\n   (Texto personalizado): "${it.textoPersonalizado}"`
      : ''
    return `• ${it.producto.ProdNombre} - x${it.cantidad} - ${formatCurrency(subtotal)}${texto}`
  })

  return [
    `*PEDIDO N° ${input.pedidoId}*`,
    '',
    `*Cliente:* ${input.cliente}`,
    '',
    '*Productos:*',
    ...lineas,
    '',
    ...(input.modalidad === 'retiro'
      ? ['*Entrega:* Retiro en el local']
      : [
          `*Dirección de envío:* ${input.direccion}`,
          ...(input.referencias ? [`*Referencias:* ${input.referencias}`] : []),
          `*Ubicación en el mapa:* ${mapsPlaceUrl({
            lat: input.lat ?? null,
            lng: input.lng ?? null,
            direccion: input.direccion,
          })}`,
        ]),
    `*${input.modalidad === 'retiro' ? 'Fecha de retiro' : 'Fecha de entrega'}:* ${formatDate(input.fechaEntrega)}`,
    '',
    `*TOTAL: ${formatCurrency(input.total)}*`,
    '',
    content.whatsapp.closing,
    `${content.whatsapp.signature} - ${brand.name}`,
  ].join('\n')
}

export function whatsappUrl(message: string, phone = VENDEDOR_WHATSAPP): string {
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
}

/**
 * Link de WhatsApp para escribirle al cliente. Acepta el teléfono como lo
 * cargó ("341 555-0110", "+54 9 341…"): si no trae código de país, asume
 * Argentina (54 9 + característica sin el 0).
 */
export function whatsappCliente(telefono: string | null | undefined, texto?: string): string | null {
  let digitos = (telefono ?? '').replace(/\D/g, '')
  if (digitos.length < 6) return null
  if (!digitos.startsWith('54')) digitos = `549${digitos.replace(/^0/, '')}`
  const q = texto ? `?text=${encodeURIComponent(texto)}` : ''
  return `https://wa.me/${digitos}${q}`
}
