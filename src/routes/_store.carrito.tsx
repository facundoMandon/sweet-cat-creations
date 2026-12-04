import { createFileRoute, Link } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import { Minus, Plus, Trash2, ArrowRight, MessageSquare } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { formatCurrency, plural } from "@/lib/format";
import { cloudinaryUrl } from "@/lib/cloudinary";
import { Button, buttonVariants } from "@/components/ui/button";
import { PasosPedido } from "@/components/store/pasos-pedido";
import { EmptyState } from "@/components/cat-loader";
import { seoMeta } from "@/config";

export const Route = createFileRoute("/_store/carrito")({
  head: () => ({ meta: seoMeta("carrito") }),
  component: CarritoPage,
});

function CarritoPage() {
  const { items, total, count, updateQty, removeItem, clear } = useCart();

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20">
        <EmptyState
          title="Tu carrito está vacío"
          description="Todavía no agregaste ningún dulce. ¡El gatito tiene hambre!"
        >
          <Link to="/catalogo" search={{}}>
            <Button size="lg">Ir al catálogo</Button>
          </Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <PasosPedido actual={1} />
        <Link
          to="/catalogo"
          search={{}}
          className="text-sm font-extrabold text-muted-foreground hover:text-primary"
        >
          ← Seguir comprando
        </Link>
      </div>
      <h1 className="mb-6 font-display text-3xl font-extrabold md:text-4xl">
        Tu pedido
      </h1>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <ul className="flex flex-col gap-3">
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <motion.li
                key={item.lineId}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -30 }}
              >
                <div className="rounded-[22px] bg-card shadow-[0_0_0_1.5px_var(--color-border)]">
                  <div className="flex gap-4 p-4">
                    <Link
                      to="/producto/$id"
                      params={{ id: String(item.producto.ProdID) }}
                    >
                      <img
                        src={cloudinaryUrl(item.producto.ProdImgPublicId, item.producto.ProdImg, "card", "/mascot-cat.png")}
                        alt={item.producto.ProdNombre}
                        className="size-24 rounded-2xl object-cover"
                      />
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            to="/producto/$id"
                            params={{ id: String(item.producto.ProdID) }}
                            className="font-display text-lg font-bold leading-tight hover:text-primary"
                          >
                            {item.producto.ProdNombre}
                          </Link>
                          <p className="text-sm text-muted-foreground">
                            {formatCurrency(item.producto.ProdPrecio)} c/u
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label="Eliminar del carrito"
                          onClick={() => removeItem(item.lineId)}
                        >
                          <Trash2 />
                        </Button>
                      </div>

                      {item.textoPersonalizado ? (
                        <p className="flex items-start gap-1.5 self-start rounded-xl bg-secondary px-3 py-1.5 text-xs">
                          <MessageSquare className="mt-0.5 size-3 shrink-0" />
                          Dedicatoria: “{item.textoPersonalizado}”
                        </p>
                      ) : null}

                      <div className="mt-auto flex items-center justify-between gap-3">
                        <div className="flex items-center gap-1 rounded-full bg-background p-1 shadow-[inset_0_0_0_1.5px_var(--color-input)]">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Quitar uno"
                            onClick={() =>
                              updateQty(item.lineId, item.cantidad - 1)
                            }
                          >
                            <Minus />
                          </Button>
                          <span className="w-8 text-center font-display font-bold">
                            {item.cantidad}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Agregar uno"
                            onClick={() =>
                              updateQty(item.lineId, item.cantidad + 1)
                            }
                          >
                            <Plus />
                          </Button>
                        </div>
                        <span className="font-display text-lg font-extrabold">
                          {formatCurrency(
                            item.producto.ProdPrecio * item.cantidad,
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
          <Button variant="ghost" onClick={clear} className="self-start">
            <Trash2 /> Vaciar carrito
          </Button>
        </ul>

        <aside className="flex flex-col gap-4 rounded-[24px] bg-card p-5 shadow-[0_0_0_1.5px_var(--color-border)] sm:p-6 lg:sticky lg:top-24">
          <h2 className="font-display text-xl font-bold">Resumen</h2>
          <div className="flex justify-between gap-3 text-sm">
            <span className="text-muted-foreground">
              {plural(items.length, "producto", "productos")} ·{" "}
              {plural(count, "unidad", "unidades")}
            </span>
            <span className="font-bold">{formatCurrency(total)}</span>
          </div>
          <div className="flex justify-between gap-3 text-sm">
            <span className="text-muted-foreground">Envío</span>
            <span className="font-bold">A coordinar</span>
          </div>
          <div className="flex items-baseline justify-between border-t border-border pt-4">
            <span className="font-display text-lg font-bold">Total estimado</span>
            <span className="font-display text-2xl font-extrabold">
              {formatCurrency(total)}
            </span>
          </div>
          <Link to="/checkout" className={buttonVariants({ size: "lg", className: "w-full" })}>
            Elegir día y lugar de entrega <ArrowRight />
          </Link>
          <p className="text-xs leading-relaxed text-muted-foreground">
            En el próximo paso elegís el día (pedimos unos días de anticipación). No pagás nada en la web:
            confirmamos todo por WhatsApp.
          </p>
        </aside>
      </div>
    </div>
  );
}
