/**
 * Reglas de fecha de entrega.
 *
 * Los pedidos de clientes necesitan anticipación: por defecto no se aceptan
 * entregas para hoy ni para mañana (PEDIDO_DIAS_ANTICIPACION=2). Los días se
 * cuentan en la zona horaria del negocio, no en UTC, para que un pedido hecho
 * a las 23:50 no cuente como "del día siguiente".
 */
export const ZONA_NEGOCIO =
  process.env["ZONA_HORARIA_NEGOCIO"]?.trim() || "America/Argentina/Buenos_Aires";

export function diasAnticipacion(): number {
  const n = Number.parseInt(process.env["PEDIDO_DIAS_ANTICIPACION"] ?? "", 10);
  return Number.isFinite(n) && n >= 0 && n <= 60 ? n : 2;
}

/** Fecha de hoy (YYYY-MM-DD) en la zona del negocio. */
export function hoyEnZona(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_NEGOCIO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Suma días a una fecha YYYY-MM-DD y devuelve YYYY-MM-DD. */
export function sumarDias(ymd: string, dias: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Primera fecha de entrega que puede elegir un cliente. */
export function fechaMinimaEntrega(now: Date = new Date()): string {
  return sumarDias(hoyEnZona(now), diasAnticipacion());
}

export function reglasEntrega(now: Date = new Date()) {
  return {
    diasAnticipacion: diasAnticipacion(),
    hoy: hoyEnZona(now),
    fechaMinima: fechaMinimaEntrega(now),
    zona: ZONA_NEGOCIO,
  };
}
