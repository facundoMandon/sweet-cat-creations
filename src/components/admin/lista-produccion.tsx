import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, ChefHat, Printer } from "lucide-react";
import { orderService } from "@/lib/services/orders";
import type { ProduccionProducto } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

function sumarDias(fecha: string, dias: number) {
  const d = new Date(`${fecha}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return ymd(d);
}

function nombreDia(fecha: string) {
  const hoy = ymd(new Date());
  if (fecha === hoy) return "Hoy";
  if (fecha === sumarDias(hoy, 1)) return "Mañana";
  return new Date(`${fecha}T12:00:00`).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

const RANGOS = [
  { id: "hoy", label: "Hoy", dias: 0 },
  { id: "manana", label: "Mañana", dias: 1, soloEseDia: true },
  { id: "semana", label: "Próximos 7 días", dias: 6 },
] as const;

/**
 * Lista de producción: cuánto hay que hacer de cada producto, sumando los
 * pedidos pendientes por fecha de entrega. Incluye los textos personalizados.
 */
export function ListaProduccion() {
  const [rango, setRango] = React.useState<(typeof RANGOS)[number]["id"]>("semana");
  const hoy = ymd(new Date());
  const r = RANGOS.find((x) => x.id === rango)!;
  const desde = "soloEseDia" in r ? sumarDias(hoy, r.dias) : hoy;
  const hasta = "soloEseDia" in r ? desde : sumarDias(hoy, r.dias);

  const { data, isLoading, error } = useQuery({
    queryKey: ["produccion", desde, hasta],
    queryFn: () => orderService.produccion(desde, hasta),
  });

  return (
    <Card className="print:shadow-none">
      <CardContent className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-xl font-bold">
              <ChefHat className="size-5" /> Qué hay que hacer
            </h2>
            <p className="text-sm text-muted-foreground">
              Suma los pedidos pendientes. Tildá lo que ya está listo.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {RANGOS.map((x) => (
              <Button
                key={x.id}
                size="sm"
                variant={rango === x.id ? "dark" : "outline"}
                aria-pressed={rango === x.id}
                onClick={() => setRango(x.id)}
              >
                {x.label}
              </Button>
            ))}
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Imprimir"
              onClick={() => window.print()}
            >
              <Printer />
            </Button>
          </div>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Calculando...</p>
        ) : error ? (
          <p className="text-sm font-semibold text-destructive">No se pudo cargar la lista.</p>
        ) : !data || data.dias.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No hay pedidos pendientes para producir en este período.
          </p>
        ) : (
          <>
            {data.dias.length > 1 ? (
              <TablaProductos titulo="Total del período" productos={data.totales} destacado />
            ) : null}
            {data.dias.map((d) => (
              <TablaProductos
                key={d.fecha}
                fecha={d.fecha}
                titulo={`${nombreDia(d.fecha)} · ${d.pedidos} ${d.pedidos === 1 ? "pedido" : "pedidos"}`}
                productos={d.productos}
              />
            ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** Lo tildado se guarda por día en este navegador (no toca el pedido). */
function useListos(fecha: string | undefined) {
  const clave = fecha ? `bc-produccion-${fecha}` : null;
  const [listos, setListos] = React.useState<number[]>([]);
  React.useEffect(() => {
    if (!clave) return;
    try {
      setListos(JSON.parse(localStorage.getItem(clave) ?? "[]") as number[]);
    } catch {
      setListos([]);
    }
  }, [clave]);
  const alternar = (id: number) => {
    if (!clave) return;
    setListos((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem(clave, JSON.stringify(next));
      return next;
    });
  };
  return { listos, alternar };
}

function TablaProductos({
  titulo,
  productos,
  destacado = false,
  fecha,
}: {
  titulo: string;
  productos: ProduccionProducto[];
  destacado?: boolean;
  fecha?: string;
}) {
  const { listos, alternar } = useListos(destacado ? undefined : fecha);
  const hechos = productos.filter((p) => listos.includes(p.ProdID)).length;
  return (
    <div
      className={`rounded-2xl p-4 ${destacado ? "bg-secondary" : "shadow-[inset_0_0_0_1.5px_var(--color-border)]"}`}
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="font-display text-base font-bold first-letter:uppercase">{titulo}</p>
        {!destacado ? (
          <span className={`text-xs font-extrabold ${hechos === productos.length ? "text-success" : "text-muted-foreground"}`}>
            {hechos} de {productos.length} listos
          </span>
        ) : null}
      </div>
      <ul className="flex flex-col">
        {productos.map((p) => {
          const listo = listos.includes(p.ProdID);
          return (
            <li key={p.ProdID} className="flex items-start gap-3 border-t border-border/60 py-2 first:border-t-0">
              {!destacado ? (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={listo}
                  aria-label={`${p.ProdNombre} listo`}
                  onClick={() => alternar(p.ProdID)}
                  className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-md transition ${
                    listo ? "bg-success text-white" : "shadow-[inset_0_0_0_1.5px_var(--color-input)] hover:shadow-[inset_0_0_0_1.5px_var(--color-foreground)]"
                  }`}
                >
                  {listo ? <Check className="size-3.5" /> : null}
                </button>
              ) : null}
              <div className={`min-w-0 flex-1 ${listo ? "text-muted-foreground line-through" : ""}`}>
                <span className="flex items-center gap-2 text-sm font-bold">
                  {p.ProdNombre}
                  {p.EsCombo ? <Badge variant="dark">Combo</Badge> : null}
                </span>
                {!destacado && p.personalizados.length ? (
                  <ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                    {p.personalizados.map((t, i) => (
                      <li key={i}>
                        Pedido #{t.pedidoId} (x{t.cantidad}): “{t.texto}”
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <span className="font-display text-lg font-extrabold">×{p.cantidad}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
