import { Op, type WhereOptions } from "sequelize";
import { sequelize } from "../config/database.js";
import {
  Cliente,
  Pedido,
  PedidoEstado,
  Producto,
  ProdEstado,
  ProductoPedido,
  Usuario,
} from "../models/index.js";
import { badRequest, conflict, forbidden, notFound } from "../utils/AppError.js";
import { diasAnticipacion, fechaMinimaEntrega, hoyEnZona, reglasEntrega, sumarDias } from "../utils/fechas.js";
import { toJSON } from "../utils/serialize.js";
import {
  parsePagination,
  parseSort,
  paginated,
  type Paginated,
} from "../utils/query.js";
import {
  optionalId,
  optionalString,
  requiredDate,
  requiredId,
  requiredQuantity,
  optionalCoordinate,
  campoInvalido,
} from "../utils/validation.js";
import {
  pedidoEstadoId,
  pedidoEstadoNombre,
  prodEstadoId,
  TRANSICIONES,
  type PedidoEstadoNombre,
} from "../utils/estados.js";
import * as notificacionService from "./notificacion.service.js";
import * as calendarService from "./calendar.service.js";
import {
  assertOwnership,
  clienteDeUsuario,
  type AuthUser,
} from "./cliente.service.js";

const SORTS: Record<string, string | string[]> = {
  fecha: "PedidoFechaEntrega",
  creacion: "createdAt",
  total: "PedidoMontoTotal",
  id: "PedidoID",
};

const includes = () => [
  {
    model: Cliente,
    as: "cliente",
    // Nunca el hash de la contraseña ni datos de sesión: sólo lo que se muestra.
    include: [
      {
        model: Usuario,
        as: "usuario",
        attributes: ["UsuarioID", "UsuarioNombre", "UsuarioApellido", "UsuarioEmail"],
      },
    ],
  },
  { model: PedidoEstado, as: "estado" },
  {
    model: ProductoPedido,
    as: "renglones",
    include: [{ model: Producto, as: "producto" }],
  },
];

/**
 * Aplana el cliente del pedido como lo usa el frontend (ClienteNombre,
 * ClienteApellido, ClienteEmail) y saca el usuario anidado.
 */
function pedidoPublico(pedido: unknown): Record<string, unknown> {
  const json = toJSON<Record<string, unknown>>(pedido);
  const cliente = json["cliente"] as Record<string, unknown> | null | undefined;
  if (cliente) {
    const usuario = (cliente["usuario"] ?? {}) as Record<string, unknown>;
    const { usuario: _omit, ...resto } = cliente;
    json["cliente"] = {
      ...resto,
      ClienteNombre: (usuario["UsuarioNombre"] as string | undefined) ?? "",
      ClienteApellido: (usuario["UsuarioApellido"] as string | null | undefined) ?? null,
      ClienteEmail: (usuario["UsuarioEmail"] as string | null | undefined) ?? null,
    };
  }
  return json;
}

interface RenglonInput {
  ProdID: number;
  Cantidad: number;
  TextoPersonalizado: string | null;
}

function parseRenglones(value: unknown): RenglonInput[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw badRequest("El pedido debe incluir al menos un renglón");
  }
  const items = value.map((raw) => {
    const r = raw as Record<string, unknown>;
    return {
      ProdID: requiredId(r["ProdID"], "ProdID"),
      Cantidad: requiredQuantity(r["Cantidad"], "Cantidad"),
      TextoPersonalizado: optionalString(
        r["TextoPersonalizado"],
        "TextoPersonalizado",
        500
      ),
    };
  });
  const ids = new Set(items.map((i) => i.ProdID));
  if (ids.size !== items.length) {
    throw badRequest("El pedido no puede repetir el mismo producto en dos renglones");
  }
  return items;
}

export const MODALIDADES = ["envio", "retiro"] as const;
export type Modalidad = (typeof MODALIDADES)[number];

function parseModalidad(value: unknown): Modalidad {
  if (value === undefined || value === null || value === "") return "envio";
  if (typeof value === "string" && (MODALIDADES as readonly string[]).includes(value)) {
    return value as Modalidad;
  }
  throw campoInvalido("PedidoModalidad", 'La modalidad tiene que ser "envio" o "retiro"');
}

