import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, MessageCircle, MessageSquare, Navigation, Store } from "lucide-react";
import { orderService, pedidoEstadoService } from "@/lib/services/orders";
import type { Pedido } from "@/lib/types";
import { formatCurrency, formatDate, formatDiaCorto, plural, toYmd } from "@/lib/format";
import { nombreEstadoPedido, tonoEstadoPedido } from "@/lib/estados";
import { whatsappCliente } from "@/lib/whatsapp";
import { EstadoPedidoSelect } from "@/components/admin/estado-pedido";
import { cloudinaryUrl } from "@/lib/cloudinary";
import { DataTable, type Column } from "@/components/admin/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { mapsDirectionsUrl, mapsEmbedUrl, tieneCoordenadas } from "@/lib/maps";

/** Ubicación de entrega del pedido, con fallback a la del perfil. */
function ubicacionDePedido(p: Pedido) {
  return {
    direccion: p.PedidoDireccion || p.cliente?.ClienteDireccion || "",
    lat: p.PedidoLat ?? p.cliente?.ClienteLat ?? null,
    lng: p.PedidoLng ?? p.cliente?.ClienteLng ?? null,
    placeId: p.PedidoPlaceID ?? p.cliente?.ClientePlaceID ?? null,
    referencias: p.PedidoReferencias ?? null,
  };
}

export const Route = createFileRoute("/admin/pedidos")({
  component: AdminPedidos,
});

