import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { parseFecha, toYmd } from "@/lib/format";

const DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];
const DIA_CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MES_CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Cuántos días rápidos se muestran como botones antes de "Otra fecha". */
const BOTONES_RAPIDOS = 5;
/** Hasta cuántos meses adelante se puede elegir en el calendario. */
const MESES_MAXIMOS = 6;

function sumarDias(ymd: string, dias: number): string {
  const d = parseFecha(ymd);
  d.setDate(d.getDate() + dias);
  return toYmd(d);
}

function inicioDeMes(ymd: string): Date {
  const d = parseFecha(ymd);
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export interface SelectorFechaEntregaProps {
  /** Fecha elegida, AAAA-MM-DD ("" si todavía no eligió). */
  value: string;
  onChange: (ymd: string) => void;
  /** Primera fecha permitida, AAAA-MM-DD (la regla de anticipación del servidor). */
  fechaMinima: string;
  /** Hoy en la zona del negocio, para rotular "Pasado mañana". */
  hoy: string;
  invalid?: boolean;
  /** id del grupo, para que el formulario pueda enfocarlo si hay un error. */
  id?: string;
  describedBy?: string;
}

/**
 * Botones tipo calendario con los próximos días válidos y un calendario
 * desplegable ("Otra fecha") para elegir cualquier día a partir de la mínima.
 * Los días anteriores a la fecha mínima no se pueden elegir.
 */
export function SelectorFechaEntrega({
  value,
  onChange,
  fechaMinima,
  hoy,
  invalid,
  id,
  describedBy,
}: SelectorFechaEntregaProps) {
  const rapidos = React.useMemo(
    () => Array.from({ length: BOTONES_RAPIDOS }, (_, i) => sumarDias(fechaMinima, i)),
    [fechaMinima],
  );
  const fechaMaxima = React.useMemo(() => {
    const d = parseFecha(fechaMinima);
    d.setMonth(d.getMonth() + MESES_MAXIMOS);
    return toYmd(d);
  }, [fechaMinima]);

  const esOtra = Boolean(value) && !rapidos.includes(value);
  const [abierto, setAbierto] = React.useState(false);
  const [cursor, setCursor] = React.useState(() => inicioDeMes(value || fechaMinima));

  // Si la regla llega después (o cambia), se descarta una fecha que ya no vale.
  React.useEffect(() => {
    if (value && (value < fechaMinima || value > fechaMaxima)) onChange("");
  }, [value, fechaMinima, fechaMaxima, onChange]);

  const rotulo = (ymd: string) => {
    if (ymd === hoy) return "Hoy";
    if (ymd === sumarDias(hoy, 1)) return "Mañana";
    if (ymd === sumarDias(hoy, 2)) return "Pasado mañana";
    return DIA_CORTO[parseFecha(ymd).getDay()] ?? "";
  };

  const abrirCalendario = () => {
    setCursor(inicioDeMes(value || fechaMinima));
    setAbierto((a) => !a);
  };

  const base =
    "flex h-[84px] min-w-0 flex-col items-center justify-center rounded-2xl px-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
  const on = "bg-foreground text-background shadow-sm";
  const off = "border-[1.5px] border-input bg-card text-foreground hover:border-foreground/40";

  // Grilla del mes empezando en lunes (igual que el calendario del admin).
  const primerDia = cursor;
  const offset = (primerDia.getDay() + 6) % 7;
  const diasDelMes = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const celdas = Array.from({ length: Math.ceil((offset + diasDelMes) / 7) * 7 }, (_, i) => {
    const d = new Date(primerDia);
    d.setDate(1 - offset + i);
    return d;
  });
  const minMes = inicioDeMes(fechaMinima);
  const maxMes = inicioDeMes(fechaMaxima);
  const puedeAtras = cursor > minMes;
  const puedeAdelante = cursor < maxMes;

  return (
    <div className="flex flex-col gap-3">
      <div
        id={id}
        role="radiogroup"
        aria-label="Fecha de entrega"
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={`grid grid-cols-3 gap-2 rounded-2xl outline-none sm:grid-cols-6 ${
          invalid ? "ring-2 ring-destructive/40 ring-offset-2" : ""
        }`}
      >
        {rapidos.map((ymd) => {
          const d = parseFecha(ymd);
          const activo = value === ymd;
          return (
            <button
              key={ymd}
              type="button"
              role="radio"
              aria-checked={activo}
              onClick={() => {
                onChange(ymd);
                setAbierto(false);
              }}
              className={`${base} ${activo ? on : off}`}
            >
              <span
                className={`whitespace-nowrap text-[11px] font-extrabold opacity-80 ${
                  rotulo(ymd).length > 3 ? "" : "uppercase tracking-wide"
                }`}
              >
                {rotulo(ymd)}
              </span>
              <span className="font-display text-2xl font-extrabold leading-tight">
                {d.getDate()}
              </span>
              <span className="text-xs opacity-80">{MES_CORTO[d.getMonth()]}</span>
            </button>
          );
        })}
        <button
          type="button"
          role="radio"
          aria-checked={esOtra}
          aria-expanded={abierto}
          aria-controls="calendario-entrega"
          onClick={abrirCalendario}
          className={`${base} ${esOtra ? on : off} ${abierto && !esOtra ? "border-foreground" : ""}`}
        >
          {esOtra ? (
            <>
              <span className="text-[11px] font-extrabold uppercase tracking-wide opacity-80">
                {DIA_CORTO[parseFecha(value).getDay()]}
              </span>
              <span className="font-display text-2xl font-extrabold leading-tight">
                {parseFecha(value).getDate()}
              </span>
              <span className="text-xs opacity-80">{MES_CORTO[parseFecha(value).getMonth()]}</span>
            </>
          ) : (
            <>
              <CalendarDays className="size-5" />
              <span className="mt-1 text-xs font-extrabold">Otra fecha</span>
            </>
          )}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {abierto ? (
          <motion.div
            id="calendario-entrega"
            key="calendario"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl border-[1.5px] border-input bg-card p-3 sm:p-4">
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="Mes anterior"
                  disabled={!puedeAtras}
                  onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
                  className="grid size-9 place-items-center rounded-full hover:bg-muted disabled:pointer-events-none disabled:opacity-30"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <span className="font-display text-base font-bold capitalize">
                  {MESES[cursor.getMonth()]} {cursor.getFullYear()}
                </span>
                <button
                  type="button"
                  aria-label="Mes siguiente"
                  disabled={!puedeAdelante}
                  onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
                  className="grid size-9 place-items-center rounded-full hover:bg-muted disabled:pointer-events-none disabled:opacity-30"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center">
                {DIAS_SEMANA.map((d) => (
                  <span key={d} className="pb-1 text-[11px] font-extrabold uppercase text-muted-foreground">
                    {d}
                  </span>
                ))}
                {celdas.map((d) => {
                  const ymd = toYmd(d);
                  const delMes = d.getMonth() === cursor.getMonth();
                  const bloqueado = ymd < fechaMinima || ymd > fechaMaxima;
                  const activo = value === ymd;
                  const esHoy = ymd === hoy;
                  if (!delMes) return <span key={ymd} aria-hidden className="h-10" />;
                  return (
                    <button
                      key={ymd}
                      type="button"
                      disabled={bloqueado}
                      aria-pressed={activo}
                      aria-label={`${d.getDate()} de ${MESES[d.getMonth()]}${bloqueado ? " (no disponible)" : ""}`}
                      onClick={() => {
                        onChange(ymd);
                        setAbierto(false);
                      }}
                      className={`relative mx-auto grid size-10 place-items-center rounded-full text-sm font-bold transition ${
                        activo
                          ? "bg-foreground text-background"
                          : bloqueado
                            ? "cursor-not-allowed text-muted-foreground/45 line-through decoration-1"
                            : "hover:bg-primary/10 hover:text-primary"
                      }`}
                    >
                      {d.getDate()}
                      {esHoy ? (
                        <span className="absolute bottom-1 size-1 rounded-full bg-primary" aria-hidden />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