interface UbicacionInput {
  PedidoModalidad: Modalidad;
  PedidoDireccion: string | null;
  PedidoLat: number | null;
  PedidoLng: number | null;
  PedidoPlaceID: string | null;
  PedidoReferencias: string | null;
}

/**
 * Ubicación de entrega del pedido (dirección formateada + punto exacto que el
 * cliente eligió en el mapa). Todo es opcional: si no viene, se usa la
 * dirección del perfil del cliente.
 */
function parseUbicacion(
  body: Record<string, unknown>,
  cliente?: Cliente | null
): UbicacionInput {
  const modalidad = parseModalidad(body["PedidoModalidad"] ?? body["modalidad"]);
  // Retiro en el local: el pedido no lleva dirección de entrega.
  if (modalidad === "retiro") {
    return {
      PedidoModalidad: "retiro",
      PedidoDireccion: null,
      PedidoLat: null,
      PedidoLng: null,
      PedidoPlaceID: null,
      PedidoReferencias: null,
    };
  }
  const direccion =
    optionalString(body["PedidoDireccion"] ?? body["direccion"], "PedidoDireccion", 300) ??
    (cliente ? cliente.ClienteDireccion || null : null);
  const lat = optionalCoordinate(body["PedidoLat"] ?? body["lat"], "PedidoLat", 90);
  const lng = optionalCoordinate(body["PedidoLng"] ?? body["lng"], "PedidoLng", 180);
  return {
    PedidoModalidad: "envio",
    PedidoDireccion: direccion,
    PedidoLat: lat !== null && lng !== null ? lat : null,
    PedidoLng: lat !== null && lng !== null ? lng : null,
    PedidoPlaceID: optionalString(body["PedidoPlaceID"] ?? body["placeId"], "PedidoPlaceID", 200),
    PedidoReferencias: optionalString(
      body["PedidoReferencias"] ?? body["referencias"],
      "PedidoReferencias",
      500
    ),
  };
}

/**
 * Valida la fecha de entrega. Un cliente necesita la anticipación configurada
 * (por defecto, nada para hoy ni para mañana). Un admin puede cargar pedidos
 * desde hoy, por ejemplo uno tomado por teléfono, pero nunca en el pasado.
 */
function parseFechaEntrega(value: unknown, user?: AuthUser): Date {
  const raw = requiredDate(value, "PedidoFechaEntrega");
  const ymd = raw.slice(0, 10);
  const esAdmin = user?.rol === "admin";
  const minima = esAdmin ? hoyEnZona() : fechaMinimaEntrega();
  if (ymd < minima) {
    const [a, m, d] = minima.split("-");
    throw campoInvalido(
      "PedidoFechaEntrega",
      esAdmin
        ? "La fecha de entrega no puede ser anterior a hoy"
        : `La entrega tiene que ser a partir del ${d}/${m}/${a}: necesitamos ${diasAnticipacion()} días de anticipación`
    );
  }
  return new Date(`${ymd}T00:00:00Z`);
}

/** Reglas de entrega para que el front arme el selector de fechas. */
export function reglasDeEntrega(user: AuthUser | undefined) {
  const reglas = reglasEntrega();
  return user?.rol === "admin" ? { ...reglas, fechaMinima: reglas.hoy } : reglas;
}

async function resolverCliente(
  body: Record<string, unknown>,
  user: AuthUser | undefined
): Promise<Cliente> {
  const idPedido = optionalId(body["ClienteID"], "ClienteID");
  let cliente: Cliente | null = null;

  if (user && user.rol !== "admin") {
    cliente = await clienteDeUsuario(user);
    if (!cliente) {
      throw forbidden("Tu usuario no tiene un cliente asociado");
    }
    if (idPedido && idPedido !== cliente.ClienteID) {
      throw forbidden("No podés crear pedidos para otro cliente");
    }
    return cliente;
  }

  if (!idPedido) throw badRequest('El campo "ClienteID" es obligatorio');
  cliente = await Cliente.findByPk(idPedido);
  if (!cliente) throw notFound("Cliente no encontrado");
  return cliente;
}

