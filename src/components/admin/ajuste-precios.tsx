import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Percent, RotateCcw } from "lucide-react";
import { productService } from "@/lib/services/products";
import type { AjusteDetalle } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";

function mensajeError(err: unknown): string {
  const data = (err as { response?: { data?: { message?: string } } })?.response?.data;
  return data?.message ?? (err instanceof Error ? err.message : "Error inesperado");
}

/**
 * Ajuste masivo de precios (p. ej. +23% por inflación):
 * 1) se elige el porcentaje y el redondeo, 2) se ve la vista previa,
 * 3) se confirma. El último ajuste se puede revertir.
 */
export function AjustePrecios({ onAplicado }: { onAplicado: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [porcentaje, setPorcentaje] = React.useState("");
  const [redondeo, setRedondeo] = React.useState(0);
  const [preview, setPreview] = React.useState<AjusteDetalle[] | null>(null);
  const [confirmando, setConfirmando] = React.useState(false);
  const [trabajando, setTrabajando] = React.useState(false);
  const [error, setError] = React.useState("");

  const { data: ajustes } = useQuery({
    queryKey: ["ajustesPrecio"],
    queryFn: productService.listAjustes,
    enabled: open,
  });
  const ultimo = ajustes?.find((a) => !a.Revertido);

  const reset = () => {
    setPreview(null);
    setConfirmando(false);
    setError("");
  };

  const cerrar = () => {
    setOpen(false);
    setPorcentaje("");
    reset();
  };

  const verPreview = async (e: React.FormEvent) => {
    e.preventDefault();
    reset();
    const pct = Number(porcentaje.replace(",", "."));
    if (!Number.isFinite(pct) || pct === 0) {
      setError("Ingresá un porcentaje distinto de 0 (podés usar negativos para bajar).");
      return;
    }
    setTrabajando(true);
    try {
      const r = await productService.previewAjuste(pct, redondeo);
      setPreview(r.productos);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setTrabajando(false);
    }
  };

  const aplicar = async () => {
    setTrabajando(true);
    try {
      await productService.aplicarAjuste(Number(porcentaje.replace(",", ".")), redondeo);
      toast(`Precios ajustados ${Number(porcentaje) > 0 ? "+" : ""}${porcentaje}%`);
      qc.invalidateQueries({ queryKey: ["ajustesPrecio"] });
      onAplicado();
      cerrar();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setTrabajando(false);
    }
  };

  const revertir = async () => {
    if (!ultimo) return;
    if (
      !window.confirm(
        `¿Revertir el ajuste de ${ultimo.Porcentaje}% del ${formatDate(ultimo.createdAt)}?`,
      )
    ) {
      return;
    }
    setTrabajando(true);
    try {
      const r = await productService.revertirAjuste(ultimo.AjusteID);
      toast(
        r.omitidos.length
          ? `Revertidos ${r.restaurados}. Se respetaron ${r.omitidos.length} editados a mano: ${r.omitidos.join(", ")}`
          : `Ajuste revertido (${r.restaurados} productos)`,
      );
      qc.invalidateQueries({ queryKey: ["ajustesPrecio"] });
      onAplicado();
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setTrabajando(false);
    }
  };

  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <Percent /> Ajustar precios
      </Button>
      <Modal open={open} onClose={cerrar} title="Ajuste masivo de precios" className="max-w-2xl">
        <div className="flex flex-col gap-4">
          <form
            onSubmit={verPreview}
            className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          >
            <Field label="Porcentaje (%)">
              <Input
                inputMode="decimal"
                placeholder="Ej: 23"
                value={porcentaje}
                onChange={(e) => {
                  setPorcentaje(e.target.value);
                  reset();
                }}
              />
            </Field>
            <Field label="Redondear hacia arriba a">
              <Select
                value={redondeo}
                onChange={(e) => {
                  setRedondeo(Number(e.target.value));
                  reset();
                }}
              >
                <option value={0}>Sin redondeo</option>
                <option value={1}>$1</option>
                <option value={10}>$10</option>
                <option value={50}>$50</option>
                <option value={100}>$100</option>
              </Select>
            </Field>
            <Button type="submit" disabled={trabajando}>
              Ver vista previa
            </Button>
          </form>

          {error ? (
            <p className="rounded-xl bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive">
              {error}
            </p>
          ) : null}

          {preview ? (
            <div className="flex flex-col gap-3">
              <div className="max-h-72 overflow-auto rounded-xl border-2 border-border">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-muted text-left">
                    <tr>
                      <th className="px-3 py-2">Producto</th>
                      <th className="px-3 py-2 text-right">Minorista</th>
                      <th className="px-3 py-2 text-right">Mayorista</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map((p) => (
                      <tr key={p.ProdID} className="border-t border-border">
                        <td className="px-3 py-1.5 font-semibold">{p.ProdNombre}</td>
                        <td className="px-3 py-1.5 text-right">
                          <span className="text-muted-foreground line-through">
                            {formatCurrency(p.PrecioAnterior)}
                          </span>{" "}
                          {formatCurrency(p.PrecioNuevo)}
                        </td>
                        <td className="px-3 py-1.5 text-right">
                          {p.MayoristaAnterior == null ? (
                            <span className="text-muted-foreground">-</span>
                          ) : (
                            <>
                              <span className="text-muted-foreground line-through">
                                {formatCurrency(p.MayoristaAnterior)}
                              </span>{" "}
                              {formatCurrency(p.MayoristaNuevo ?? 0)}
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {confirmando ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-accent px-3 py-2">
                  <span className="text-sm font-semibold">
                    ¿Confirmás el cambio de {preview.length} productos? Lo podés revertir después.
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => setConfirmando(false)}
                      disabled={trabajando}
                    >
                      Cancelar
                    </Button>
                    <Button onClick={aplicar} disabled={trabajando}>
                      Sí, aplicar
                    </Button>
                  </div>
                </div>
              ) : (
                <Button onClick={() => setConfirmando(true)} disabled={!preview.length}>
                  Aplicar a {preview.length} productos
                </Button>
              )}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-sm">
            <span className="text-muted-foreground">
              {ultimo
                ? `Último ajuste: ${ultimo.Porcentaje > 0 ? "+" : ""}${ultimo.Porcentaje}% el ${formatDate(ultimo.createdAt)} (${ultimo.cantidadProductos} productos)`
                : "No hay ajustes para revertir."}
            </span>
            {ultimo ? (
              <Button variant="outline" size="sm" onClick={revertir} disabled={trabajando}>
                <RotateCcw /> Revertir último
              </Button>
            ) : null}
          </div>
        </div>
      </Modal>
    </>
  );
}
