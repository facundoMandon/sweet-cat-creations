import * as React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { productService, type ProductoInput } from "@/lib/services/products";
import {
  categoryService,
  subcategoryService,
  prodEstadoService,
  eventoService,
} from "@/lib/services/catalog";
import type { Producto } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { estadoProducto, ESTADO_PRODUCTO_UI } from "@/lib/estados";
import { DataTable, type Column } from "@/components/admin/data-table";
import { ImageUploader } from "@/components/admin/image-uploader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useFormErrors, reglas } from "@/hooks/use-form-errors";
import { cloudinaryUrl } from "@/lib/cloudinary";
import { AjustePrecios } from "@/components/admin/ajuste-precios";
import { BackupProductos } from "@/components/admin/backup-productos";

export const Route = createFileRoute("/admin/productos")({
  component: AdminProductos,
});

function AdminProductos() {
  const qc = useQueryClient();
  const { toast } = useToast();

  const [page, setPage] = React.useState(1);
  const [busqueda, setBusqueda] = React.useState("");
  const params = { page, pageSize: 10, q: busqueda };
  const { data: pagina, isLoading } = useQuery({
    queryKey: ["productos", "pagina", params],
    queryFn: () => productService.page(params),
    placeholderData: keepPreviousData,
  });
  // Lista completa sólo para el formulario (elegir los ítems de un combo).
  const { data: productos } = useQuery({
    queryKey: ["productos", "todos"],
    queryFn: productService.list,
  });
  const { data: cats } = useQuery({
    queryKey: ["categorias"],
    queryFn: categoryService.list,
  });
  const { data: subcats } = useQuery({
    queryKey: ["subcategorias"],
    queryFn: subcategoryService.list,
  });
  const { data: estados } = useQuery({
    queryKey: ["prodEstados"],
    queryFn: prodEstadoService.list,
  });
  const { data: eventos } = useQuery({
    queryKey: ["eventos"],
    queryFn: eventoService.list,
  });

  const refresh = () => qc.invalidateQueries({ queryKey: ["productos"] });

  const columns: Column<Producto>[] = [
    {
      key: "prod",
      header: "Producto",
      render: (p) => (
        <div className="flex items-center gap-3">
          <img
            src={cloudinaryUrl(p.ProdImgPublicId, p.ProdImg, "thumb", "/mascot-cat.png")}
            alt=""
            className="size-10 rounded-xl border-2 border-border object-cover"
          />
          <div>
            <p className="font-display font-bold">{p.ProdNombre}</p>
            <p className="text-xs text-muted-foreground">
              {p.subcategoria?.SubCatDescripcion}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "precio",
      header: "Precio",
      render: (p) => (
        <div className="flex flex-col leading-tight">
          <span className="font-semibold">{formatCurrency(p.ProdPrecio)}</span>
          {p.ProdPrecioMayorista != null ? (
            <span className="text-xs text-muted-foreground">
              May. {formatCurrency(p.ProdPrecioMayorista)}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "tipo",
      header: "Tipo",
      render: (p) =>
        <span className="flex flex-wrap gap-1">
          {p.EsCombo ? <Badge variant="dark">Combo</Badge> : <Badge variant="muted">Simple</Badge>}
          {p.PermiteTexto ? <Badge variant="info">Con texto</Badge> : null}
        </span>,
    },
    {
      key: "eventos",
      header: "Eventos",
      render: (p) => (
        <div className="flex flex-wrap gap-1">
          {(p.eventos ?? []).map((e) => (
            <Badge key={e.EventoID} variant="secondary">
              {e.EventoNombre}
            </Badge>
          ))}
        </div>
      ),
    },
    {
      key: "estado",
      header: "Estado",
      render: (p) => (
        <Badge variant={ESTADO_PRODUCTO_UI[estadoProducto(p, estados)].variant}>
          {p.estado?.ProdEstadoDescripcion ?? ESTADO_PRODUCTO_UI[estadoProducto(p, estados)].label}
        </Badge>
      ),
    },
  ];

  return (
    <DataTable
      headerActions={
        <>
          <AjustePrecios onAplicado={refresh} />
          <BackupProductos onImportado={refresh} />
        </>
      }
      title="Productos"
      description="Gestioná el catálogo, combos y eventos asociados."
      createLabel="Producto"
      rows={pagina?.items ?? []}
      itemName="productos"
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
      getRowId={(p) => p.ProdID}
      onDelete={async (p) => {
        await productService.remove(p.ProdID);
        toast("Producto eliminado", "success");
        refresh();
      }}
      renderForm={({ row, close }) => (
        <ProductoForm
          producto={row}
          categorias={cats ?? []}
          subcats={subcats ?? []}
          estados={estados ?? []}
          eventos={eventos ?? []}
          productos={productos ?? []}
          onSaved={() => {
            refresh();
            close();
          }}
        />
      )}
    />
  );
}

function ProductoForm({
  producto,
  categorias,
  subcats,
  estados,
  eventos,
  productos,
  onSaved,
}: {
  producto: Producto | null;
  categorias: { CatID: number; CatDescripcion: string }[];
  subcats: {
    CatID: number;
    SubCatID: number;
    SubCatDescripcion: string;
    categoria?: { CatDescripcion: string } | undefined;
  }[];
  estados: { ProdEstadoID: number; ProdEstadoDescripcion: string }[];
  eventos: { EventoID: number; EventoNombre: string }[];
  productos: Producto[];
  onSaved: () => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = React.useState<ProductoInput>({
    ProdNombre: producto?.ProdNombre ?? "",
    ProdDescripcion: producto?.ProdDescripcion ?? "",
    CatID: producto?.CatID ?? subcats[0]?.CatID ?? 1,
    SubCatID: producto?.SubCatID ?? subcats[0]?.SubCatID ?? 1,
    ProdEstadoID: producto?.ProdEstadoID ?? estados[0]?.ProdEstadoID ?? 1,
    ProdImg: producto?.ProdImg ?? null,
    ProdImgPublicId: producto?.ProdImgPublicId ?? null,
    EsCombo: producto?.EsCombo ?? false,
    PermiteTexto: producto?.PermiteTexto ?? false,
    ProdPrecio: producto?.ProdPrecio ?? 0,
    ProdPrecioMayorista: producto?.ProdPrecioMayorista ?? null,
    eventoIds: (producto?.eventos ?? []).map((e) => e.EventoID),
    itemIds: (producto?.itemsCombo ?? []).map((p) => p.ProdID),
  });
  const [guardando, setGuardando] = React.useState(false);
  const { formRef, errors, validate, handleError, props } = useFormErrors();

  /** Subcategorías de la categoría elegida (dependen una de la otra). */
  const subcatsDeCategoria = React.useMemo(
    () => subcats.filter((s) => s.CatID === form.CatID),
    [subcats, form.CatID],
  );

  const set = <K extends keyof ProductoInput>(k: K, v: ProductoInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const toggle = (key: "eventoIds" | "itemIds", id: number) =>
    setForm((f) => {
      const list = f[key] ?? [];
      return {
        ...f,
        [key]: list.includes(id)
          ? list.filter((x) => x !== id)
          : [...list, id],
      };
    });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = validate({
      ProdNombre: () => reglas.requerido(form.ProdNombre, "Poné un nombre al producto."),
      ProdPrecio: () => reglas.positivo(form.ProdPrecio, "El precio minorista tiene que ser mayor a 0."),
      ProdPrecioMayorista: () =>
        form.ProdPrecioMayorista == null
          ? null
          : reglas.positivo(form.ProdPrecioMayorista, "El precio mayorista tiene que ser mayor a 0 (o dejalo vacío)."),
      CatID: () => (categorias.length === 0 ? "Primero creá una categoría en Catálogo." : null),
      SubCatID: () =>
        subcatsDeCategoria.some((s) => s.SubCatID === form.SubCatID)
          ? null
          : "Esta categoría no tiene subcategorías: creá una en Catálogo.",
      itemIds: () =>
        form.EsCombo && !(form.itemIds ?? []).length
          ? "Elegí al menos un producto para el combo."
          : null,
    });
    if (!ok) return;
    setGuardando(true);
    try {
      if (producto) await productService.update(producto.ProdID, form);
      else await productService.create(form);
      toast(producto ? "Producto actualizado" : "Producto creado", "success");
      onSaved();
    } catch (err) {
      handleError(err);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Field label="Nombre" required error={errors["ProdNombre"]}>
        <Input
          {...props("ProdNombre")}
          value={form.ProdNombre}
          onChange={(e) => set("ProdNombre", e.target.value)}
        />
      </Field>
      <Field label="Descripción" error={errors["ProdDescripcion"]}>
        <Textarea
          {...props("ProdDescripcion")}
          value={form.ProdDescripcion ?? ""}
          onChange={(e) => set("ProdDescripcion", e.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Precio minorista" required error={errors["ProdPrecio"]}>
          <Input
            {...props("ProdPrecio")}
            type="number"
            min={0}
            step="0.01"
            value={form.ProdPrecio}
            onChange={(e) => set("ProdPrecio", Number(e.target.value))}
          />
        </Field>
        <Field label="Precio mayorista (opcional)" error={errors["ProdPrecioMayorista"]}>
          <Input
            {...props("ProdPrecioMayorista")}
            type="number"
            min={0}
            step="0.01"
            placeholder="Vacío = precio único"
            value={form.ProdPrecioMayorista ?? ""}
            onChange={(e) =>
              set(
                "ProdPrecioMayorista",
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
          />
        </Field>
        <Field label="Estado" required error={errors["ProdEstadoID"]}>
          <Select
            {...props("ProdEstadoID")}
            value={form.ProdEstadoID}
            onChange={(e) => set("ProdEstadoID", Number(e.target.value))}
          >
            {estados.map((s) => (
              <option key={s.ProdEstadoID} value={s.ProdEstadoID}>
                {s.ProdEstadoDescripcion}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Categoría" required error={errors["CatID"]}>
          <Select
            {...props("CatID")}
            value={form.CatID}
            onChange={(e) => {
              const cat = Number(e.target.value);
              // Al cambiar de categoría se reposiciona la subcategoría en la
              // primera disponible de esa categoría (clave compuesta).
              const primera = subcats.find((s) => s.CatID === cat);
              setForm((f) => ({
                ...f,
                CatID: cat,
                SubCatID: primera?.SubCatID ?? 1,
              }));
            }}
          >
            {categorias.map((c) => (
              <option key={c.CatID} value={c.CatID}>
                {c.CatDescripcion}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Subcategoría"
          required
          error={errors["SubCatID"]}
          {...(subcatsDeCategoria.length === 0
            ? { hint: "Esta categoría todavía no tiene subcategorías." }
            : {})}
        >
          <Select
            {...props("SubCatID")}
            value={form.SubCatID}
            onChange={(e) => set("SubCatID", Number(e.target.value))}
            disabled={subcatsDeCategoria.length === 0}
          >
            {subcatsDeCategoria.map((s) => (
              <option key={`${s.CatID}-${s.SubCatID}`} value={s.SubCatID}>
                {s.SubCatDescripcion}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Eventos asociados">
        <div className="flex flex-wrap gap-2">
          {eventos.map((ev) => {
            const active = (form.eventoIds ?? []).includes(ev.EventoID);
            return (
              <button
                key={ev.EventoID}
                type="button"
                onClick={() => toggle("eventoIds", ev.EventoID)}
                className={`rounded-full border-2 px-3 py-1 font-display text-xs font-bold ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card"
                }`}
              >
                {ev.EventoNombre}
              </button>
            );
          })}
        </div>
      </Field>

      <label className="flex cursor-pointer items-center gap-2 font-display text-sm font-semibold">
        <input
          type="checkbox"
          checked={form.EsCombo}
          onChange={(e) => set("EsCombo", e.target.checked)}
          className="size-4 accent-[var(--primary)]"
        />
        Es un combo
      </label>

      <label className="flex cursor-pointer items-start gap-2 font-display text-sm font-semibold">
        <input
          type="checkbox"
          checked={form.PermiteTexto}
          onChange={(e) => set("PermiteTexto", e.target.checked)}
          className="mt-0.5 size-4 accent-[var(--primary)]"
        />
        <span>
          Permite texto personalizado
          <span className="block font-sans text-xs font-normal text-muted-foreground">
            Al comprarlo, el cliente puede escribir una dedicatoria o un detalle especial.
          </span>
        </span>
      </label>

      {form.EsCombo ? (
        <Field
          label="Productos incluidos"
          hint="Elegí los productos que componen este combo."
          error={errors["itemIds"]}
        >
          <div
            tabIndex={-1}
            {...props("itemIds")}
            className="max-h-44 overflow-y-auto rounded-2xl border-2 border-input p-3 outline-none aria-[invalid=true]:border-destructive"
          >
            {productos
              .filter((p) => !p.EsCombo && p.ProdID !== producto?.ProdID)
              .map((p) => (
                <label
                  key={p.ProdID}
                  className="flex cursor-pointer items-center gap-2 py-1 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={(form.itemIds ?? []).includes(p.ProdID)}
                    onChange={() => toggle("itemIds", p.ProdID)}
                    className="size-4 accent-[var(--primary)]"
                  />
                  {p.ProdNombre}
                </label>
              ))}
          </div>
        </Field>
      ) : null}

      <Field label="Imagen" hint="Lo último: subí la foto del producto." error={errors["ProdImg"]}>
        <ImageUploader
          imageUrl={form.ProdImg}
          publicId={form.ProdImgPublicId}
          onChange={(url, publicId) => {
            set("ProdImg", url);
            set("ProdImgPublicId", publicId);
          }}
        />
      </Field>

      <Button type="submit" disabled={guardando} className="mt-2">
        {guardando ? "Guardando..." : producto ? "Guardar cambios" : "Crear producto"}
      </Button>
    </form>
  );
}
