import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { clientService, type ClienteInput } from "@/lib/services/clients";
import type { Cliente } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { DataTable, type Column } from "@/components/admin/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useFormErrors, reglas } from "@/hooks/use-form-errors";

export const Route = createFileRoute("/admin/clientes")({
  component: AdminClientes,
});

function AdminClientes() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const [page, setPage] = React.useState(1);
  const [busqueda, setBusqueda] = React.useState("");
  const params = { page, pageSize: 10, q: busqueda };
  const { data: pagina, isLoading } = useQuery({
    queryKey: ["clientes", "pagina", params],
    queryFn: () => clientService.page(params),
    placeholderData: keepPreviousData,
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["clientes"] });

  const columns: Column<Cliente>[] = [
    {
      key: "nombre",
      header: "Cliente",
      render: (c) => (
        <p className="font-display font-bold">
          {c.ClienteNombre || "—"}
        </p>
      ),
    },
    {
      key: "email",
      header: "Email",
      render: (c) => (
        <span className="text-muted-foreground">{c.ClienteEmail ?? "—"}</span>
      ),
    },
    {
      key: "tel",
      header: "Teléfono",
      render: (c) => c.ClienteTelefono ?? "—",
    },
    {
      key: "dir",
      header: "Dirección",
      render: (c) => (
        <span className="text-muted-foreground">{c.ClienteDireccion ?? "—"}</span>
      ),
    },
    {
      key: "pedidos",
      header: "Pedidos",
      render: (c) => <Badge variant="muted">{c.PedidosCantidad ?? 0}</Badge>,
    },
    {
      key: "total",
      header: "Total gastado",
      render: (c) => (
        <span className="font-semibold">
          {formatCurrency(c.PedidosTotal ?? 0)}
        </span>
      ),
    },
  ];

  return (
    <DataTable
      title="Clientes"
      description="Base de clientes y su histórico de compras (sin pedidos cancelados)."
      createLabel="Cliente"
      rows={pagina?.items ?? []}
      itemName="clientes"
      pagination={
        pagina
          ? { page: pagina.page, totalPages: pagina.totalPages, total: pagina.total, pageSize: pagina.pageSize, onChange: setPage }
          : undefined
      }
      onSearch={(q) => {
        setBusqueda(q);
        setPage(1);
      }}
      columns={columns}
      loading={isLoading}
      getRowId={(c) => c.ClienteID}
      onDelete={async (c) => {
        await clientService.remove(c.ClienteID);
        toast("Cliente eliminado", "success");
        refresh();
      }}
      renderForm={({ row, close }) => (
        <ClienteForm
          cliente={row}
          onSaved={() => {
            refresh();
            close();
          }}
        />
      )}
    />
  );
}

/** Nombres de campo de la API → inputs de este formulario. */
const ALIAS_CLIENTE: Record<string, string> = {
  nombre: "ClienteNombre",
  apellido: "ClienteApellido",
  email: "ClienteEmail",
  telefono: "ClienteTelefono",
  direccion: "ClienteDireccion",
};

