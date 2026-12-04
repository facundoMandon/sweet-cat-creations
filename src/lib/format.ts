const LOCALE = 'es-AR'

const moneda = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
})

/** $ 15.900 → se compacta a $15.900 (sin espacio, como se escribe acá). */
export function formatCurrency(value: number): string {
  return moneda.format(Math.round(Number(value) || 0)).replace(/\s/g, '')
}

/**
 * Convierte el valor a Date sin correrse de día: una fecha sola
 * (`2026-12-05` o `2026-12-05T00:00:00.000Z`, como guarda el back las
 * entregas) se toma como día calendario local y no como medianoche UTC,
 * que en Argentina mostraría el día anterior.
 */
export function parseFecha(value: string | Date): Date {
  if (value instanceof Date) return value
  const soloFecha = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.000)?Z)?$/.exec(value)
  if (soloFecha) {
    return new Date(Number(soloFecha[1]), Number(soloFecha[2]) - 1, Number(soloFecha[3]), 12)
  }
  return new Date(value)
}

/** YYYY-MM-DD de una fecha local. */
export function toYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat(LOCALE, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parseFecha(value))
}

/** "sáb 5 dic" — para fechas de entrega cercanas. */
export function formatDiaCorto(value: string | Date): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(parseFecha(value))
    .replace(/,/g, '')
    .replace(/\./g, '')
}

/** "sábado 5 de diciembre". */
export function formatDiaLargo(value: string | Date): string {
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
    .format(parseFecha(value))
    .replace(',', '')
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat(LOCALE, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

/** "1 ítem" / "3 ítems". */
export function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`
}