function AdminPedidos() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [detalle, setDetalle] = React.useState<Pedido | null>(null);

  const { data: estados } = useQuery({
    queryKey: ["pedidoEstados"],
    queryFn: pedidoEstadoService.list,
  });
  const { data: resumen } = useQuery({
    queryKey: ["pedidos", "resumen"],
    queryFn: orderService.resumen,
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["pedidos"] });

  // Pestañas por estado (de la base) + "Todos". Arranca en Pendiente.
  const [tab, setTab] = React.useState<number | "todos" | null>(null);
  const [page, setPage] = React.useState(1);
  const [busqueda, setBusqueda] = React.useState("");
  const idPendiente = (estados ?? []).find(
    (e) => tonoEstadoPedido(e.PedidoEstadoDescripcion) === "warning",
  )?.PedidoEstadoID;
  const tabActiva = tab ?? idPendiente ?? "todos";
  const esPendiente = tabActiva !== "todos" && tabActiva === idPendiente;
  // Pendientes: la entrega más próxima primero. El resto: lo último cargado primero.
  const params = {
    page,
    pageSize: 10,
    estadoId: tabActiva === "todos" ? undefined : tabActiva,
    q: busqueda,
    sort: esPendiente ? "fecha" : "creacion",
    order: esPendiente ? ("asc" as const) : ("desc" as const),
  };
  const { data: pagina, isLoading } = useQuery({
    queryKey: ["pedidos", "pagina", params],
    queryFn: () => orderService.page(params),
    enabled: estados !== undefined,
    placeholderData: keepPreviousData,
  });
  const cantidadDe = (id: number | "todos") =>
    id === "todos"
      ? (resumen?.pedidosPorEstado ?? []).reduce((n, e) => n + e.cantidad, 0)
      : resumen?.pedidosPorEstado.find((e) => e.estadoId === id)?.cantidad;

  // Link desde el calendario: /admin/pedidos?pedido=12 abre el detalle.
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const id = Number(new URLSearchParams(window.location.search).get("pedido"));
    if (!id) return;
    orderService.get(id).then(setDetalle).catch(() => toast(`No se encontró el pedido #${id}`, "warning"));
  }, [toast]);

  const hoy = toYmd(new Date());
  const manana = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return toYmd(d);
  })();
  const cuando = (fecha: string) => {
    const ymd = String(fecha).slice(0, 10);
    if (ymd === hoy) return { texto: "Hoy", pronto: true };
    if (ymd === manana) return { texto: `Mañana, ${formatDiaCorto(fecha)}`, pronto: true };
    return { texto: formatDiaCorto(fecha), pronto: false };
  };

  const cambiarEstado = async (pedido: Pedido, estadoId: number) => {
    await orderService.updateEstado(pedido.PedidoID, estadoId);
    const desc = (estados ?? [])
      .find((e) => e.PedidoEstadoID === estadoId)
      ?.PedidoEstadoDescripcion.toLowerCase() ?? "";
    const cancelado = desc.includes("cancel");
    // El backend mantiene sincronizados los recordatorios de Google Calendar.
    qc.invalidateQueries({ queryKey: ["calendarEventos"] });
    toast(
      cancelado
        ? `Pedido #${pedido.PedidoID} cancelado - recordatorios eliminados`
        : `Pedido #${pedido.PedidoID} actualizado`,
    );
    refresh();
  };

  const columns: Column<Pedido>[] = [
    {
      key: "id",
      header: "Pedido",
      render: (p) => (
        <button
          onClick={() => setDetalle(p)}
          className="font-display font-bold hover:text-primary hover:underline"
        >
          #{p.PedidoID}
        </button>
      ),
    },
    {
      key: "cliente",
      header: "Cliente",
      render: (p) => {
        const wa = whatsappCliente(
          p.cliente?.ClienteTelefono,
          `Hola ${p.cliente?.ClienteNombre ?? ""}! Te escribimos por tu pedido #${p.PedidoID}.`,
        );
        return (
          <div className="flex flex-col">
            <span className="font-bold">
              {[p.cliente?.ClienteNombre, p.cliente?.ClienteApellido].filter(Boolean).join(" ") || "—"}
            </span>
            {wa ? (
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-bold text-success hover:underline"
              >
                <MessageCircle className="size-3" /> {p.cliente?.ClienteTelefono}
              </a>
            ) : (
              <span className="text-xs text-muted-foreground">Sin teléfono</span>
            )}
          </div>
        );
      },
    },
    {
      key: "entrega",
      header: "Entrega",
      render: (p) => {
        const u = ubicacionDePedido(p);
        return (
          <div className="flex flex-col items-start gap-0.5">
            <span
              className={`whitespace-nowrap font-bold first-letter:uppercase ${
                cuando(p.PedidoFechaEntrega).pronto && tonoEstadoPedido(nombreEstadoPedido(p, estados)) === "warning"
                  ? "text-primary"
                  : ""
              }`}
            >
              {cuando(p.PedidoFechaEntrega).texto}
            </span>
            {p.PedidoModalidad === "retiro" ? (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-info-foreground">
                <Store className="size-3" /> Retira en el local
              </span>
            ) : u.direccion ? (
              <a
                href={mapsDirectionsUrl(u)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-primary hover:underline"
              >
                <Navigation className="size-3" /> Cómo llegar
              </a>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "items",
      header: "Productos",
      render: (p) => (
        <span className="block max-w-56 truncate text-sm text-muted-foreground" title={(p.renglones ?? []).map((r) => `${r.Cantidad} ${r.producto?.ProdNombre ?? ""}`).join(", ")}>
          {(p.renglones ?? []).length
            ? (p.renglones ?? []).map((r) => `${r.Cantidad} ${r.producto?.ProdNombre ?? ""}`).join(", ")
            : plural(0, "ítem", "ítems")}
        </span>
      ),
    },
    {
      key: "total",
      header: "Total",
      render: (p) => (
        <span className="font-display font-bold">
          {formatCurrency(p.PedidoMontoTotal)}
        </span>
      ),
    },
    {
      key: "estado",
      header: "Estado",
      render: (p) => (
        <EstadoPedidoSelect
          pedido={p}
          estados={estados ?? []}
          onChange={(id) => cambiarEstado(p, id)}
        />
      ),
    },
  ];

  return (
    <>
      <DataTable
        title="Pedidos"
        description="Filtrá por estado y cambialo tocando el badge de color. Los recordatorios del calendario se actualizan solos."
        rows={pagina?.items ?? []}
        itemName="pedidos"
        pagination={
          pagina
            ? {
                page: pagina.page,
                totalPages: pagina.totalPages,
                total: pagina.total,
                pageSize: pagina.pageSize,
                onChange: setPage,
              }
            : undefined
        }
        onSearch={(q) => {
          setBusqueda(q);
          setPage(1);
        }}
        emptyText={busqueda ? "Ningún pedido coincide con la búsqueda." : "No hay pedidos en este estado."}
        toolbar={
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar por estado">
            {[
              ...(estados ?? []).map((e) => ({ id: e.PedidoEstadoID as number | "todos", label: e.PedidoEstadoDescripcion })),
              { id: "todos" as const, label: "Todos" },
            ].map((t) => {
              const activo = tabActiva === t.id;
              const n = cantidadDe(t.id);
              return (
                <button
                  key={String(t.id)}
                  type="button"
                  role="tab"
                  aria-selected={activo}
                  onClick={() => {
                    setTab(t.id);
                    setPage(1);
                  }}
                  className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-extrabold transition ${
                    activo
                      ? "bg-foreground text-background"
                      : "bg-card shadow-[inset_0_0_0_1.5px_var(--color-input)] hover:shadow-[inset_0_0_0_1.5px_var(--color-foreground)]"
                  }`}
                >
                  {t.label}
                  {n !== undefined ? (
                    <span className={`rounded-full px-1.5 text-xs ${activo ? "bg-background/20" : "bg-muted"}`}>{n}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        }
        columns={columns}
        loading={isLoading || estados === undefined}
        getRowId={(p) => p.PedidoID}
        canDelete={(p) => tonoEstadoPedido(nombreEstadoPedido(p, estados)) === "muted"}
        onDelete={async (p) => {
          await orderService.remove(p.PedidoID);
          qc.invalidateQueries({ queryKey: ["calendarEventos"] });
          toast("Pedido eliminado", "success");
          refresh();
        }}
      />

      <Modal
        open={!!detalle}
        onClose={() => setDetalle(null)}
        title={`Pedido #${detalle?.PedidoID ?? ""}`}
      >
        {detalle ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-2xl bg-muted p-4 text-sm">
              <p className="font-display font-bold">
                {detalle.cliente?.ClienteNombre}
              </p>
              <p className="flex items-start gap-1.5 text-muted-foreground">
                <MapPin className="mt-0.5 size-3.5 shrink-0" />
                {detalle.PedidoModalidad === "retiro"
                  ? "Retira en el local"
                  : ubicacionDePedido(detalle).direccion || "Sin dirección"}
              </p>
              {ubicacionDePedido(detalle).referencias ? (
                <p className="text-muted-foreground">
                  Referencias: {ubicacionDePedido(detalle).referencias}
                </p>
              ) : null}
              <p className="text-muted-foreground">
                Entrega: {formatDate(detalle.PedidoFechaEntrega)} · Tel.{" "}
                {detalle.cliente?.ClienteTelefono || "—"}
              </p>
            </div>

            {(() => {
              const u = ubicacionDePedido(detalle);
              const embed = mapsEmbedUrl(u);
              if (detalle.PedidoModalidad === "retiro") return null;
              if (!u.direccion && !tieneCoordenadas(u)) return null;
              return (
                <div className="flex flex-col gap-2">
                  {embed ? (
                    <iframe
                      title={`Ubicación del pedido ${detalle.PedidoID}`}
                      src={embed}
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                      className="h-48 w-full rounded-2xl"
                    />
                  ) : null}
                  <a href={mapsDirectionsUrl(u)} target="_blank" rel="noopener noreferrer">
                    <Button className="w-full" type="button">
                      <Navigation className="size-4" /> Cómo llegar con Google Maps
                    </Button>
                  </a>
                </div>
              );
            })()}
            <ul className="flex flex-col gap-3">
              {(detalle.renglones ?? []).map((r) => (
                <li key={r.ProdPedidoID} className="flex gap-3">
                  <img
                    src={cloudinaryUrl(r.producto?.ProdImgPublicId, r.producto?.ProdImg, "thumb", "/mascot-cat.png")}
                    alt=""
                    className="size-12 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-sm font-bold">
                      {r.Cantidad}× {r.producto?.ProdNombre}
                    </p>
                    {r.TextoPersonalizado ? (
                      <p className="flex items-start gap-1.5 text-xs italic text-muted-foreground">
                        <MessageSquare className="mt-0.5 size-3 shrink-0" />
                        {r.TextoPersonalizado}
                      </p>
                    ) : null}
                  </div>
                  <span className="text-sm font-semibold">
                    {formatCurrency(r.ProdPrecioUnitario * r.Cantidad)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex justify-between border-t-2 border-dashed border-border pt-3">
              <span className="font-display font-bold">Total</span>
              <span className="font-display text-lg font-extrabold">
                {formatCurrency(detalle.PedidoMontoTotal)}
              </span>
            </div>
            <Button variant="ghost" onClick={() => setDetalle(null)}>
              Cerrar
            </Button>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