function ClienteForm({
  cliente,
  onSaved,
}: {
  cliente: Cliente | null;
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const esAlta = !cliente;
  const [form, setForm] = React.useState<ClienteInput>({
    ClienteNombre: cliente?.ClienteNombre ?? "",
    ClienteApellido: cliente?.ClienteApellido ?? "",
    ClienteEmail: cliente?.ClienteEmail ?? "",
    password: "",
    ClienteTelefono: cliente?.ClienteTelefono ?? "",
    ClienteDireccion: cliente?.ClienteDireccion ?? "",
  });
  const [guardando, setGuardando] = React.useState(false);
  const { formRef, errors, validate, handleError, props } = useFormErrors();

  const set = (k: keyof ClienteInput) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = validate({
      ClienteNombre: () => reglas.requerido(form.ClienteNombre, "Ingresá el nombre."),
      ClienteApellido: () =>
        !form.ClienteApellido?.trim()
          ? "Ingresá el apellido."
          : form.ClienteApellido.trim().length > 50
            ? "Máximo 50 caracteres."
            : null,
      ClienteEmail: () =>
        !esAlta
          ? null
          : reglas.requerido(form.ClienteEmail, "Ingresá el email.") ||
            reglas.email(form.ClienteEmail ?? ""),
      password: () =>
        esAlta && !(form.password && form.password.length >= 6)
          ? "La contraseña debe tener al menos 6 caracteres."
          : null,
      ClienteTelefono: () =>
        !form.ClienteTelefono.trim()
          ? "Ingresá el teléfono."
          : !/^[\d\s+()-]{6,50}$/.test(form.ClienteTelefono.trim())
            ? "Sólo números, espacios, + y - (mínimo 6)."
            : null,
      ClienteDireccion: () =>
        !(form.ClienteDireccion ?? "").trim()
          ? "Ingresá la dirección."
          : (form.ClienteDireccion ?? "").trim().length > 250
            ? "Máximo 250 caracteres."
            : null,
    });
    if (!ok) return;
    setGuardando(true);
    try {
      if (cliente) {
        await clientService.update(cliente.ClienteID, {
          ClienteNombre: form.ClienteNombre.trim(),
          ClienteApellido: form.ClienteApellido?.trim() ?? "",
          ClienteTelefono: form.ClienteTelefono.trim(),
          ClienteDireccion: (form.ClienteDireccion ?? "").trim(),
        });
      } else {
        await clientService.create({
          ClienteNombre: form.ClienteNombre.trim(),
          ClienteApellido: form.ClienteApellido?.trim() ?? "",
          ClienteEmail: form.ClienteEmail?.trim() ?? "",
          password: form.password ?? "",
          ClienteTelefono: form.ClienteTelefono.trim(),
          ClienteDireccion: (form.ClienteDireccion ?? "").trim(),
        });
      }
      toast(cliente ? "Cliente actualizado" : "Cliente creado", "success");
      onSaved();
    } catch (err) {
      handleError(err, ALIAS_CLIENTE);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="Nombre" required error={errors["ClienteNombre"]}>
        <Input {...props("ClienteNombre")} value={form.ClienteNombre} onChange={set("ClienteNombre")} />
      </Field>
      <Field label="Apellido" required error={errors["ClienteApellido"]}>
        <Input
          {...props("ClienteApellido")}
          value={form.ClienteApellido ?? ""}
          maxLength={50}
          onChange={set("ClienteApellido")}
        />
      </Field>
      <Field
        label="Email"
        required={esAlta}
        error={errors["ClienteEmail"]}
        {...(esAlta ? {} : { hint: "El email de acceso no se puede cambiar desde acá." })}
      >
        <Input
          {...props("ClienteEmail")}
          type="email"
          value={form.ClienteEmail ?? ""}
          onChange={set("ClienteEmail")}
          readOnly={!esAlta}
          disabled={!esAlta}
        />
      </Field>
      {esAlta ? (
        <Field label="Contraseña" required hint="Mínimo 6 caracteres." error={errors["password"]}>
          <Input
            {...props("password")}
            type="password"
            value={form.password ?? ""}
            onChange={set("password")}
          />
        </Field>
      ) : null}
      <Field label="Teléfono" required error={errors["ClienteTelefono"]}>
        <Input
          {...props("ClienteTelefono")}
          value={form.ClienteTelefono}
          maxLength={50}
          onChange={set("ClienteTelefono")}
        />
      </Field>
      <Field label="Dirección" required error={errors["ClienteDireccion"]}>
        <Input
          {...props("ClienteDireccion")}
          value={form.ClienteDireccion}
          maxLength={250}
          onChange={set("ClienteDireccion")}
        />
      </Field>
      <Button type="submit" disabled={guardando}>
        {guardando ? "Guardando..." : cliente ? "Guardar cambios" : "Crear cliente"}
      </Button>
    </form>
  );
}
