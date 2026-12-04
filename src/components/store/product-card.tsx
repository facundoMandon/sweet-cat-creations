import * as React from "react";
import { Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import type { Producto } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { cloudinaryUrl } from "@/lib/cloudinary";
import { estadoProducto } from "@/lib/estados";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { AddToCartModal } from "@/components/store/add-to-cart-modal";

/**
 * Tarjeta de producto: foto grande con un solo badge encima, nombre,
 * precio (el mayorista se destaca si existe) y un botón + para sumarlo
 * al carrito sin entrar al detalle.
 */
export function ProductCard({
  producto,
  index = 0,
}: {
  producto: Producto;
  index?: number;
}) {
  const [abierto, setAbierto] = React.useState(false);
  const sinStock = estadoProducto(producto) === "sinStock";
  const evento = producto.eventos?.[0];
  const categoria =
    producto.subcategoria?.SubCatDescripcion ?? producto.categoria?.CatDescripcion;

  // Un solo badge sobre la foto: el estado manda, después combo, después evento.
  const badge = sinStock ? (
    <Badge variant="muted">Sin stock</Badge>
  ) : producto.EsCombo ? (
    <Badge variant="dark">Combo</Badge>
  ) : evento ? (
    <Badge variant="outline">{evento.EventoNombre}</Badge>
  ) : null;

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.35, delay: (index % 8) * 0.04 }}
      className="group flex h-full flex-col overflow-hidden rounded-[22px] bg-card shadow-[0_0_0_1.5px_var(--color-border)] transition-shadow hover:shadow-kawaii-lg"
    >
      <Link
        to="/producto/$id"
        params={{ id: String(producto.ProdID) }}
        className="relative block overflow-hidden bg-accent/50"
      >
        <img
          src={cloudinaryUrl(producto.ProdImgPublicId, producto.ProdImg, "card", "/mascot-cat.png")}
          alt={producto.ProdNombre}
          loading="lazy"
          className={cn(
            "aspect-[4/3.4] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]",
            sinStock && "opacity-60 grayscale",
          )}
        />
        {badge ? <div className="absolute left-3 top-3">{badge}</div> : null}
      </Link>
      <div className="flex flex-1 flex-col p-4 pt-3.5">
        {categoria ? (
          <span className="text-xs font-extrabold text-primary">{categoria}</span>
        ) : null}
        <Link
          to="/producto/$id"
          params={{ id: String(producto.ProdID) }}
          className="mt-0.5 font-display text-lg font-bold leading-tight text-balance hover:text-primary"
        >
          {producto.ProdNombre}
        </Link>
        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <PrecioProducto producto={producto} apagado={sinStock} />
          {sinStock ? (
            <Link
              to="/producto/$id"
              params={{ id: String(producto.ProdID) }}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Ver
            </Link>
          ) : (
            <Button
              size="icon"
              aria-label={`Agregar ${producto.ProdNombre} al carrito`}
              onClick={() => setAbierto(true)}
            >
              <Plus />
            </Button>
          )}
        </div>
      </div>
      <AddToCartModal
        producto={producto}
        open={abierto}
        onClose={() => setAbierto(false)}
      />
    </motion.article>
  );
}

/**
 * Precio de la tarjeta. Si el producto tiene precio mayorista, ése es el que
 * se destaca y el minorista queda debajo; si no, se muestra el precio único.
 */
export function PrecioProducto({
  producto,
  apagado = false,
}: {
  producto: Producto;
  apagado?: boolean;
}) {
  const color = apagado ? "text-muted-foreground" : "text-foreground";
  if (producto.ProdPrecioMayorista == null) {
    return (
      <div className="flex flex-col leading-tight">
        <span className={cn("font-display text-2xl font-extrabold", color)}>
          {formatCurrency(producto.ProdPrecio)}
        </span>
        <span className="text-xs text-muted-foreground">
          {apagado ? "Vuelve pronto" : "Precio único"}
        </span>
      </div>
    );
  }
  return (
    <div className="flex flex-col leading-tight">
      <span className="text-xs font-extrabold text-secondary-foreground">Por mayor</span>
      <span className={cn("font-display text-2xl font-extrabold", color)}>
        {formatCurrency(producto.ProdPrecioMayorista)}
      </span>
      <span className="text-xs text-muted-foreground">
        Minorista {formatCurrency(producto.ProdPrecio)}
      </span>
    </div>
  );
}
