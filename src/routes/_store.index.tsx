import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Check, MessageCircle, Star } from "lucide-react";
import { catalogoService } from "@/lib/services/products";
import { categoryService } from "@/lib/services/catalog";
import { ProductCard } from "@/components/store/product-card";
import { buttonVariants } from "@/components/ui/button";
import { cloudinaryUrl } from "@/lib/cloudinary";
import { estadoProducto } from "@/lib/estados";
import { CatLoader } from "@/components/cat-loader";
import { brand, content, seoMeta } from "@/config";

export const Route = createFileRoute("/_store/")({
  head: () => ({ meta: seoMeta("home", true) }),
  component: HomePage,
});

const testimonios = [
  {
    nombre: "Cami R.",
    texto:
      "Pedí una tableta con dedicatoria para mi novio y llegó impecable. ¡El mejor emprendimiento de Rosario!",
  },
  {
    nombre: "Nacho P.",
    texto:
      "El combo de cumpleaños fue el centro de la mesa. Se nota la dedicación.",
  },
  {
    nombre: "Flor M.",
    texto:
      "Atención hermosa y entrega puntual. Ya es mi lugar fijo para regalos dulces.",
  },
];

const pasos = [
  {
    t: "Armá tu pedido",
    d: "Elegí productos y cantidades. Si querés, sumá una dedicatoria.",
  },
  {
    t: "Elegí día y lugar",
    d: "Marcás la fecha de entrega y la dirección en el mapa.",
  },
  {
    t: "Confirmamos por WhatsApp",
    d: "Te escribimos para cerrar horario y seña. Te avisamos antes de la entrega.",
  },
];

