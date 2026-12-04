import * as React from "react";
import { Download, Upload } from "lucide-react";
import { productService } from "@/lib/services/products";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

function mensajeError(err: unknown): string {
  const data = (err as { response?: { data?: { message?: string } } })?.response?.data;
  return data?.message ?? (err instanceof Error ? err.message : "Error inesperado");
}

/**
 * Backup manual de productos: exporta un JSON con todos los productos (y sus
 * eventos/combos) e importa uno de vuelta. La importación actualiza los
 * existentes por ID y crea los que falten; no borra nada.
 */
export function BackupProductos({ onImportado }: { onImportado: () => void }) {
  const { toast } = useToast();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [trabajando, setTrabajando] = React.useState(false);

  const exportar = async () => {
    setTrabajando(true);
    try {
      const data = await productService.exportar();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `productos-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast("Backup descargado");
    } catch (err) {
      toast(`No se pudo exportar: ${mensajeError(err)}`);
    } finally {
      setTrabajando(false);
    }
  };

  const importar = async (file: File) => {
    let backup: unknown;
    try {
      backup = JSON.parse(await file.text());
    } catch {
      toast("El archivo no es un JSON válido");
      return;
    }
    const cantidad = (backup as { productos?: unknown[] })?.productos?.length ?? 0;
    if (
      !window.confirm(
        `Se van a actualizar o crear ${cantidad} productos con los datos del archivo. ¿Continuar?`,
      )
    ) {
      return;
    }
    setTrabajando(true);
    try {
      const r = await productService.importar(backup);
      toast(`Importación lista: ${r.actualizados} actualizados, ${r.creados} creados`);
      onImportado();
    } catch (err) {
      toast(`No se pudo importar: ${mensajeError(err)}`);
    } finally {
      setTrabajando(false);
    }
  };

  return (
    <>
      <Button variant="outline" onClick={exportar} disabled={trabajando}>
        <Download /> Exportar backup
      </Button>
      <Button variant="outline" onClick={() => inputRef.current?.click()} disabled={trabajando}>
        <Upload /> Importar backup
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void importar(file);
        }}
      />
    </>
  );
}