/**
 * Crea el pedido y sus renglones dentro de una única transacción.
 * Los precios se toman SIEMPRE de la base de datos, nunca del payload.
 */
export async function createPedido(
  body: Record<string, unknown>,
  user: AuthUser | undefined
) {
  const cliente = await resolverCliente(body, user);
  const fechaEntrega = parseFechaEntrega(body["PedidoFechaEntrega"], user);
  const renglones = parseRenglones(body["renglones"] ?? body["items"]);
  const ubicacion = parseUbicacion(body, cliente);
  const inactivoId = await prodEstadoId("Inactivo");
  const sinStockId = await prodEstadoId("Sin Stock");
  const pendienteId = await pedidoEstadoId("Pendiente");

  const pedidoId = await sequelize.transaction(async (t) => {
    const pedido = await Pedido.create(
      {
        PedidoFechaEntrega: fechaEntrega,
        PedidoEstadoID: pendienteId,
        ClienteID: cliente.ClienteID,
        PedidoMontoTotal: 0,
        ...ubicacion,
      } as never,
      { transaction: t }
    );

    let total = 0;
    for (const item of renglones) {
      const producto = await Producto.findByPk(item.ProdID, { transaction: t });
      if (!producto) throw notFound(`Producto ${item.ProdID} inexistente`);
      if (producto.ProdEstadoID === inactivoId) {
        throw conflict(`El producto "${producto.ProdNombre}" está inactivo`);
      }
      if (producto.ProdEstadoID === sinStockId) {
        throw conflict(`El producto "${producto.ProdNombre}" no tiene stock`);
      }

      const precio = Number(producto.ProdPrecio);
      total += precio * item.Cantidad;

      await ProductoPedido.create(
        {
          PedidoID: pedido.PedidoID,
          ProdID: producto.ProdID,
          Cantidad: item.Cantidad,
          ProdPrecioUnitario: precio,
          // Sólo los productos que lo permiten guardan texto personalizado.
          TextoPersonalizado: producto.PermiteTexto ? item.TextoPersonalizado : null,
        } as never,
        { transaction: t }
      );
    }

    await pedido.update(
      { PedidoMontoTotal: Number(total.toFixed(2)) },
      { transaction: t }
    );
    return pedido.PedidoID;
  });

  // Efectos externos: sólo después del COMMIT.
  const pedido = (await Pedido.findByPk(pedidoId))!;
  await notificacionService.notificarPedidoCreado(pedido, cliente);
  // No demora la respuesta al cliente: el calendario se sincroniza en segundo plano.
  void calendarService.syncRecordatorios(pedido, cliente);

  return getPedido(pedidoId, user);
}

