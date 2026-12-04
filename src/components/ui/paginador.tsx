import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Números a mostrar: 1 … 4 5 6 … 12 (con "…" donde se saltean páginas). */
function paginasVisibles(actual: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, actual - 1, actual, actual + 1]);
  const nums = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - (nums[i - 1] as number) > 1) out.push("…");
    out.push(n);
  });
  return out;
}

export interface PaginadorProps {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
  /** "pedidos", "productos"… para el texto "11–20 de 45 pedidos". */
  nombre?: string | undefined;
  className?: string | undefined;
  /** Muestra sólo las flechas (para tarjetas chicas como "Pedidos por confirmar"). */
  compacto?: boolean | undefined;
}

/**
 * Paginado: "11–20 de 45" + anterior / números / siguiente.
 * No se muestra si todo entra en una página.
 */
export function Paginador({
  page,
  totalPages,
  total,
  pageSize,
  onChange,
  nombre,
  className,
  compacto = false,
}: PaginadorProps) {
  if (totalPages <= 1) return null;
  const desde = (page - 1) * pageSize + 1;
  const hasta = Math.min(total, page * pageSize);
  const boton =
    "grid h-9 min-w-9 place-items-center rounded-full px-2 text-sm font-extrabold transition disabled:pointer-events-none disabled:opacity-35";
  return (
    <nav
      aria-label="Paginado"
      className={cn("flex flex-wrap items-center justify-between gap-3", className)}
    >
      <p className="text-sm text-muted-foreground">
        <span className="font-bold text-foreground">
          {desde}–{hasta}
        </span>{" "}
        de {total}
        {nombre ? ` ${nombre}` : ""}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className={cn(boton, "hover:bg-secondary")}
          onClick={() => onChange(page - 1)}
          disabled={page <= 1}
          aria-label="Página anterior"
        >
          <ChevronLeft className="size-4" />
        </button>
        {compacto ? (
          <span className="px-2 text-sm font-bold">
            {page} / {totalPages}
          </span>
        ) : (
          paginasVisibles(page, totalPages).map((n, i) =>
            n === "…" ? (
              <span key={`s${i}`} className="px-1 text-sm text-muted-foreground" aria-hidden>
                …
              </span>
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => onChange(n)}
                aria-current={n === page ? "page" : undefined}
                aria-label={`Página ${n}`}
                className={cn(
                  boton,
                  n === page ? "bg-foreground text-background" : "hover:bg-secondary",
                )}
              >
                {n}
              </button>
            ),
          )
        )}
        <button
          type="button"
          className={cn(boton, "hover:bg-secondary")}
          onClick={() => onChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="Página siguiente"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </nav>
  );
}