function HomePage() {
  // "Los más pedidos": los primeros 8 con stock.
  const { data: destacadosPag, isLoading } = useQuery({
    queryKey: ["catalogo", "destacados"],
    queryFn: () => catalogoService.page({ pageSize: 8, disponible: "true", sort: "disponibles" }),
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

  const destacados = destacadosPag?.items ?? [];

  // Cada categoría con la foto de su primer producto y cuántos tiene.
  const conProductos = (categorias ?? []).filter(
    (c) => (conteos?.categorias.find((x) => x.CatID === c.CatID)?.cantidad ?? 0) > 0,
  );
  const portadas = useQueries({
    queries: conProductos.map((c) => ({
      queryKey: ["catalogo", "portada", c.CatID],
      queryFn: () => catalogoService.page({ catId: c.CatID, pageSize: 1, sort: "disponibles" }),
      staleTime: 5 * 60_000,
    })),
  });
  const tarjetasCategoria = conProductos.map((c, i) => {
    const primero = portadas[i]?.data?.items[0];
    return {
      ...c,
      cantidad: conteos?.categorias.find((x) => x.CatID === c.CatID)?.cantidad ?? 0,
      img:
        primero && (primero.ProdImg || primero.ProdImgPublicId)
          ? cloudinaryUrl(primero.ProdImgPublicId, primero.ProdImg, "card", brand.assets.logo)
          : brand.assets.logo,
    };
  });

  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="bg-secondary">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-[5fr_6fr] md:py-16">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="flex flex-col gap-5"
          >
            <span className="inline-flex w-fit items-center rounded-full bg-card px-3.5 py-1.5 text-sm font-bold text-secondary-foreground">
              {content.home.badge}
            </span>
            <h1 className="font-display text-5xl font-extrabold leading-[1.02] tracking-tight text-balance md:text-6xl">
              {content.home.headline} {content.home.headlineAccent}
            </h1>
            <p className="max-w-md text-lg leading-relaxed text-foreground/75">
              {content.home.subheadline}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/catalogo" search={{}} className={buttonVariants({ size: "lg" })}>
                {content.home.ctaPrimary}
              </Link>
              <Link
                to="/catalogo"
                search={{ combo: true }}
                className={buttonVariants({ size: "lg", variant: "outline" })}
              >
                {content.home.ctaSecondary}
              </Link>
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-foreground/75">
              <li className="flex items-center gap-1.5"><Check className="size-4 text-success" />Pedidos por encargo</li>
              <li className="flex items-center gap-1.5"><Check className="size-4 text-success" />Dedicatoria personalizada</li>
              <li className="flex items-center gap-1.5"><Check className="size-4 text-success" />Precio por mayor</li>
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.05 }}
            className="relative"
          >
            <img
              src={brand.assets.hero}
              alt={content.home.heroAlt}
              className="aspect-[5/4] w-full rounded-[32px] object-cover shadow-kawaii-lg"
            />
            <div className="absolute -bottom-5 left-4 flex items-center gap-3 rounded-[20px] bg-card px-4 py-3 shadow-kawaii-lg md:-left-6 md:bottom-6">
              <span className="grid size-10 place-items-center rounded-xl bg-success/15 text-success-foreground">
                <MessageCircle className="size-5" />
              </span>
              <div>
                <p className="text-[15px] font-extrabold">Te escribimos por WhatsApp</p>
                <p className="text-sm text-muted-foreground">para confirmar día, hora y seña</p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Categorías */}
      {tarjetasCategoria.length ? (
        <section className="mx-auto w-full max-w-6xl px-4 pt-16">
          <h2 className="font-display text-3xl font-extrabold tracking-tight">
            {content.home.categoriesTitle}
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tarjetasCategoria.map((c) => (
              <Link
                key={c.CatID}
                to="/catalogo"
                search={{ cat: c.CatID }}
                className="group relative block h-44 overflow-hidden rounded-[24px] md:h-52"
              >
                <img
                  src={c.img}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-foreground/80 to-transparent px-5 pb-4 pt-12 text-background">
                  <span className="block font-display text-3xl font-extrabold leading-none">
                    {c.CatDescripcion}
                  </span>
                  <span className="text-sm">
                    {c.cantidad} {c.cantidad === 1 ? "producto" : "productos"}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Más pedidos */}
      <section className="mx-auto w-full max-w-6xl px-4 pt-16">
        <div className="mb-5 flex items-end justify-between gap-4">
          <h2 className="font-display text-3xl font-extrabold tracking-tight">
            Los más pedidos
          </h2>
          <Link
            to="/catalogo"
            search={{}}
            className="text-sm font-extrabold text-primary hover:underline"
          >
            Ver todo el catálogo →
          </Link>
        </div>
        {isLoading ? (
          <div className="grid place-items-center py-16">
            <CatLoader label="Horneando el catálogo..." />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4">
            {destacados.map((p, i) => (
              <ProductCard key={p.ProdID} producto={p} index={i} />
            ))}
          </div>
        )}
      </section>

      {/* Cómo pedir */}
      <section className="mx-auto w-full max-w-6xl px-4 pt-16">
        <div className="grid gap-8 rounded-[32px] bg-card p-6 shadow-[0_0_0_1.5px_var(--color-border)] md:grid-cols-[1fr_3fr] md:items-center md:p-10">
          <div>
            <h2 className="font-display text-3xl font-extrabold tracking-tight">Cómo pedir</h2>
            <p className="mt-2 text-muted-foreground">
              No se paga en la web: coordinamos todo con vos.
            </p>
          </div>
          <ol className="grid gap-4 sm:grid-cols-3">
            {pasos.map((paso, i) => (
              <li key={paso.t} className="rounded-[20px] bg-background p-5">
                <span className="grid size-9 place-items-center rounded-full bg-foreground font-display text-lg font-extrabold text-background">
                  {i + 1}
                </span>
                <p className="mt-3 font-display text-xl font-bold leading-tight">{paso.t}</p>
                <p className="mt-1 text-sm leading-relaxed text-foreground/75">{paso.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Testimonios */}
      <section className="mx-auto w-full max-w-6xl px-4 py-16">
        <h2 className="mb-5 font-display text-3xl font-extrabold tracking-tight">
          Lo que dicen nuestros clientes
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          {testimonios.map((t) => (
            <figure
              key={t.nombre}
              className="flex h-full flex-col gap-3 rounded-[24px] bg-card p-6 shadow-[0_0_0_1.5px_var(--color-border)]"
            >
              <div className="flex gap-0.5 text-primary" aria-label="5 de 5">
                {Array.from({ length: 5 }).map((_, s) => (
                  <Star key={s} className="size-4 fill-current" />
                ))}
              </div>
              <blockquote className="flex-1 leading-relaxed">“{t.texto}”</blockquote>
              <figcaption className="font-extrabold">{t.nombre}</figcaption>
            </figure>
          ))}
        </div>
      </section>
    </div>
  );
}
