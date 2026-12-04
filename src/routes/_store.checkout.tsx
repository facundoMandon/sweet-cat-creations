import * as React from "react";
import { ClientOnly, createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, MapPin, MessageCircle, Store, Truck } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { useAuth } from "@/context/auth-context";
import { orderService } from "@/lib/services/orders";
import { clientService } from "@/lib/services/clients";
import { formatCurrency, formatDiaLargo, plural, toYmd } from "@/lib/format";
import { cloudinaryUrl } from "@/lib/cloudinary";
import { buildOrderMessage, whatsappUrl } from "@/lib/whatsapp";
import { Button, buttonVariants } from "@/components/ui/button";
import { PasosPedido } from "@/components/store/pasos-pedido";
import { SelectorFechaEntrega } from "@/components/store/selector-fecha-entrega";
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
    <div className="h-72 w-full animate-pulse rounded-2xl border-[1.5px] border-border bg-muted" />
  );
}

/** Anticipación por defecto si el servidor no responde (la valida igual al guardar). */
const DIAS_ANTICIPACION_DEFECTO = 2;

function reglasLocales() {
  const hoy = new Date();
  const min = new Date(hoy);
  min.setDate(min.getDate() + DIAS_ANTICIPACION_DEFECTO);
  return {
    diasAnticipacion: DIAS_ANTICIPACION_DEFECTO,
    hoy: toYmd(hoy),
    fechaMinima: toYmd(min),
  };
}

