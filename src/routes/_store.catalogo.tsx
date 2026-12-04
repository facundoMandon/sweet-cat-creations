import * as React from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import { catalogoService } from "@/lib/services/products";
import { Paginador } from "@/components/ui/paginador";
import {
  categoryService,
  subcategoryService,
  eventoService,
} from "@/lib/services/catalog";
import { ProductCard } from "@/components/store/product-card";
import { CatLoader, EmptyState } from "@/components/cat-loader";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { brand, seoMeta } from "@/config";

interface CatalogoSearch {
  q?: string | undefined;
  cat?: number | undefined;
  sub?: number | undefined;
  evento?: number | undefined;
  combo?: boolean | undefined;
  disp?: boolean | undefined;
  orden?: string | undefined;
  page?: number | undefined;
}

const POR_PAGINA = 12;

/** Orden elegido → parámetros del servidor. */
const ORDENES: Record<string, { sort: string; order: "asc" | "desc" }> = {
  relevancia: { sort: "disponibles", order: "asc" },
  "precio-asc": { sort: "precio", order: "asc" },
  "precio-desc": { sort: "precio", order: "desc" },
  nombre: { sort: "nombre", order: "asc" },
};

export const Route = createFileRoute("/_store/catalogo")({
  validateSearch: (search: Record<string, unknown>): CatalogoSearch => ({
    q: typeof search["q"] === "string" ? search["q"] : undefined,
    cat: search["cat"] != null ? Number(search["cat"]) : undefined,
    sub: search["sub"] != null ? Number(search["sub"]) : undefined,
    evento: search["evento"] != null ? Number(search["evento"]) : undefined,
    combo: search["combo"] ? true : undefined,
    disp: search["disp"] ? true : undefined,
    orden: typeof search["orden"] === "string" && search["orden"] in ORDENES ? search["orden"] : undefined,
    page: Number(search["page"]) > 1 ? Math.floor(Number(search["page"])) : undefined,
  }),
  head: () => ({ meta: seoMeta("catalogo") }),
  component: CatalogoPage,
});

function CatalogoPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/catalogo" });
  const orden = search.orden ?? "relevancia";
  const setOrden = (o: string) => setFiltro({ orden: o === "relevancia" ? undefined : o });
  const [texto, setTexto] = React.useState(search.q ?? "");

  React.useEffect(() => setTexto(search.q ?? ""), [search.q]);

  const ordenServidor = ORDENES[orden] ?? ORDENES["relevancia"]!;
  const params = {
    page: search.page ?? 1,
    pageSize: POR_PAGINA,
    q: search.q,
    catId: search.cat,
    // La subcategoría se identifica por el par (categoría, número).
    subCatId: search.cat ? search.sub : undefined,
    eventoId: search.evento,
    esCombo: search.combo ? "true" : undefined,
    disponible: search.disp ? "true" : undefined,
    ...ordenServidor,
  };
  const { data: pagina, isLoading } = useQuery({
    queryKey: ["catalogo", params],
    queryFn: () => catalogoService.page(params),
    placeholderData: keepPreviousData,
  });
  const { data: conteos } = useQuery({
    queryKey: ["catalogo", "conteos"],
    queryFn: catalogoService.conteos,
    staleTime: 5 * 60_000,
  });
  const { data: categorias } = useQuery({
    queryKey: ["categorias"],
    queryFn: categoryService.list,
  });
  const { data: subcategorias } = useQuery({
    queryKey: ["subcategorias"],
    queryFn: subcategoryService.list,
  });
  const { data: eventos } = useQuery({
    queryKey: ["eventos"],
    queryFn: eventoService.list,
  });

  // Cambiar un filtro vuelve a la primera página.
  const setFiltro = (patch: Partial<CatalogoSearch>) => {
    navigate({ search: (prev: CatalogoSearch) => ({ ...prev, page: undefined, ...patch }) });
  };
  const irAPagina = (n: number) => {
    navigate({ search: (prev: CatalogoSearch) => ({ ...prev, page: n > 1 ? n : undefined }) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const limpiar = () => navigate({ search: {} });

  const filtrados = pagina?.items ?? [];
  const totalResultados = pagina?.total ?? 0;

  const subsDeCategoria = (subcategorias ?? []).filter((s) =>
    search.cat ? s.CatID === search.cat : true,
  );

  const hayFiltros =
    !!search.q ||
    !!search.cat ||
    !!search.sub ||
    !!search.evento ||
    !!search.combo ||
    !!search.disp;

  const totalCatalogo = conteos?.total;
  const porCategoria = (id: number) => conteos?.categorias.find((c) => c.CatID === id)?.cantidad ?? 0;
  const porSub = (cat: number, sub: number) =>
    conteos?.subcategorias.find((c) => c.CatID === cat && c.SubCatID === sub)?.cantidad ?? 0;
  // El conteo por evento es de todo el catálogo: con una categoría elegida no se muestra.
  const porEvento = (id: number) =>
    search.cat ? null : (conteos?.eventos.find((e) => e.EventoID === id)?.cantidad ?? 0);
  const eventoActivo = (eventos ?? []).find((e) => e.EventoID === search.evento);

  const ordenar = (
    <label className="flex items-center gap-2 text-sm font-bold text-muted-foreground">
      <span className="hidden sm:inline">Ordenar por</span>
      <Select
        value={orden}
        onChange={(e) => setOrden(e.target.value)}
        aria-label="Ordenar"
        className="w-44"
      >
        <option value="relevancia">Relevancia</option>
        <option value="precio-asc">Menor precio</option>
        <option value="precio-desc">Mayor precio</option>
        <option value="nombre">Nombre A-Z</option>
      </Select>
    </label>
  );

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-extrabold tracking-tight md:text-5xl">
            Catálogo
          </h1>
          <p className="mt-1 text-muted-foreground">
            Todo se hace por encargo. Elegí y te confirmamos por WhatsApp.
          </p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setFiltro({ q: texto.trim() || undefined });
            }}
            className="relative min-w-0 flex-1 sm:w-64 sm:flex-none"
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Buscar en el catálogo"
              className="pl-10"
              aria-label="Buscar productos"
            />
          </form>
          {ordenar}
        </div>
      </header>

      <section
        aria-label="Filtros"
        className="mt-6 flex flex-col gap-3 rounded-[24px] bg-card p-4 shadow-[0_0_0_1.5px_var(--color-border)] md:p-5"
      >
        <FilaFiltros titulo="Categoría">
          <button
            type="button"
            onClick={() => setFiltro({ cat: undefined, sub: undefined })}
            className={chip(!search.cat)}
          >
            Todo {totalCatalogo !== undefined ? <span className="opacity-60">{totalCatalogo}</span> : null}
          </button>
          {(categorias ?? []).map((c) => (
            <button
              type="button"
              key={c.CatID}
              onClick={() =>
                setFiltro(
                  search.cat === c.CatID
                    ? { cat: undefined, sub: undefined }
                    : { cat: c.CatID, sub: undefined },
                )
              }
              className={chip(search.cat === c.CatID)}
            >
              {c.CatDescripcion} <span className="opacity-60">{porCategoria(c.CatID)}</span>
            </button>
          ))}
        </FilaFiltros>

        {search.cat && subsDeCategoria.length > 0 ? (
          <FilaFiltros titulo="Tipo">
            {subsDeCategoria.map((s) => {
              const activo = search.sub === s.SubCatID && search.cat === s.CatID;
              return (
                <button
                  type="button"
                  key={`${s.CatID}-${s.SubCatID}`}
                  onClick={() =>
                    setFiltro(activo ? { sub: undefined } : { cat: s.CatID, sub: s.SubCatID })
                  }
                  className={chip(activo)}
                >
                  {s.SubCatDescripcion}{" "}
                  <span className="opacity-60">{porSub(s.CatID, s.SubCatID)}</span>
                </button>
              );
            })}
          </FilaFiltros>
        ) : null}

        {(eventos ?? []).length > 0 ? (
          <FilaFiltros titulo="Para">
            {(eventos ?? []).map((e) => {
              const activo = search.evento === e.EventoID;
              return (
                <button
                  type="button"
                  key={e.EventoID}
                  onClick={() => setFiltro({ evento: activo ? undefined : e.EventoID })}
                  className={chip(activo, true)}
                >
                  {e.EventoNombre}
                  {activo ? <X className="size-3.5" /> : porEvento(e.EventoID) !== null ? <span className="opacity-60">{porEvento(e.EventoID)}</span> : null}
                </button>
              );
            })}
          </FilaFiltros>
        ) : null}

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-3 text-sm">
          <Interruptor
            checked={!!search.combo}
            onChange={(v) => setFiltro({ combo: v || undefined })}
            label="Solo combos"
          />
          <Interruptor
            checked={!!search.disp}
            onChange={(v) => setFiltro({ disp: v || undefined })}
            label="Solo con stock"
          />
          <p className="ml-auto text-muted-foreground" aria-live="polite">
            {totalResultados} {totalResultados === 1 ? "producto" : "productos"}
            {eventoActivo ? (
              <>
                {" "}para <b className="text-foreground">{eventoActivo.EventoNombre}</b>
              </>
            ) : null}
            {search.q ? (
              <>
                {" "}con “<b className="text-foreground">{search.q}</b>”
              </>
            ) : null}
            {hayFiltros ? (
              <>
                {" · "}
                <button
                  type="button"
                  onClick={limpiar}
                  className="font-extrabold text-primary hover:underline"
                >
                  Limpiar filtros
                </button>
              </>
            ) : null}
          </p>
        </div>
      </section>

      <div className="mt-6">
        {isLoading ? (
          <div className="grid place-items-center py-20">
            <CatLoader label="Buscando dulces..." />
          </div>
        ) : filtrados.length === 0 ? (
          <EmptyState
            title="No encontramos dulces"
            description="Probá cambiando los filtros o buscando otra cosa."
          >
            <Button variant="secondary" onClick={limpiar}>
              Limpiar filtros
            </Button>
          </EmptyState>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
              {filtrados.map((p, i) => (
                <ProductCard key={p.ProdID} producto={p} index={i} />
              ))}
            </div>
            {pagina ? (
              <Paginador
                className="mt-8"
                page={pagina.page}
                totalPages={pagina.totalPages}
                total={pagina.total}
                pageSize={pagina.pageSize}
                onChange={irAPagina}
                nombre="productos"
              />
            ) : null}
          </>
        )}
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-[24px] bg-success/15 px-6 py-5">
        <div>
          <p className="font-display text-xl font-bold text-success-foreground">
            ¿Querés algo que no está en el catálogo?
          </p>
          <p className="text-sm text-success-foreground/90">
            Tortas temáticas, mesas dulces y pedidos grandes se arman a medida.
          </p>
        </div>
        <a
          href={`https://wa.me/${brand.contact.whatsapp}?text=${encodeURIComponent("Hola! Quería consultar por un pedido especial.")}`}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ variant: "success" })}
        >
          Consultar por WhatsApp
        </a>
      </div>
    </div>
  );
}

/** Fila de chips: en el celular se desliza de costado en vez de apilarse. */
function FilaFiltros({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-20 shrink-0 text-xs font-extrabold text-muted-foreground">{titulo}</span>
      <div className="-my-1 flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 md:flex-wrap">
        {children}
      </div>
    </div>
  );
}

function Interruptor({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 font-bold">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span className="relative h-6 w-10 rounded-full bg-input transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-card after:shadow after:transition-transform peer-checked:bg-success peer-checked:after:translate-x-4 peer-focus-visible:ring-4 peer-focus-visible:ring-ring/30" />
      {label}
    </label>
  );
}

function chip(active: boolean, suave = false) {
  const base =
    "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] px-3.5 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30";
  if (!active) return `${base} border-input bg-card text-foreground hover:border-foreground`;
  return suave
    ? `${base} border-primary/40 bg-secondary text-secondary-foreground`
    : `${base} border-foreground bg-foreground text-background`;
}
