import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ChefHat, Printer } from "lucide-react";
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
          <h2 className="flex items-center gap-2 font-display text-lg font-bold">
            <ChefHat className="size-5" /> Lista de producción
          </h2>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {RANGOS.map((x) => (
              <Button
                key={x.id}
                size="sm"
                variant={rango === x.id ? "default" : "outline"}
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
            No hay pedidos pendientes para producir en este período. 🐾
          </p>
        ) : (
          <>
            {data.dias.length > 1 ? (
              <TablaProductos titulo="Total del período" productos={data.totales} destacado />
            ) : null}
            {data.dias.map((d) => (
              <TablaProductos
                key={d.fecha}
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

function TablaProductos({
  titulo,
  productos,
  destacado = false,
}: {
  titulo: string;
  productos: ProduccionProducto[];
  destacado?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border-2 p-3 ${destacado ? "border-primary/40 bg-accent/40" : "border-border"}`}
    >
      <p className="mb-2 font-display text-sm font-bold capitalize">{titulo}</p>
      <ul className="flex flex-col gap-1.5">
        {productos.map((p) => (
          <li key={p.ProdID} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2 font-semibold">
                {p.ProdNombre}
                {p.EsCombo ? <Badge variant="secondary">Combo</Badge> : null}
              </span>
              <span className="font-display text-base font-extrabold">x{p.cantidad}</span>
            </div>
            {!destacado && p.personalizados.length ? (
              <ul className="ml-3 flex flex-col gap-0.5 text-xs text-muted-foreground">
                {p.personalizados.map((t, i) => (
                  <li key={i}>
                    Pedido #{t.pedidoId} (x{t.cantidad}): “{t.texto}”
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