function Panel({
  titulo,
  children,
  extra,
}: {
  titulo: string;
  children: React.ReactNode;
  extra?: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-[24px] bg-card p-5 shadow-[0_0_0_1.5px_var(--color-border)] sm:p-7">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-xl font-bold">{titulo}</h2>
        {extra}
      </div>
      {children}
    </section>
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
  const [modalidad, setModalidad] = React.useState<"envio" | "retiro">("envio");
  const retira = modalidad === "retiro";
  const retiro = brand.contact.pickup;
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

  const { formRef, errors, validate, handleError, props, clear: limpiarError } = useFormErrors();

  // Regla de anticipación del servidor (2 días por defecto: nada para hoy ni mañana).
  const { data: reglasServidor } = useQuery({
    queryKey: ["reglasEntrega", usuario?.rol ?? "visitante"],
    queryFn: orderService.reglas,
    enabled: isAuthenticated,
    retry: false,
    staleTime: 5 * 60_000,
  });
  const reglasEntrega = reglasServidor ?? reglasLocales();
  const elegirFecha = React.useCallback(
    (ymd: string) => {
      setFecha(ymd);
      limpiarError("PedidoFechaEntrega");
    },
    [limpiarError],
  );
  const unidades = items.reduce((n, it) => n + it.cantidad, 0);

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
        retira ? null : reglas.requerido(direccionEnvio, "Elegí o escribí la dirección de entrega."),
      PedidoFechaEntrega: () =>
        !fecha
          ? "Elegí el día de entrega."
          : fecha < reglasEntrega.fechaMinima
            ? `La entrega tiene que ser a partir del ${formatDiaLargo(reglasEntrega.fechaMinima)}.`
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
      if (retira) {
        // Retira en el local: no hace falta ubicar nada.
      } else if (!usarGuardada && tieneCoordenadas(ubicacion)) {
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
          ...(retira
            ? {}
            : {
                ClienteDireccion: direccionEnvio,
                ClienteLat: punto.lat,
                ClienteLng: punto.lng,
                ClientePlaceID: punto.placeId,
              }),
        });
        clienteId = cliente.ClienteID;
      } else {
        // Si eligió enviar a otra dirección, no se pisa la del perfil.
        await clientService.update(clienteId, {
          ClienteNombre: nombre,
          ClienteTelefono: telefono,
          ...(retira && !direccionGuardada ? {} : { ClienteDireccion: direccionGuardada || direccionEnvio }),
          ...(direccionGuardada || retira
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
        PedidoModalidad: modalidad,
        ...(retira
          ? {}
          : {
              PedidoDireccion: direccionEnvio.trim(),
              PedidoLat: punto.lat,
              PedidoLng: punto.lng,
              PedidoPlaceID: punto.placeId,
              PedidoReferencias: ubicacion.referencias,
            }),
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
        modalidad,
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
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-16 text-center">
        <PasosPedido actual={3} />
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 18 }}
          className="mt-10 flex flex-col items-center gap-4"
        >
          <span className="grid size-20 place-items-center rounded-full bg-success/15 text-success">
            <CheckCircle2 className="size-10" />
          </span>
          <h1 className="font-display text-3xl font-extrabold">
            ¡Pedido #{pedidoId} guardado!
          </h1>
          <p className="text-muted-foreground">
            Se abrió WhatsApp con el detalle. Si no lo ves, tocá el botón para
            enviarlo y coordinamos la seña y el horario. ¡Gracias por elegir{" "}
            {brand.name}!
          </p>
          {waLink ? (
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "success", size: "lg" })}
            >
              <MessageCircle /> Enviar pedido por WhatsApp
            </a>
          ) : null}
          <div className="flex flex-wrap justify-center gap-3">
            {isAuthenticated ? (
              <Link to="/pedidos" className={buttonVariants({ variant: "outline" })}>
                Ver mis pedidos
              </Link>
            ) : null}
            <Link to="/catalogo" search={{}} className={buttonVariants({ variant: "ghost" })}>
              Seguir comprando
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
    <div className="mx-auto w-full max-w-6xl px-4 py-8 md:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <PasosPedido actual={2} />
        <Link
          to="/carrito"
          className="inline-flex items-center gap-1.5 text-sm font-extrabold text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="size-4" /> Volver al carrito
        </Link>
      </div>
      <h1 className="mb-6 font-display text-3xl font-extrabold md:text-4xl">
        Entrega
      </h1>

      <form
        ref={formRef}
        onSubmit={confirmar}
        noValidate
        className="grid items-start gap-6 lg:grid-cols-[1fr_360px]"
      >
        <div className="flex flex-col gap-6">
          <Panel titulo={retira ? "¿Cuándo lo retirás?" : "¿Cuándo lo entregamos?"}>
            <div {...props("PedidoFechaEntrega")} tabIndex={-1} className="outline-none">
              <SelectorFechaEntrega
                value={fecha}
                onChange={elegirFecha}
                fechaMinima={reglasEntrega.fechaMinima}
                hoy={reglasEntrega.hoy}
                invalid={Boolean(errors["PedidoFechaEntrega"])}
                describedBy="fecha-ayuda"
              />
            </div>
            {errors["PedidoFechaEntrega"] ? (
              <p role="alert" className="text-sm font-bold text-destructive">
                {errors["PedidoFechaEntrega"]}
              </p>
            ) : null}
            <p id="fecha-ayuda" className="text-sm text-muted-foreground">
              {reglasEntrega.diasAnticipacion > 0 ? (
                <>
                  Pedimos {plural(reglasEntrega.diasAnticipacion, "día", "días")} de
                  anticipación para prepararlo con tiempo: la primera fecha
                  disponible es el{" "}
                  <strong className="text-foreground">
                    {formatDiaLargo(reglasEntrega.fechaMinima)}
                  </strong>
                  .
                </>
              ) : (
                "Como administrador podés cargar entregas desde hoy."
              )}{" "}
              El horario lo coordinamos por WhatsApp.
            </p>
          </Panel>

          <Panel titulo="¿Cómo lo recibís?">
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Modalidad de entrega">
              <OpcionDireccion
                activo={!retira}
                onClick={() => setModalidad("envio")}
                titulo="Envío a domicilio"
                detalle="Te lo llevamos. El costo se coordina por WhatsApp."
                icono="envio"
              />
              <OpcionDireccion
                activo={retira}
                onClick={() => {
                  setModalidad("retiro");
                  limpiarError("direccion");
                }}
                titulo="Retiro en el local"
                detalle={retiro?.address || "Sin costo de envío."}
                icono="retiro"
              />
            </div>
            {retira ? (
              <p className="rounded-2xl bg-secondary px-4 py-3 text-sm">
                {retiro?.address ? (
                  <>
                    Lo retirás en <strong>{retiro.address}</strong>
                    {retiro.hours ? <>, {retiro.hours}</> : null}. El horario exacto lo
                    confirmamos por WhatsApp.
                  </>
                ) : (
                  <>Te pasamos la dirección y el horario de retiro por WhatsApp al confirmar.</>
                )}
              </p>
            ) : null}
            {retira ? null : (
            <div
              {...props("direccion")}
              tabIndex={-1}
              className={`flex flex-col gap-3 rounded-2xl outline-none ${errors["direccion"] ? "p-2 ring-2 ring-destructive/40" : ""}`}
            >
              {direccionGuardada ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <OpcionDireccion
                    activo={usarGuardada}
                    onClick={() => setUsarGuardada(true)}
                    titulo="Mi dirección guardada"
                    detalle={direccionGuardada}
                  />
                  <OpcionDireccion
                    activo={!usarGuardada}
                    onClick={() => setUsarGuardada(false)}
                    titulo="Otra ubicación"
                    detalle="La marcás en el mapa"
                  />
                </div>
              ) : null}
              {!direccionGuardada || !usarGuardada ? (
                <ClientOnly fallback={<MapaSkeleton />}>
                  <React.Suspense fallback={<MapaSkeleton />}>
                    <LocationPicker value={ubicacion} onChange={setUbicacion} />
                  </React.Suspense>
                </ClientOnly>
              ) : null}
              {errors["direccion"] ? (
                <p role="alert" className="text-sm font-bold text-destructive">
                  {errors["direccion"]}
                </p>
              ) : null}
            </div>
            )}
          </Panel>

          <Panel titulo="Tus datos">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nombre y apellido" htmlFor="nombre" required error={errors["nombre"]}>
                <Input
                  {...props("nombre")}
                  id="nombre"
                  autoComplete="name"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Sofía Pérez"
                />
              </Field>
              <Field label="Teléfono" htmlFor="tel" required error={errors["telefono"]}>
                <Input
                  {...props("telefono")}
                  id="tel"
                  type="tel"
                  autoComplete="tel"
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="341 555 5555"
                />
              </Field>
            </div>
            {error ? <InlineAlert variant="danger">{error}</InlineAlert> : null}
          </Panel>
        </div>

        <aside className="flex flex-col gap-4 rounded-[24px] bg-card p-5 shadow-[0_0_0_1.5px_var(--color-border)] sm:p-6 lg:sticky lg:top-24">
          <h2 className="font-display text-xl font-bold">Resumen</h2>
          <ul className="flex flex-col gap-3">
            {items.map((it) => (
              <li key={it.lineId} className="flex items-center gap-3 text-sm">
                <img
                  src={cloudinaryUrl(it.producto.ProdImgPublicId, it.producto.ProdImg, "thumb", "/mascot-cat.png")}
                  alt=""
                  className="size-11 shrink-0 rounded-xl object-cover"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{it.producto.ProdNombre}</span>
                  <span className="text-xs text-muted-foreground">
                    {it.cantidad} × {formatCurrency(it.producto.ProdPrecio)}
                  </span>
                </span>
                <span className="font-extrabold">
                  {formatCurrency(it.producto.ProdPrecio * it.cantidad)}
                </span>
              </li>
            ))}
          </ul>
          <dl className="flex flex-col gap-2 border-t border-dashed border-border pt-4 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">
                {plural(items.length, "producto", "productos")} ·{" "}
                {plural(unidades, "unidad", "unidades")}
              </dt>
              <dd className="font-bold">{formatCurrency(total)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{retira ? "Retirás" : "Entrega"}</dt>
              <dd className={`text-right font-bold first-letter:uppercase ${fecha ? "" : "text-muted-foreground"}`}>
                {fecha ? formatDiaLargo(fecha) : "Elegí un día"}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{retira ? "Retiro" : "Envío"}</dt>
              <dd className="font-bold">{retira ? "En el local, sin costo" : "A coordinar"}</dd>
            </div>
          </dl>
          <div className="flex items-baseline justify-between border-t border-border pt-4">
            <span className="font-display text-lg font-bold">Total estimado</span>
            <span className="font-display text-2xl font-extrabold">{formatCurrency(total)}</span>
          </div>
          <Button type="submit" variant="success" size="lg" disabled={enviando} className="w-full">
            <MessageCircle />
            {enviando ? "Guardando pedido..." : "Confirmar y enviar por WhatsApp"}
          </Button>
          <p className="text-xs leading-relaxed text-muted-foreground">
            No pagás nada ahora. Guardamos tu pedido, se abre WhatsApp con el
            detalle y ahí coordinamos la seña. Te recordamos la entrega una
            semana y un día antes.
          </p>
        </aside>
      </form>
    </div>
  );
}

function OpcionDireccion({
  activo,
  onClick,
  titulo,
  detalle,
  icono = "mapa",
}: {
  activo: boolean;
  onClick: () => void;
  titulo: string;
  detalle: string;
  icono?: "mapa" | "envio" | "retiro";
}) {
  const Icono = icono === "envio" ? Truck : icono === "retiro" ? Store : MapPin;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={activo}
      onClick={onClick}
      className={`flex items-start gap-3 rounded-2xl p-4 text-left transition ${
        activo
          ? "bg-secondary shadow-[inset_0_0_0_2px_var(--color-foreground)]"
          : "bg-card shadow-[inset_0_0_0_1.5px_var(--color-input)] hover:shadow-[inset_0_0_0_1.5px_var(--color-foreground)]"
      }`}
    >
      <Icono className={`mt-0.5 size-4 shrink-0 ${activo ? "text-primary" : "text-muted-foreground"}`} />
      <span className="min-w-0">
        <span className="block text-sm font-extrabold">{titulo}</span>
        <span className="block line-clamp-2 text-sm text-muted-foreground">{detalle}</span>
      </span>
    </button>
  );
}
