import { Check } from "lucide-react";

const PASOS = ["Carrito", "Entrega", "WhatsApp"] as const;

/** Encabezado de pasos del pedido: Carrito → Entrega → WhatsApp. */
export function PasosPedido({ actual }: { actual: 1 | 2 | 3 }) {
  return (
    <ol className="flex items-center gap-2 text-sm" aria-label="Pasos del pedido">
      {PASOS.map((nombre, i) => {
        const n = i + 1;
        const hecho = n < actual;
        const activo = n === actual;
        return (
          <li key={nombre} className="flex items-center gap-2">
            {i > 0 ? <span aria-hidden className="h-px w-5 bg-border sm:w-8" /> : null}
            <span
              aria-current={activo ? "step" : undefined}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-extrabold ${
                activo
                  ? "bg-foreground text-background"
                  : hecho
                    ? "bg-success/15 text-success"
                    : "text-muted-foreground"
              }`}
            >
              {hecho ? (
                <Check className="size-3.5" />
              ) : (
                <span className="text-xs">{n}</span>
              )}
              {nombre}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