export async function listPedidos(
  query: Record<string, unknown>,
  user: AuthUser | undefined
): Promise<Paginated<unknown>> {
  const page = parsePagination(query);
  const [column, dir] = parseSort(query, SORTS, "creacion");

  const and: WhereOptions[] = [];

  const estadoId = optionalId(query["estadoId"], "estadoId");
  if (estadoId) and.push({ PedidoEstadoID: estadoId });

  const desde = query["desde"] ? requiredDate(query["desde"], "desde") : null;
  const hasta = query["hasta"] ? requiredDate(query["hasta"], "hasta") : null;
  if (desde) and.push({ PedidoFechaEntrega: { [Op.gte]: new Date(`${desde}T00:00:00Z`) } });
  if (hasta) and.push({ PedidoFechaEntrega: { [Op.lte]: new Date(`${hasta}T23:59:59Z`) } });

  if (user && user.rol !== "admin") {
    const propio = await clienteDeUsuario(user);
    if (!propio) return paginated([], 0, page);
    and.push({ ClienteID: propio.ClienteID });
  } else {
    const clienteId = optionalId(query["clienteId"], "clienteId");
    if (clienteId) and.push({ ClienteID: clienteId });
  }

  // Búsqueda: número de pedido, nombre o teléfono del cliente.
  const q = optionalString(query["q"], "q", 100)?.trim();
  if (q) {
    const or: WhereOptions[] = [
      { "$cliente.ClienteTelefono$": { [Op.iLike]: `%${q}%` } },
      { "$cliente.usuario.UsuarioNombre$": { [Op.iLike]: `%${q}%` } },
      { "$cliente.usuario.UsuarioApellido$": { [Op.iLike]: `%${q}%` } },
    ];
    const numero = q.replace(/^#/, "");
    if (/^\d{1,9}$/.test(numero)) or.push({ PedidoID: Number(numero) });
    and.push({ [Op.or]: or });
  }

  const where = and.length ? { [Op.and]: and } : {};
  const orden: [string, string][] = [
    [column as string, dir],
    ["PedidoID", dir],
  ];

  // Paso 1: los IDs de la página, sólo con joins 1 a 1. Si se incluyeran los
  // renglones, el LIMIT contaría renglones y las páginas saldrían cortas.
  const { rows: ids, count } = await Pedido.findAndCountAll({
    attributes: ["PedidoID"],
    where,
    include: [
      {
        model: Cliente,
        as: "cliente",
        attributes: [],
        include: [{ model: Usuario, as: "usuario", attributes: [] }],
      },
    ],
    order: orden,
    limit: page.limit,
    offset: page.offset,
    subQuery: false,
    distinct: true,
    col: "PedidoID",
  });
  if (!ids.length) return paginated([], count, page);

  // Paso 2: los pedidos completos de esa página.
  const rows = await Pedido.findAll({
    where: { PedidoID: ids.map((r) => r.PedidoID) },
    include: includes(),
    order: orden,
  });
  return paginated(rows.map(pedidoPublico), count, page);
}

export async function getPedido(id: number, user: AuthUser | undefined) {
  const pedido = await Pedido.findByPk(id, { include: includes() });
  if (!pedido) throw notFound("Pedido no encontrado");
  const cliente = await Cliente.findByPk(pedido.ClienteID, {
    include: [{ model: Usuario, as: "usuario" }],
  });
  if (cliente) assertOwnership(user, cliente);
  return pedidoPublico(pedido);
}

/** Cambio de estado validando las transiciones permitidas. */
export async function cambiarEstado(
  id: number,
  body: Record<string, unknown>,
  user: AuthUser | undefined
) {
  const nuevoNombre = optionalString(body["estado"], "estado", 50) as
    | PedidoEstadoNombre
    | null;
  const nuevoId = nuevoNombre
    ? await pedidoEstadoId(nuevoNombre)
    : requiredId(body["PedidoEstadoID"], "PedidoEstadoID");

  const pedido = await Pedido.findByPk(id);
  if (!pedido) throw notFound("Pedido no encontrado");

  // Regla 13/14: un cliente sólo puede operar sobre sus propios pedidos.
  const clienteDueno = await Cliente.findByPk(pedido.ClienteID);
  if (clienteDueno) assertOwnership(user, clienteDueno);

  const actual = await pedidoEstadoNombre(pedido.PedidoEstadoID);
  const destino = nuevoNombre ?? (await pedidoEstadoNombre(nuevoId));
  if (!actual || !destino) throw badRequest("Estado de pedido desconocido");
  if (actual === destino) return getPedido(id, user);

  const permitidas = TRANSICIONES[actual] ?? [];
  if (!permitidas.includes(destino)) {
    throw conflict(`Transición no permitida: ${actual} -> ${destino}`);
  }

  // Regla 14: el cliente sólo puede cancelar; sólo el admin puede entregar.
  if (user && user.rol !== "admin" && destino !== "Cancelado") {
    throw forbidden("Sólo un administrador puede marcar un pedido como entregado");
  }

  await sequelize.transaction(async (t) => {
    await pedido.update({ PedidoEstadoID: nuevoId }, { transaction: t });
  });

  const cliente = await Cliente.findByPk(pedido.ClienteID);

  // Regla 7: si canceló el cliente (no el admin), notificar al administrador.
  if (destino === "Cancelado" && user && user.rol !== "admin") {
    await notificacionService.notificarCancelacionPorCliente(pedido, cliente);
  } else {
    await notificacionService.notificarCambioEstado(pedido, cliente, actual, destino);
  }

  if (destino === "Cancelado" || destino === "Entregado") {
    await calendarService.deleteRecordatorios(pedido.PedidoID);
  } else {
    await calendarService.syncRecordatorios(pedido, cliente);
  }

  return getPedido(id, user);
}

/** Reprogramación de la fecha de entrega (sólo pedidos pendientes). */
export async function reprogramarPedido(
  id: number,
  body: Record<string, unknown>,
  user: AuthUser | undefined
) {
  const pedido = await Pedido.findByPk(id);
  if (!pedido) throw notFound("Pedido no encontrado");

  const clienteDueno = await Cliente.findByPk(pedido.ClienteID);
  if (clienteDueno) assertOwnership(user, clienteDueno);

  const actual = await pedidoEstadoNombre(pedido.PedidoEstadoID);
  if (actual !== "Pendiente") {
    throw conflict("Sólo se pueden reprogramar pedidos pendientes");
  }
  const fecha = parseFechaEntrega(body["PedidoFechaEntrega"], user);
  await pedido.update({ PedidoFechaEntrega: fecha });

  const cliente = await Cliente.findByPk(pedido.ClienteID);
  await calendarService.syncRecordatorios(pedido, cliente);
  return getPedido(id, user);
}

/**
 * Modificación del contenido de un pedido (renglones y/o fecha de entrega).
 * Sólo se permite mientras el pedido esté Pendiente, y sólo el dueño (o un
 * admin) puede hacerlo. Todas las reglas de negocio se vuelven a validar
 * (productos existentes, no inactivos, no sin stock, precios desde la BD).
 * Toda la operación corre dentro de una transacción.
 */
export async function updatePedido(
  id: number,
  body: Record<string, unknown>,
  user: AuthUser | undefined
) {
  const pedido = await Pedido.findByPk(id);
  if (!pedido) throw notFound("Pedido no encontrado");

  const clienteDueno = await Cliente.findByPk(pedido.ClienteID);
  if (clienteDueno) assertOwnership(user, clienteDueno);

  const actual = await pedidoEstadoNombre(pedido.PedidoEstadoID);
  if (actual !== "Pendiente") {
    throw conflict("Sólo se pueden modificar pedidos pendientes");
  }

  const fechaEntrega =
    body["PedidoFechaEntrega"] !== undefined
      ? parseFechaEntrega(body["PedidoFechaEntrega"], user)
      : pedido.PedidoFechaEntrega;

  const tieneUbicacion =
    body["PedidoModalidad"] !== undefined ||
    body["PedidoDireccion"] !== undefined ||
    body["PedidoLat"] !== undefined ||
    body["PedidoReferencias"] !== undefined ||
    body["PedidoPlaceID"] !== undefined;
  const ubicacion = tieneUbicacion ? parseUbicacion(body, clienteDueno) : null;

  const renglonesInput = body["renglones"] ?? body["items"];
  const renglones =
    renglonesInput !== undefined ? parseRenglones(renglonesInput) : null;

  const inactivoId = await prodEstadoId("Inactivo");
  const sinStockId = await prodEstadoId("Sin Stock");

  await sequelize.transaction(async (t) => {
    if (renglones) {
      await ProductoPedido.destroy({
        where: { PedidoID: id },
        transaction: t,
      });

      let total = 0;
      for (const item of renglones) {
        const producto = await Producto.findByPk(item.ProdID, {
          transaction: t,
        });
        if (!producto) throw notFound(`Producto ${item.ProdID} inexistente`);
        if (producto.ProdEstadoID === inactivoId) {
          throw conflict(`El producto "${producto.ProdNombre}" está inactivo`);
        }
        if (producto.ProdEstadoID === sinStockId) {
          throw conflict(`El producto "${producto.ProdNombre}" no tiene stock`);
        }

        const precio = Number(producto.ProdPrecio);
        total += precio * item.Cantidad;

        await ProductoPedido.create(
          {
            PedidoID: id,
            ProdID: producto.ProdID,
            Cantidad: item.Cantidad,
            ProdPrecioUnitario: precio,
            // Sólo los productos que lo permiten guardan texto personalizado.
          TextoPersonalizado: producto.PermiteTexto ? item.TextoPersonalizado : null,
          } as never,
          { transaction: t }
        );
      }

      await pedido.update(
        {
          PedidoFechaEntrega: fechaEntrega,
          PedidoMontoTotal: Number(total.toFixed(2)),
          ...(ubicacion ?? {}),
        },
        { transaction: t }
      );
    } else {
      await pedido.update(
        { PedidoFechaEntrega: fechaEntrega, ...(ubicacion ?? {}) },
        { transaction: t }
      );
    }
  });

  // Efectos externos: sólo después del COMMIT, y sincronizando el mismo
  // evento de Calendar (no se crean eventos duplicados).
  const actualizado = (await Pedido.findByPk(id))!;
  await calendarService.syncRecordatorios(actualizado, clienteDueno);

  return getPedido(id, user);
}

/**
 * Eliminación física: sólo pedidos cancelados. El resto se conserva como
 * historial (los renglones se borran en cascada). Operación administrativa.
 */
export async function deletePedido(id: number): Promise<void> {
  const pedido = await Pedido.findByPk(id);
  if (!pedido) throw notFound("Pedido no encontrado");
  const actual = await pedidoEstadoNombre(pedido.PedidoEstadoID);
  if (actual !== "Cancelado") {
    throw conflict("Sólo se pueden eliminar pedidos cancelados");
  }
  await sequelize.transaction(async (t) => {
    await ProductoPedido.destroy({ where: { PedidoID: id }, transaction: t });
    await pedido.destroy({ transaction: t });
  });
  await calendarService.deleteRecordatorios(id);
}

/** Métricas simples para el dashboard admin. */
export async function resumenPedidos() {
  const estados = await PedidoEstado.findAll();
  const conteos = await Promise.all(
    estados.map(async (e) => ({
      estadoId: e.PedidoEstadoID,
      estado: e.PedidoEstadoDescripcion,
      cantidad: await Pedido.count({ where: { PedidoEstadoID: e.PedidoEstadoID } }),
    }))
  );
  const productosActivos = await Producto.count({
    where: { ProdEstadoID: { [Op.ne]: await prodEstadoId("Inactivo") } },
  });

  // Mes en curso y mañana, en la hora del negocio.
  const hoy = hoyEnZona();
  const desdeMes = `${hoy.slice(0, 7)}-01`;
  const [anio, mes] = hoy.split("-").map(Number) as [number, number];
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const hastaMes = `${hoy.slice(0, 7)}-${String(ultimo).padStart(2, "0")}`;
  const cancelado = await pedidoEstadoId("Cancelado");
  const pendiente = await pedidoEstadoId("Pendiente");
  const delMes = {
    PedidoFechaEntrega: {
      [Op.gte]: new Date(`${desdeMes}T00:00:00Z`),
      [Op.lte]: new Date(`${hastaMes}T23:59:59Z`),
    },
    PedidoEstadoID: { [Op.ne]: cancelado },
  };
  const manana = sumarDias(hoy, 1);

  return toJSON({
    pedidosPorEstado: conteos,
    clientes: await Cliente.count(),
    productosActivos,
    estadosProducto: await ProdEstado.count(),
    mes: {
      desde: desdeMes,
      hasta: hastaMes,
      pedidos: await Pedido.count({ where: delMes }),
      ingresos: Number((await Pedido.sum("PedidoMontoTotal", { where: delMes })) ?? 0),
    },
    manana: {
      fecha: manana,
      entregas: await Pedido.count({
        where: {
          PedidoEstadoID: pendiente,
          PedidoFechaEntrega: {
            [Op.gte]: new Date(`${manana}T00:00:00Z`),
            [Op.lte]: new Date(`${manana}T23:59:59Z`),
          },
        },
      }),
    },
  });
}
// ---------------------------------------------------------------------------
// Lista de producción
// ---------------------------------------------------------------------------

interface ProduccionProducto {
  ProdID: number;
  ProdNombre: string;
  EsCombo: boolean;
  cantidad: number;
  pedidos: number[];
  personalizados: Array<{ pedidoId: number; cantidad: number; texto: string }>;
}

function fechaParam(value: unknown, porDefecto: string): string {
  if (value === undefined || value === "") return porDefecto;
  const s = String(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) {
    throw badRequest("Las fechas deben tener formato AAAA-MM-DD");
  }
  return s;
}

/**
 * Cuánto hay que producir de cada producto, por día de entrega, sumando los
 * pedidos pendientes del rango (por defecto: hoy y los próximos 6 días).
 */
export async function produccion(query: Record<string, unknown>) {
  const hoy = new Date().toISOString().slice(0, 10);
  const desde = fechaParam(query["desde"], hoy);
  const masSeis = new Date(`${desde}T00:00:00Z`);
  masSeis.setUTCDate(masSeis.getUTCDate() + 6);
  const hasta = fechaParam(query["hasta"], masSeis.toISOString().slice(0, 10));
  if (hasta < desde) throw badRequest('"hasta" no puede ser anterior a "desde"');

  const fin = new Date(`${hasta}T00:00:00Z`);
  fin.setUTCDate(fin.getUTCDate() + 1);
  if (fin.getTime() - Date.parse(`${desde}T00:00:00Z`) > 62 * 86_400_000) {
    throw badRequest("El rango máximo es de 62 días");
  }

  const pedidos = await Pedido.findAll({
    where: {
      PedidoEstadoID: await pedidoEstadoId("Pendiente"),
      PedidoFechaEntrega: { [Op.gte]: new Date(`${desde}T00:00:00Z`), [Op.lt]: fin },
    },
    include: [
      {
        model: ProductoPedido,
        as: "renglones",
        include: [{ model: Producto, as: "producto" }],
      },
    ],
    order: [["PedidoFechaEntrega", "ASC"]],
  });

  const porDia = new Map<string, { pedidos: Set<number>; productos: Map<number, ProduccionProducto> }>();
  const totales = new Map<number, ProduccionProducto>();

  const sumar = (
    mapa: Map<number, ProduccionProducto>,
    pedidoId: number,
    r: ProductoPedido & { producto?: Producto }
  ) => {
    const actual = mapa.get(r.ProdID) ?? {
      ProdID: r.ProdID,
      ProdNombre: r.producto?.ProdNombre ?? `Producto ${r.ProdID}`,
      EsCombo: !!r.producto?.EsCombo,
      cantidad: 0,
      pedidos: [],
      personalizados: [],
    };
    actual.cantidad += r.Cantidad;
    if (!actual.pedidos.includes(pedidoId)) actual.pedidos.push(pedidoId);
    if (r.TextoPersonalizado) {
      actual.personalizados.push({ pedidoId, cantidad: r.Cantidad, texto: r.TextoPersonalizado });
    }
    mapa.set(r.ProdID, actual);
  };

  for (const p of pedidos) {
    const fecha = new Date(p.PedidoFechaEntrega).toISOString().slice(0, 10);
    const dia = porDia.get(fecha) ?? { pedidos: new Set<number>(), productos: new Map() };
    dia.pedidos.add(p.PedidoID);
    const renglones = (p as unknown as { renglones?: Array<ProductoPedido & { producto?: Producto }> })
      .renglones ?? [];
    for (const r of renglones) {
      sumar(dia.productos, p.PedidoID, r);
      sumar(totales, p.PedidoID, r);
    }
    porDia.set(fecha, dia);
  }

  const ordenar = (m: Map<number, ProduccionProducto>) =>
    [...m.values()].sort((a, b) => b.cantidad - a.cantidad || a.ProdNombre.localeCompare(b.ProdNombre));

  return {
    desde,
    hasta,
    dias: [...porDia.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([fecha, d]) => ({ fecha, pedidos: d.pedidos.size, productos: ordenar(d.productos) })),
    totales: ordenar(totales),
  };
}
