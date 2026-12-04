import { createFileRoute } from "@tanstack/react-router";
import * as React from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { notificationService } from "@/lib/services/clients";
import type { Notificacion } from "@/lib/types";
import { formatDateTime } from "@/lib/format";
import { DataTable, type Column } from "@/components/admin/data-table";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/admin/notificaciones")({
  component: AdminNotificaciones,
});

const variantes: Record<string, "success" | "warning" | "danger"> = {
  enviado: "success",
  pendiente: "warning",
  fallido: "danger",
};

function AdminNotificaciones() {
  const [page, setPage] = React.useState(1);
  const [busqueda, setBusqueda] = React.useState("");
  // El servidor filtra por número de pedido o por estado (enviado, pendiente, fallido).
  const numero = busqueda.replace(/^#/, "");
  const params = {
    page,
    pageSize: 10,
    pedidoId: /^\d+$/.test(numero) ? numero : undefined,
    estado: busqueda && !/^\d+$/.test(numero) ? busqueda.toLowerCase() : undefined,
  };
  const { data, isLoading } = useQuery({
    queryKey: ["notificaciones", params],
    queryFn: () => notificationService.page(params),
    placeholderData: keepPreviousData,
  });

  const columns: Column<Notificacion>[] = [
    {
      key: "id",
      header: "Notificación",
      render: (n) => (
        <span className="flex items-center gap-2 font-display font-bold">
          <Bell className="size-4 text-primary" /> #{n.NotifID}
        </span>
      ),
    },
    {
      key: "pedido",
      header: "Pedido",
      render: (n) => `#${n.PedidoID}`,
    },
    {
      key: "fecha",
      header: "Fecha",
      render: (n) => formatDateTime(n.NotiFecha),
    },
    {
      key: "estado",
      header: "Estado",
      render: (n) => (
        <Badge variant={variantes[n.NotiEstado] ?? "muted"}>
          {n.NotiEstado}
        </Badge>
      ),
    },
  ];

  return (
    <DataTable
      title="Avisos enviados"
      description="Mails generados por los pedidos. Buscá por número de pedido o por estado (enviado, pendiente, fallido)."
      rows={data?.items ?? []}
      itemName="avisos"
      pagination={
        data
          ? { page: data.page, totalPages: data.totalPages, total: data.total, pageSize: data.pageSize, onChange: setPage }
          : undefined
      }
      onSearch={(q) => {
        setBusqueda(q);
        setPage(1);
      }}
      columns={columns}
      loading={isLoading}
      getRowId={(n) => n.NotifID}
    />
  );
}
