import { ChevronDown } from "lucide-react";
import type { Pedido, PedidoEstado } from "@/lib/types";
import { nombreEstadoPedido, PUNTO_TONO, SELECT_TONO, tonoEstadoPedido } from "@/lib/estados";

/** Badge de color que es a la vez el selector del estado del pedido. */
export function EstadoPedidoSelect({
  pedido,
  estados,
  onChange,
}: {
  pedido: Pedido;
  estados: PedidoEstado[];
  onChange: (estadoId: number) => void;
}) {
  const nombre = nombreEstadoPedido(pedido, estados);
  const tono = tonoEstadoPedido(nombre);
  return (
    <span className={`relative inline-flex items-center rounded-full ${SELECT_TONO[tono]}`}>
      <span aria-hidden className={`pointer-events-none absolute left-3 size-1.5 rounded-full ${PUNTO_TONO[tono]}`} />
      <select
        value={pedido.PedidoEstadoID}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={`Estado del pedido ${pedido.PedidoID}`}
        className="h-8 cursor-pointer appearance-none rounded-full bg-transparent pl-7 pr-8 text-xs font-extrabold outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {estados.length === 0 ? <option value={pedido.PedidoEstadoID}>{nombre}</option> : null}
        {estados.map((e) => (
          <option key={e.PedidoEstadoID} value={e.PedidoEstadoID}>
            {e.PedidoEstadoDescripcion}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 size-3.5" />
    </span>
  );
}
