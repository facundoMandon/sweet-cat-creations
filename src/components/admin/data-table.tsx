import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { CatLoader, EmptyState } from "@/components/cat-loader";
import { useToast } from "@/components/ui/toast";
import { Paginador } from "@/components/ui/paginador";
import { useDebounced } from "@/hooks/use-debounced";
import { parseApiError } from "@/lib/errors";

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  className?: string;
}

/**
 * Tabla genérica de administración con búsqueda, alta, edición y borrado.
 * El formulario se inyecta como render prop para poder reutilizarla en
 * cualquier entidad del backend.
 */
export function DataTable<T>({
  title,
  description,
  rows,
  columns,
  loading,
  getRowId,
  searchFn,
  onCreate,
  onEdit,
  onDelete,
  renderForm,
  createLabel = "Nuevo",
  toolbar,
  headerActions,
  canDelete,
  pagination,
  onSearch,
  pageSize = 10,
  itemName,
  emptyText = "Todavía no hay datos para mostrar acá.",
}: {
  title: string;
  description?: string;
  rows: T[];
  columns: Column<T>[];
  loading?: boolean;
  getRowId: (row: T) => number | string;
  searchFn?: (row: T, query: string) => boolean;
  onCreate?: () => void;
  onEdit?: (row: T) => void;
  onDelete?: (row: T) => void | Promise<void>;
  renderForm?: (args: {
    row: T | null;
    close: () => void;
  }) => React.ReactNode;
  createLabel?: string;
  /** Filtros extra (por ejemplo, pestañas de estado) al lado del buscador. */
  toolbar?: React.ReactNode;
  /**
   * Paginado del servidor: `rows` ya es la página actual. Sin esto, la tabla
   * pagina sola de a `pageSize` filas.
   */
  pagination?: {
    page: number;
    totalPages: number;
    total: number;
    pageSize: number;
    onChange: (page: number) => void;
  } | undefined;
  /** Búsqueda del lado del servidor (se llama 300 ms después de dejar de tipear). */
  onSearch?: ((query: string) => void) | undefined;
  pageSize?: number | undefined;
  /** "pedidos", "productos"… para el texto del paginado. */
  itemName?: string | undefined;
  /** Si se pasa, sólo muestra el botón de borrar en las filas que lo permiten. */
  canDelete?: (row: T) => boolean;
  /** Botones extra del encabezado, a la izquierda del botón de alta. */
  headerActions?: React.ReactNode;
  emptyText?: string;
}) {
  const { toast } = useToast();
  const [query, setQuery] = React.useState("");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<T | null>(null);
  const [deleting, setDeleting] = React.useState<T | null>(null);

  const filtered =
    query && searchFn && !onSearch ? rows.filter((r) => searchFn(r, query.toLowerCase())) : rows;

  // Búsqueda en el servidor, con un respiro mientras se tipea.
  const buscado = useDebounced(query, 300);
  const onSearchRef = React.useRef(onSearch);
  onSearchRef.current = onSearch;
  const primera = React.useRef(true);
  React.useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    onSearchRef.current?.(buscado.trim());
  }, [buscado]);

  // Paginado local cuando el servidor no pagina.
  const [paginaLocal, setPaginaLocal] = React.useState(1);
  const totalLocal = Math.max(1, Math.ceil(filtered.length / pageSize));
  React.useEffect(() => setPaginaLocal(1), [query]);
  React.useEffect(() => {
    if (paginaLocal > totalLocal) setPaginaLocal(totalLocal);
  }, [paginaLocal, totalLocal]);
  const visibles = pagination
    ? filtered
    : filtered.slice((paginaLocal - 1) * pageSize, paginaLocal * pageSize);
  const pag = pagination ?? {
    page: paginaLocal,
    totalPages: totalLocal,
    total: filtered.length,
    pageSize,
    onChange: setPaginaLocal,
  };

  const abrirNuevo = () => {
    setEditing(null);
    if (onCreate) onCreate();
    if (renderForm) setFormOpen(true);
  };

  const abrirEdicion = (row: T) => {
    setEditing(row);
    if (onEdit) onEdit(row);
    if (renderForm) setFormOpen(true);
  };

  return (
    <section className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold md:text-3xl">
            {title}
          </h1>
          {description ? (
            <p className="text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {headerActions}
          {renderForm || onCreate ? (
            <Button onClick={abrirNuevo}>
              <Plus /> {createLabel}
            </Button>
          ) : null}
        </div>
      </header>

      {searchFn || onSearch || toolbar ? (
        <div className="flex flex-wrap items-center gap-3">
          {toolbar}
          {searchFn || onSearch ? (
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar..."
            className="pl-9"
            aria-label={`Buscar en ${title}`}
          />
        </div>
          ) : null}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-[24px] bg-card shadow-[0_0_0_1.5px_var(--color-border)]">
        {loading ? (
          <div className="grid place-items-center py-16">
            <CatLoader label="Cargando datos..." />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10">
            <EmptyState
              title="Sin registros"
              description={query ? "Ningún resultado para esa búsqueda." : emptyText}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      className={`whitespace-nowrap px-4 py-3 text-left text-[13px] font-extrabold text-muted-foreground ${c.className ?? ""}`}
                    >
                      {c.header}
                    </th>
                  ))}
                  {onDelete || renderForm ? (
                    <th className="px-4 py-3 text-right text-[13px] font-extrabold text-muted-foreground">
                      Acciones
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                <AnimatePresence initial={false}>
                  {visibles.map((row) => (
                    <motion.tr
                      key={getRowId(row)}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="border-t border-border/70 align-middle hover:bg-background"
                    >
                      {columns.map((c) => (
                        <td key={c.key} className={`px-4 py-3 ${c.className ?? ""}`}>
                          {c.render(row)}
                        </td>
                      ))}
                      {onDelete || renderForm ? (
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            {renderForm ? (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Editar"
                                onClick={() => abrirEdicion(row)}
                              >
                                <Pencil />
                              </Button>
                            ) : null}
                            {onDelete && (!canDelete || canDelete(row)) ? (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Eliminar"
                                onClick={() => setDeleting(row)}
                              >
                                <Trash2 className="text-destructive" />
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      ) : null}
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Paginador
        page={pag.page}
        totalPages={pag.totalPages}
        total={pag.total}
        pageSize={pag.pageSize}
        onChange={(n) => {
          pag.onChange(n);
          if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        nombre={itemName}
      />

      {renderForm ? (
        <Modal
          open={formOpen}
          onClose={() => setFormOpen(false)}
          title={editing ? `Editar ${(createLabel !== "Nuevo" ? createLabel : title).toLowerCase()}` : `Nuevo ${createLabel.toLowerCase()}`}
        >
          {renderForm({ row: editing, close: () => setFormOpen(false) })}
        </Modal>
      ) : null}

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="¿Eliminar registro?"
      >
        <p className="text-sm text-muted-foreground">
          Esta acción no se puede deshacer.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleting(null)}>
            Cancelar
          </Button>
          <Button
            variant="destructive"
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={async () => {
              try {
                if (deleting && onDelete) await onDelete(deleting);
              } catch (err) {
                toast(parseApiError(err).message, "danger");
              } finally {
                setDeleting(null);
              }
            }}
          >
            <Trash2 /> Eliminar
          </Button>
        </div>
      </Modal>
    </section>
  );
}
