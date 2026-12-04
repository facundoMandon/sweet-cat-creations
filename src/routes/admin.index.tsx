import { createFileRoute, Link } from "@tanstack/react-router";
import * as React from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowRight, CalendarDays, CheckCheck, MessageCircle, Store } from "lucide-react";
import { orderService, pedidoEstadoService } from "@/lib/services/orders";
import { formatCurrency, formatDiaCorto, formatDiaLargo, parseFecha, plural, toYmd } from "@/lib/format";
import { nombreEstadoPedido, PUNTO_TONO, tonoEstadoPedido } from "@/lib/estados";
import { whatsappCliente } from "@/lib/whatsapp";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { CatLoader } from "@/components/cat-loader";
import { useAuth } from "@/context/auth-context";
import { useToast } from "@/components/ui/toast";
import { ListaProduccion } from "@/components/admin/lista-produccion";
import { Paginador } from "@/components/ui/paginador";
import type { Pedido } from "@/lib/types";

export const Route = createFileRoute("/admin/")({
  component: AdminDashboard,
});

const ymdDe = (fecha: string) => toYmd(parseFecha(fecha));

function AdminDashboard() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { usuario } = useAuth();
  const { data: estados } = useQuery({
    queryKey: ["pedidoEstados"],
    queryFn: pedidoEstadoService.list,
  });
  const { data: resumen, isLoading } = useQuery({
    queryKey: ["pedidos", "resumen"],
    queryFn: orderService.resumen,
  });

  const tono = (p: Pedido) => tonoEstadoPedido(nombreEstadoPedido(p, estados));
  const hoyD = new Date();
  const hoy = toYmd(hoyD);
  const mananaD = new Date(hoyD);
  mananaD.setDate(mananaD.getDate() + 1);
  const manana = resumen?.manana?.fecha ?? toYmd(mananaD);

  const idPendiente = (estados ?? []).find((e) => tonoEstadoPedido(e.PedidoEstadoDescripcion) === "warning")?.PedidoEstadoID;
  const idEntregado = (estados ?? []).find((e) => tonoEstadoPedido(e.PedidoEstadoDescripcion) === "success")?.PedidoEstadoID;
  const cantidadPendientes = resumen?.pedidosPorEstado.find((e) => e.estadoId === idPendiente)?.cantidad ?? 0;

  // Pedidos por confirmar: de a 5, la entrega más próxima primero.
  const [paginaPend, setPaginaPend] = React.useState(1);
  const paramsPend = { page: paginaPend, pageSize: 5, estadoId: idPendiente, sort: "fecha", order: "asc" as const };
  const { data: pendientes } = useQuery({
    queryKey: ["pedidos", "pagina", paramsPend],
    queryFn: () => orderService.page(paramsPend),
    enabled: idPendiente !== undefined,
    placeholderData: keepPreviousData,
  });
  const paramsUltimos = { page: 1, pageSize: 5, sort: "creacion", order: "desc" as const };
  const { data: ultimosPag } = useQuery({
    queryKey: ["pedidos", "pagina", paramsUltimos],
    queryFn: () => orderService.page(paramsUltimos),
  });
  const ultimos = ultimosPag?.items ?? [];

  const nombreMes = hoyD.toLocaleDateString("es-AR", { month: "long" });
  const entregasManana = resumen?.manana?.entregas ?? 0;
  const kpis = [
    {
      label: `Ingresos de ${nombreMes}`,
      value: formatCurrency(resumen?.mes?.ingresos ?? 0),
      note: `${plural(resumen?.mes?.pedidos ?? 0, "pedido", "pedidos")}, sin cancelados`,
      tono: "",
    },
    { label: "Entregas de mañana", value: String(entregasManana), note: formatDiaLargo(manana), tono: "" },
    {
      label: "Pendientes",
      value: String(cantidadPendientes),
      note: "Esperan tu WhatsApp",
      tono: cantidadPendientes ? "text-warning-foreground" : "",
    },
    { label: "Clientes", value: String(resumen?.clientes ?? 0), note: "Registrados", tono: "" },
  ];

  const marcarEntregado = async (p: Pedido) => {
    if (!idEntregado) return;
    await orderService.updateEstado(p.PedidoID, idEntregado);
    toast(`Pedido #${p.PedidoID} marcado como entregado`, "success");
    qc.invalidateQueries({ queryKey: ["pedidos"] });
    qc.invalidateQueries({ queryKey: ["produccion"] });
    qc.invalidateQueries({ queryKey: ["clientes"] });
    qc.invalidateQueries({ queryKey: ["calendarEventos"] });
  };

  const cuando = (fecha: string) => {
    const ymd = ymdDe(fecha);
    if (ymd === hoy) return "Hoy";
    if (ymd === manana) return `Mañana, ${formatDiaCorto(fecha)}`;
    return formatDiaCorto(fecha);
  };

  if (isLoading) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <CatLoader label="Calculando métricas..." />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold md:text-3xl">
            Hola{usuario?.nombre ? `, ${usuario.nombre.split(" ")[0]}` : ""}
          </h1>
          <p className="text-sm text-muted-foreground first-letter:uppercase">
            {formatDiaLargo(hoy)} ·{" "}
            {entregasManana
              ? `mañana hay ${plural(entregasManana, "entrega", "entregas")}`
              : "mañana no hay entregas"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/" className={buttonVariants({ variant: "outline", size: "sm" })}>
            <Store /> Ver tienda
          </Link>
          <Link to="/admin/calendario" className={buttonVariants({ variant: "dark", size: "sm" })}>
            <CalendarDays /> Calendario
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {kpis.map((k, i) => (
          <motion.div
            key={k.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
          >
            <Card>
              <CardContent className="flex flex-col gap-1 p-4 sm:p-5">
                <p className="text-sm font-bold text-muted-foreground first-letter:uppercase">{k.label}</p>
                <p className={`font-display text-2xl font-extrabold leading-tight sm:text-3xl ${k.tono}`}>{k.value}</p>
                <p className="text-xs text-muted-foreground first-letter:uppercase">{k.note}</p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[1.3fr_1fr]">
        <ListaProduccion />

        <div className="flex flex-col gap-6">
          <Card>
            <CardContent className="flex flex-col gap-4 p-6">
              <div>
                <h2 className="font-display text-xl font-bold">Pedidos por confirmar</h2>
                <p className="text-sm text-muted-foreground">
                  Escribiles para cerrar horario y seña.
                </p>
              </div>
              {!pendientes || pendientes.items.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hay pedidos pendientes. ¡Todo al día!</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {pendientes.items.map((p) => {
                    const wa = whatsappCliente(
                      p.cliente?.ClienteTelefono,
                      `Hola ${p.cliente?.ClienteNombre ?? ""}! Te escribimos por tu pedido #${p.PedidoID} para el ${formatDiaLargo(p.PedidoFechaEntrega)}.`,
                    );
                    const pronto = [hoy, manana].includes(ymdDe(p.PedidoFechaEntrega));
                    return (
                      <li key={p.PedidoID} className="rounded-2xl p-4 shadow-[inset_0_0_0_1.5px_var(--color-border)]">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate font-bold">
                              #{p.PedidoID} · {p.cliente?.ClienteNombre ?? "Sin nombre"}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              <span className={`font-bold first-letter:uppercase ${pronto ? "text-primary" : "text-foreground"}`}>
                                {cuando(p.PedidoFechaEntrega)}
                              </span>{" "}
                              · {plural((p.renglones ?? []).reduce((n, r) => n + r.Cantidad, 0), "unidad", "unidades")}
                              {p.PedidoModalidad === "retiro" ? " · retira en el local" : ""}
                            </p>
                          </div>
                          <span className="font-display text-lg font-extrabold">{formatCurrency(p.PedidoMontoTotal)}</span>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Badge variant="warning">
                            <span aria-hidden className={`size-1.5 rounded-full ${PUNTO_TONO.warning}`} /> Pendiente
                          </Badge>
                          <span className="flex-1" />
                          {wa ? (
                            <a
                              href={wa}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={buttonVariants({ variant: "success", size: "sm" })}
                            >
                              <MessageCircle /> WhatsApp
                            </a>
                          ) : null}
                          {idEntregado ? (
                            <Button size="sm" variant="outline" onClick={() => marcarEntregado(p)}>
                              <CheckCheck /> Entregado
                            </Button>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {pendientes ? (
                <Paginador
                  compacto
                  page={pendientes.page}
                  totalPages={pendientes.totalPages}
                  total={pendientes.total}
                  pageSize={pendientes.pageSize}
                  onChange={setPaginaPend}
                  nombre="pendientes"
                />
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-display text-xl font-bold">Últimos pedidos</h2>
                <Link
                  to="/admin/pedidos"
                  className="inline-flex items-center gap-1 text-sm font-extrabold text-primary hover:underline"
                >
                  Ver todos <ArrowRight className="size-4" />
                </Link>
              </div>
              <ul className="flex flex-col">
                {ultimos.map((p) => {
                  const t = tono(p);
                  return (
                    <li key={p.PedidoID} className="flex items-center gap-3 border-t border-border/60 py-3 first:border-t-0">
                      <span className="w-9 text-sm font-extrabold text-muted-foreground">#{p.PedidoID}</span>
                      <span className="min-w-0 flex-1 truncate font-bold">{p.cliente?.ClienteNombre}</span>
                      <Badge variant={t}>
                        <span aria-hidden className={`size-1.5 rounded-full ${PUNTO_TONO[t]}`} />
                        {nombreEstadoPedido(p, estados)}
                      </Badge>
                      <span className="w-20 text-right font-extrabold">{formatCurrency(p.PedidoMontoTotal)}</span>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
