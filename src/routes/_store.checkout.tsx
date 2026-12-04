import * as React from "react";
import { ClientOnly, createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { CheckCircle2, PartyPopper } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { useAuth } from "@/context/auth-context";
import { orderService } from "@/lib/services/orders";
import { clientService } from "@/lib/services/clients";
import { formatCurrency } from "@/lib/format";
import { buildOrderMessage, whatsappUrl } from "@/lib/whatsapp";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, InlineAlert, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { useFormErrors, reglas } from "@/hooks/use-form-errors";
import { EmptyState } from "@/components/cat-loader";
import { brand, seoMeta } from "@/config";
import { mapsService } from "@/lib/services/maps";
import type { CartItem, Pedido, Producto } from "@/lib/types";
import { tieneCoordenadas, ubicacionVacia, type Ubicacion } from "@/lib/maps";

const LocationPicker = React.lazy(
  () => import("@/components/store/location-picker"),
);

function MapaSkeleton() {
  return (
    <div className="h-72 w-full animate-pulse rounded-2xl border-2 border-border bg-muted" />
  );
}

/**
 * Usa los precios unitarios que guardó el servidor para armar el mensaje de
 * WhatsApp; si la respuesta no trae renglones, cae a los del carrito.
 */
function renglonesDelPedido(pedido: Pedido, carrito: CartItem[]): CartItem[] {
  const renglones = pedido.renglones ?? [];
  if (!renglones.length) return carrito;
  return renglones.map((r, i) => {
    const delCarrito = carrito.find((c) => c.producto.ProdID === r.ProdID);
    const producto = r.producto ?? delCarrito?.producto;
    return {
      lineId: `pedido-${r.PedidoID}-${i}`,
      producto: {
        ...(producto ?? ({ ProdID: r.ProdID, ProdNombre: `Producto ${r.ProdID}` } as Producto)),
        ProdPrecio: Number(r.ProdPrecioUnitario),
      },
      cantidad: r.Cantidad,
      textoPersonalizado: r.TextoPersonalizado ?? null,
    };
  });
}

export const Route = createFileRoute("/_store/checkout")({
  head: () => ({ meta: seoMeta("checkout") }),
  component: CheckoutPage,
});

function CheckoutPage() {
  const { items, total, clear } = useCart();
  const { usuario, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [nombre, setNombre] = React.useState(usuario?.nombre ?? "");
  const [telefono, setTelefono] = React.useState(usuario?.telefono ?? "");
  const [ubicacion, setUbicacion] = React.useState<Ubicacion>(ubicacionVacia);
  const [usarGuardada, setUsarGuardada] = React.useState(true);
  const [fecha, setFecha] = React.useState("");
  const [enviando, setEnviando] = React.useState(false);
  const [pedidoId, setPedidoId] = React.useState<number | null>(null);
  const [waLink, setWaLink] = React.useState<string>("");
  const [error, setError] = React.useState("");

  const direccionGuardada = usuario?.direccion?.trim() ?? "";
  const direccionEnvio = usarGuardada && direccionGuardada
    ? direccionGuardada
    : ubicacion.direccion;

  React.useEffect(() => {
    if (usuario?.nombre) setNombre((n) => n || usuario.nombre);
    if (usuario?.telefono) setTelefono((t) => t || usuario.telefono || "");
  }, [usuario]);

  const { formRef, errors, validate, handleError, props } = useFormErrors();
  const manana = React.useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, []);

  const confirmar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const ok = validate({
      nombre: () => reglas.requerido(nombre, "Ingresá tu nombre y apellido."),
      telefono: () =>
        !telefono.trim()
          ? "Ingresá un teléfono para coordinar la entrega."
          : !/^[\d\s+()-]{6,50}$/.test(telefono.trim())
            ? "Sólo números, espacios, + y - (mínimo 6)."
            : null,
      direccion: () =>
        reglas.requerido(direccionEnvio, "Elegí o escribí la dirección de entrega."),
      PedidoFechaEntrega: () =>
        !fecha
          ? "Elegí la fecha de entrega."
          : fecha < manana
            ? "La entrega tiene que ser a partir de mañana."
            : null,
    });
    if (!ok) return;
    setEnviando(true);
    try {
      // Punto exacto: el que marcó en el mapa o, si usa la dirección
      // guardada, se geocodifica una única vez al confirmar.
      let punto: { lat: number | null; lng: number | null; placeId: string | null } = {
        lat: null,
        lng: null,
        placeId: null,
      };
      if (!usarGuardada && tieneCoordenadas(ubicacion)) {
        punto = {
          lat: ubicacion.lat,
          lng: ubicacion.lng,
          placeId: ubicacion.placeId,
        };
      } else {
        const geo = await mapsService
          .geocodificar(direccionEnvio.trim())
          .catch(() => null);
        if (geo) {
          punto = { lat: geo.lat, lng: geo.lng, placeId: geo.placeId };
        }
      }

      let clienteId = usuario?.clienteId;
      if (!clienteId) {
        const cliente = await clientService.create({
          ClienteNombre: nombre,
          ClienteTelefono: telefono,
          ClienteDireccion: direccionEnvio,
          ClienteLat: punto.lat,
          ClienteLng: punto.lng,
          ClientePlaceID: punto.placeId,
        });
        clienteId = cliente.ClienteID;
      } else {
        // Si eligió enviar a otra dirección, no se pisa la del perfil.
        await clientService.update(clienteId, {
          ClienteNombre: nombre,
          ClienteTelefono: telefono,
          ClienteDireccion: direccionGuardada || direccionEnvio,
          ...(direccionGuardada
            ? {}
            : {
                ClienteLat: punto.lat,
                ClienteLng: punto.lng,
                ClientePlaceID: punto.placeId,
              }),
        });
      }
      const pedido = await orderService.checkout({
        ClienteID: clienteId,
        PedidoFechaEntrega: fecha,
        items,
        PedidoDireccion: direccionEnvio.trim(),
        PedidoLat: punto.lat,
        PedidoLng: punto.lng,
        PedidoPlaceID: punto.placeId,
        PedidoReferencias: ubicacion.referencias,
      });
      // Los recordatorios de Google Calendar los crea el backend al guardar.
      const mensaje = buildOrderMessage({
        pedidoId: pedido.PedidoID,
        cliente: nombre.trim(),
        direccion: direccionEnvio.trim(),
        fechaEntrega: fecha,
        // Renglones y total tal como los guardó el servidor (precios de la base).
        items: renglonesDelPedido(pedido, items),
        total: Number(pedido.PedidoMontoTotal ?? total),
        lat: punto.lat,
        lng: punto.lng,
        referencias: ubicacion.referencias,
      });
      const link = whatsappUrl(mensaje);
      setPedidoId(pedido.PedidoID);
      setWaLink(link);
      clear();
      toast("¡Pedido confirmado! Abriendo WhatsApp...", "success");
      window.open(link, "_blank", "noopener,noreferrer");
    } catch (err) {
      const apiError = handleError(err, {
        ClienteNombre: "nombre",
        ClienteTelefono: "telefono",
        ClienteDireccion: "direccion",
        PedidoDireccion: "direccion",
      });
      if (!apiError.field) setError(apiError.message);
    } finally {
      setEnviando(false);
    }
  };

  if (pedidoId) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <motion.div
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 15 }}
          className="flex flex-col items-center gap-4"
        >
          <span className="grid size-20 place-items-center rounded-full bg-success/20 text-success-foreground">
            <CheckCircle2 className="size-10" />
          </span>
          <h1 className="font-display text-3xl font-extrabold">
            ¡Pedido #{pedidoId} confirmado!
          </h1>
          <p className="text-muted-foreground">
            Te enviamos el detalle por WhatsApp para coordinar la entrega.
            ¡Gracias por elegir {brand.name}!{" "}
            <PartyPopper className="inline size-4" />
          </p>
          {waLink ? (
            <a href={waLink} target="_blank" rel="noopener noreferrer">
              <Button size="lg">Enviar pedido por WhatsApp</Button>
            </a>
          ) : null}
          <div className="flex flex-wrap justify-center gap-3">
            {isAuthenticated ? (
              <Link to="/pedidos">
                <Button>Ver mis pedidos</Button>
              </Link>
            ) : null}
            <Link to="/catalogo" search={{}}>
              <Button variant="secondary">Seguir comprando</Button>
            </Link>
          </div>
        </motion.div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20">
        <EmptyState
          title="No hay nada para pagar"
          description="Agregá algún dulce antes de ir al checkout."
        >
          <Link to="/catalogo" search={{}}>
            <Button>Ir al catálogo</Button>
          </Link>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="mb-6 font-display text-3xl font-extrabold md:text-4xl">
        Finalizar compra
      </h1>

      <form ref={formRef} onSubmit={confirmar} noValidate className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardContent className="flex flex-col gap-4 p-6">
            <h2 className="font-display text-lg font-bold">Datos de entrega</h2>
            <Field label="Nombre y apellido" htmlFor="nombre" required error={errors["nombre"]}>
              <Input
                {...props("nombre")}
                id="nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Sofía Pérez"
              />
            </Field>
            <Field label="Teléfono" htmlFor="tel" required error={errors["telefono"]}>
              <Input
                {...props("telefono")}
                id="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="11 5555 5555"
              />
            </Field>
            <div
              {...props("direccion")}
              tabIndex={-1}
              className={`flex flex-col gap-3 rounded-2xl outline-none ${errors["direccion"] ? "ring-2 ring-destructive/40 p-2" : ""}`}
            >
              <p className="font-display text-sm font-bold">
                Dirección de envío<span className="ml-0.5 text-destructive">*</span>
              </p>
              {direccionGuardada ? (
                <>
                  <label className="flex cursor-pointer items-start gap-2 text-sm">
                    <input
                      type="radio"
                      name="dirModo"
                      className="mt-1"
                      checked={usarGuardada}
                      onChange={() => setUsarGuardada(true)}
                    />
                    <span>
                      Usar mi dirección guardada
                      <span className="block text-muted-foreground">
                        {direccionGuardada}
                      </span>
                    </span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="dirModo"
                      checked={!usarGuardada}
                      onChange={() => setUsarGuardada(false)}
                    />
                    <span>Elegir otra ubicación en el mapa</span>
                  </label>
                </>
              ) : null}
              {!direccionGuardada || !usarGuardada ? (
                <ClientOnly fallback={<MapaSkeleton />}>
                  <React.Suspense fallback={<MapaSkeleton />}>
                    <LocationPicker value={ubicacion} onChange={setUbicacion} />
                  </React.Suspense>
                </ClientOnly>
              ) : null}
              {errors["direccion"] ? (
                <p role="alert" className="text-xs font-semibold text-destructive">
                  {errors["direccion"]}
                </p>
              ) : null}
            </div>
            <Field
              label="Fecha de entrega"
              htmlFor="fecha"
              required
              error={errors["PedidoFechaEntrega"]}
              hint="La entrega puede ser a partir de mañana."
            >
              <Input
                {...props("PedidoFechaEntrega")}
                id="fecha"
                type="date"
                min={manana}
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
              />
            </Field>
            {error ? <InlineAlert variant="danger">{error}</InlineAlert> : null}
          </CardContent>
        </Card>

        <Card className="h-fit lg:sticky lg:top-24">
          <CardContent className="flex flex-col gap-4 p-6">
            <h2 className="font-display text-lg font-bold">Tu pedido</h2>
            <ul className="flex flex-col gap-2 text-sm">
              {items.map((it) => (
                <li key={it.lineId} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {it.cantidad}× {it.producto.ProdNombre}
                  </span>
                  <span className="font-semibold">
                    {formatCurrency(it.producto.ProdPrecio * it.cantidad)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex justify-between border-t-2 border-dashed border-border pt-4">
              <span className="font-display font-bold">Total</span>
              <span className="font-display text-xl font-extrabold text-success-foreground">
                {formatCurrency(total)}
              </span>
            </div>
            <Button type="submit" size="lg" disabled={enviando}>
              {enviando ? "Confirmando..." : "Confirmar pedido"}
            </Button>
            <button
              type="button"
              onClick={() => navigate({ to: "/carrito" })}
              className="font-display text-sm font-bold text-muted-foreground hover:text-primary"
            >
              Volver al carrito
            </button>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
