import { Op, type FindOptions, type WhereOptions } from "sequelize";
import {
  Producto,
  SubCategoria,
  Categoria,
  ProdEstado,
  Evento,
  ProductoPedido,
  Pedido,
} from "../models/index.js";
import { badRequest, conflict, notFound } from "../utils/AppError.js";
import { sequelize } from "../config/database.js";
import { AjustePrecio, type AjusteDetalle } from "../models/AjustePrecio.js";
import {
  parsePagination,
  parseSort,
  paginated,
  type Paginated,
} from "../utils/query.js";
import { toJSON } from "../utils/serialize.js";
import {
  estadosVisiblesCatalogo,
  prodEstadoId,
  pedidoEstadoId,
} from "../utils/estados.js";
import {
  optionalBoolean,
  optionalId,
  optionalString,
  requiredBoolean,
  requiredId,
  requiredIdArray,
  requiredPositiveNumber,
  requiredString,
} from "../utils/validation.js";
import { configureCloudinary, cloudinary } from "../config/cloudinary.js";

const SORTS: Record<string, string | string[]> = {
  nombre: "ProdNombre",
  precio: "ProdPrecio",
  fecha: "createdAt",
  id: "ProdID",
};

const includes = () => [
  { model: Categoria, as: "categoria" },
  { model: ProdEstado, as: "estado" },
  { model: Evento, as: "eventos", through: { attributes: [] } },
  {
    model: Producto,
    as: "itemsCombo",
    through: { attributes: [] },
    include: [{ model: ProdEstado, as: "estado" }],
  },
];

interface ProductoJSON extends Record<string, unknown> {
  CatID: number;
  SubCatID: number;
  categoria?: unknown;
}

/**
 * Adjunta la subcategoría a cada producto resolviendo el par (CatID, SubCatID).
 * Sequelize no soporta claves foráneas compuestas en asociaciones, así que la
 * relación se completa acá con una única consulta extra.
 */
async function attachSubcategorias<T>(data: T): Promise<T> {
  const rows = (Array.isArray(data) ? data : [data]) as ProductoJSON[];
  const pares = rows
    .filter((r) => r && r.CatID != null && r.SubCatID != null)
    .map((r) => ({ CatID: r.CatID, SubCatID: r.SubCatID }));
  if (!pares.length) return data;

  const subcats = await SubCategoria.findAll({
    where: { [Op.or]: pares },
    include: [{ model: Categoria, as: "categoria" }],
  });
  const mapa = new Map<string, unknown>();
  for (const s of toJSON<Array<Record<string, unknown>>>(subcats)) {
    mapa.set(`${s["CatID"]}-${s["SubCatID"]}`, s);
  }
  for (const r of rows) {
    r["subcategoria"] = mapa.get(`${r.CatID}-${r.SubCatID}`) ?? null;
  }
  return data;
}

export interface ProductoQuery extends Record<string, unknown> {
  q?: string;
  estadoId?: string;
  catId?: string;
  subCatId?: string;
  eventoId?: string;
  esCombo?: string;
}

/**
 * Listado de productos con filtros, búsqueda, orden y paginación resueltos
 * íntegramente en PostgreSQL.
 * @param soloCatalogo cuando es true excluye los productos Inactivo.
 */
export async function listProductos(
  query: ProductoQuery,
  soloCatalogo: boolean
): Promise<Paginated<unknown>> {
  const page = parsePagination(query);
  const [column, dir] = parseSort(query, SORTS, "nombre");

  const where: WhereOptions = {};
  const and: WhereOptions[] = [];

  const q = optionalString(query.q, "q", 150);
  if (q) and.push({ ProdNombre: { [Op.iLike]: `%${q}%` } });

  const estadoId = optionalId(query.estadoId, "estadoId");
  if (soloCatalogo) {
    const visibles = await estadosVisiblesCatalogo();
    and.push({
      ProdEstadoID: estadoId && visibles.includes(estadoId) ? estadoId : visibles,
    });
  } else if (estadoId) {
    and.push({ ProdEstadoID: estadoId });
  }

  // "Solo con stock" del catálogo.
  if (optionalBoolean(query["disponible"], "disponible")) {
    and.push({ ProdEstadoID: await prodEstadoId("Activo") });
  }

  const catId = optionalId(query.catId, "catId");
  if (catId) and.push({ CatID: catId });

  // El número de subcategoría sólo tiene sentido dentro de una categoría.
  const subCatId = optionalId(query.subCatId, "subCatId");
  if (subCatId) and.push({ SubCatID: subCatId });

  const esCombo = optionalBoolean(query.esCombo, "esCombo");
  if (esCombo !== undefined) and.push({ EsCombo: esCombo });

  if (and.length) Object.assign(where, { [Op.and]: and });

  // "disponibles": primero lo que tiene stock y después por nombre (catálogo).
  const activoId = await prodEstadoId("Activo");
  const orden: FindOptions["order"] =
    query["sort"] === "disponibles"
      ? [
          [sequelize.literal(`CASE WHEN "Producto"."ProdEstadoID" = ${Number(activoId)} THEN 0 ELSE 1 END`), "ASC"],
          ["ProdNombre", "ASC"],
          ["ProdID", "ASC"],
        ]
      : [
          [column as string, dir],
          ["ProdID", dir],
        ];

  // Paso 1: IDs de la página. Los eventos y los ítems de combo son N a N:
  // si entraran acá, el LIMIT contaría filas del join y no productos.
  const eventoId = optionalId(query.eventoId, "eventoId");
  const { rows: ids, count } = await Producto.findAndCountAll({
    attributes: ["ProdID"],
    where,
    include: eventoId
      ? [
          {
            model: Evento,
            as: "eventos",
            attributes: [],
            through: { attributes: [] },
            required: true,
            where: { EventoID: eventoId },
          },
        ]
      : [],
    order: orden,
    limit: page.limit,
    offset: page.offset,
    subQuery: false,
    distinct: true,
    col: "ProdID",
  });
  if (!ids.length) return paginated([], count, page);

  // Paso 2: los productos completos de esa página, en el mismo orden.
  const rows = await Producto.findAll({
    where: { ProdID: ids.map((r) => r.ProdID) },
    include: includes(),
    order: orden,
  });
  const data = await attachSubcategorias(toJSON<unknown[]>(rows));
  return paginated(data, count, page);
}

/**
 * Cantidad de productos visibles en el catálogo por categoría, subcategoría,
 * evento y combos, para los chips de filtro (no depende de la página).
 */
export async function conteosCatalogo() {
  const visibles = await estadosVisiblesCatalogo();
  const where = { ProdEstadoID: visibles };
  const [porCategoria, porSubcategoria, combos, total] = await Promise.all([
    Producto.findAll({
      attributes: ["CatID", [sequelize.fn("COUNT", sequelize.col("ProdID")), "cantidad"]],
      where,
      group: ["CatID"],
      raw: true,
    }),
    Producto.findAll({
      attributes: ["CatID", "SubCatID", [sequelize.fn("COUNT", sequelize.col("ProdID")), "cantidad"]],
      where,
      group: ["CatID", "SubCatID"],
      raw: true,
    }),
    Producto.count({ where: { ...where, EsCombo: true } }),
    Producto.count({ where }),
  ]);
  const [porEvento] = await sequelize.query(
    `SELECT pe."EventoID" AS "EventoID", COUNT(*)::int AS cantidad
       FROM prod_eventos pe
       JOIN productos p ON p."ProdID" = pe."ProdID"
      WHERE p."ProdEstadoID" IN (:visibles)
      GROUP BY pe."EventoID"`,
    { replacements: { visibles } }
  );
  const num = (rows: unknown[]) =>
    (rows as Record<string, unknown>[]).map((r) => ({ ...r, cantidad: Number(r["cantidad"]) }));
  return {
    total,
    combos,
    categorias: num(porCategoria),
    subcategorias: num(porSubcategoria),
    eventos: num(porEvento as unknown[]),
  };
}

export async function getProducto(
  id: number,
  soloCatalogo: boolean
): Promise<unknown> {
  const producto = await Producto.findByPk(id, { include: includes() });
  if (!producto) throw notFound("Producto no encontrado");
  if (soloCatalogo) {
    const visibles = await estadosVisiblesCatalogo();
    if (!visibles.includes(producto.ProdEstadoID)) {
      throw notFound("Producto no encontrado");
    }
  }
  return attachSubcategorias(toJSON<Record<string, unknown>>(producto));
}


interface ProductoInput {
  ProdNombre: string;
  ProdDescripcion: string | null;
  CatID: number;
  SubCatID: number;
  ProdEstadoID: number;
  ProdImg: string | null;
  ProdImgPublicId: string | null;
  EsCombo: boolean;
  /** undefined = no vino en el cuerpo: al editar se mantiene el valor actual. */
  PermiteTexto: boolean | undefined;
  ProdPrecio: number;
  ProdPrecioMayorista: number | null;
  eventoIds: number[] | undefined;
  itemIds: number[] | undefined;
}

async function parseProductoInput(body: Record<string, unknown>): Promise<ProductoInput> {
  const input: ProductoInput = {
    ProdNombre: requiredString(body["ProdNombre"], "ProdNombre", 150),
    ProdDescripcion: optionalString(body["ProdDescripcion"], "ProdDescripcion", 2000),
    CatID: requiredId(body["CatID"], "CatID"),
    SubCatID: requiredId(body["SubCatID"], "SubCatID"),
    ProdEstadoID: requiredId(body["ProdEstadoID"], "ProdEstadoID"),
    ProdImg: optionalString(body["ProdImg"], "ProdImg", 500),
    ProdImgPublicId: optionalString(body["ProdImgPublicId"], "ProdImgPublicId", 200),
    EsCombo: requiredBoolean(body["EsCombo"] ?? false, "EsCombo"),
    PermiteTexto:
      body["PermiteTexto"] === undefined || body["PermiteTexto"] === null
        ? undefined
        : requiredBoolean(body["PermiteTexto"], "PermiteTexto"),
    ProdPrecio: requiredPositiveNumber(body["ProdPrecio"], "ProdPrecio"),
    ProdPrecioMayorista:
      body["ProdPrecioMayorista"] === undefined ||
      body["ProdPrecioMayorista"] === null ||
      body["ProdPrecioMayorista"] === ""
        ? null
        : requiredPositiveNumber(body["ProdPrecioMayorista"], "ProdPrecioMayorista"),
    eventoIds: body["eventoIds"] === undefined
      ? undefined
      : requiredIdArray(body["eventoIds"], "eventoIds"),
    itemIds: body["itemIds"] === undefined
      ? undefined
      : requiredIdArray(body["itemIds"], "itemIds"),
  };

  const subcat = await SubCategoria.findOne({
    where: { CatID: input.CatID, SubCatID: input.SubCatID },
  });
  if (!subcat) {
    throw notFound("La subcategoría indicada no existe en esa categoría");
  }
  if (!(await ProdEstado.findByPk(input.ProdEstadoID))) {
    throw notFound("El estado de producto indicado no existe");
  }
  if (input.eventoIds?.length) {
    const count = await Evento.count({ where: { EventoID: input.eventoIds } });
    if (count !== new Set(input.eventoIds).size) {
      throw notFound("Alguno de los eventos indicados no existe");
    }
  }
  if (input.EsCombo && input.itemIds?.length) {
    const count = await Producto.count({ where: { ProdID: input.itemIds } });
    if (count !== new Set(input.itemIds).size) {
      throw notFound("Alguno de los productos del combo no existe");
    }
  }
  return input;
}

async function syncRelaciones(producto: Producto, input: ProductoInput) {
  if (input.eventoIds) {
    await (producto as unknown as {
      setEventos: (ids: number[]) => Promise<unknown>;
    }).setEventos(input.eventoIds);
  }
  if (input.EsCombo) {
    if (input.itemIds) {
      await (producto as unknown as {
        setItemsCombo: (ids: number[]) => Promise<unknown>;
      }).setItemsCombo(input.itemIds.filter((i) => i !== producto.ProdID));
    }
  } else {
    await (producto as unknown as {
      setItemsCombo: (ids: number[]) => Promise<unknown>;
    }).setItemsCombo([]);
  }
}

export async function createProducto(
  body: Record<string, unknown>
): Promise<unknown> {
  const input = await parseProductoInput(body);
  const producto = await Producto.create({
    ProdNombre: input.ProdNombre,
    ProdDescripcion: input.ProdDescripcion,
    CatID: input.CatID,
    SubCatID: input.SubCatID,
    ProdEstadoID: input.ProdEstadoID,
    ProdImg: input.ProdImg,
    ProdImgPublicId: input.ProdImgPublicId,
    EsCombo: input.EsCombo,
    PermiteTexto: input.PermiteTexto ?? false,
    ProdPrecio: input.ProdPrecio,
    ProdPrecioMayorista: input.ProdPrecioMayorista,
  } as never);
  await syncRelaciones(producto, input);
  return getProducto(producto.ProdID, false);
}

export async function updateProducto(
  id: number,
  body: Record<string, unknown>
): Promise<unknown> {
  const producto = await Producto.findByPk(id);
  if (!producto) throw notFound("Producto no encontrado");
  const input = await parseProductoInput(body);

  const publicIdAnterior = producto.get("ProdImgPublicId") as string | null;
  const nuevoPublicId = input.ProdImgPublicId;

  await producto.update({
    ProdNombre: input.ProdNombre,
    ProdDescripcion: input.ProdDescripcion,
    CatID: input.CatID,
    SubCatID: input.SubCatID,
    ProdEstadoID: input.ProdEstadoID,
    ProdImg: input.ProdImg,
    ProdImgPublicId: nuevoPublicId,
    EsCombo: input.EsCombo,
    ...(input.PermiteTexto !== undefined ? { PermiteTexto: input.PermiteTexto } : {}),
    ProdPrecio: input.ProdPrecio,
    ProdPrecioMayorista: input.ProdPrecioMayorista,
  });

  if (
    publicIdAnterior &&
    publicIdAnterior !== nuevoPublicId &&
    configureCloudinary()
  ) {
    try {
      await cloudinary.uploader.destroy(publicIdAnterior);
    } catch (err) {
      console.error("Cloudinary: error al eliminar imagen anterior", err);
    }
  }

  await syncRelaciones(producto, input);
  return getProducto(id, false);
}

/** Baja lógica: pasa el producto a Inactivo conservando el historial. */
export async function desactivarProducto(id: number): Promise<unknown> {
  const producto = await Producto.findByPk(id);
  if (!producto) throw notFound("Producto no encontrado");
  await producto.update({ ProdEstadoID: await prodEstadoId("Inactivo") });
  return getProducto(id, false);
}

/**
 * Eliminación física. Sólo se permite si el producto no tiene historial de
 * pedidos; en caso contrario se exige la baja lógica.
 */
export async function deleteProducto(id: number): Promise<void> {
  const producto = await Producto.findByPk(id);
  if (!producto) throw notFound("Producto no encontrado");

  const pendienteId = await pedidoEstadoId("Pendiente");
  const enPendientes = await ProductoPedido.count({
    where: { ProdID: id },
    include: [
      {
        model: Pedido,
        as: "pedido",
        required: true,
        where: { PedidoEstadoID: pendienteId },
      },
    ],
  });
  if (enPendientes > 0) {
    throw conflict(
      "No se puede eliminar: el producto forma parte de pedidos pendientes. Usá la baja lógica (Inactivo)."
    );
  }

  const historial = await ProductoPedido.count({ where: { ProdID: id } });
  if (historial > 0) {
    throw conflict(
      "No se puede eliminar físicamente: el producto tiene historial de pedidos. Usá la baja lógica (Inactivo)."
    );
  }

  const publicId = producto.get("ProdImgPublicId") as string | null;
  if (publicId && configureCloudinary()) {
    try {
      await cloudinary.uploader.destroy(publicId);
    } catch (err) {
      console.error("Cloudinary: error al eliminar imagen", err);
    }
  }

  await producto.destroy();
}


// ---------------------------------------------------------------------------
// Ajuste masivo de precios (inflación) con vista previa y rollback
// ---------------------------------------------------------------------------

const REDONDEOS = [0, 1, 10, 50, 100] as const;

function parseAjuste(body: Record<string, unknown>) {
  const porcentaje = Number(body["porcentaje"]);
  if (!Number.isFinite(porcentaje) || porcentaje === 0 || porcentaje < -90 || porcentaje > 500) {
    throw badRequest("El porcentaje debe estar entre -90 y 500, distinto de 0");
  }
  const redondeo = Number(body["redondeo"] ?? 0);
  if (!REDONDEOS.includes(redondeo as (typeof REDONDEOS)[number])) {
    throw badRequest(`El redondeo debe ser uno de: ${REDONDEOS.join(", ")}`);
  }
  return { porcentaje, redondeo };
}

function aplicar(precio: number, porcentaje: number, redondeo: number): number {
  const bruto = precio * (1 + porcentaje / 100);
  if (redondeo <= 0) return Math.round(bruto * 100) / 100;
  // Redondeo hacia arriba al múltiplo indicado (p. ej. $1.234 -> $1.250 con 50).
  return Math.max(redondeo, Math.ceil(bruto / redondeo) * redondeo);
}

async function calcularAjuste(porcentaje: number, redondeo: number): Promise<AjusteDetalle[]> {
  const productos = await Producto.findAll({ order: [["ProdNombre", "ASC"]] });
  return productos.map((p) => {
    const anterior = Number(p.ProdPrecio);
    const mayAnterior = p.ProdPrecioMayorista == null ? null : Number(p.ProdPrecioMayorista);
    return {
      ProdID: p.ProdID,
      ProdNombre: p.ProdNombre,
      PrecioAnterior: anterior,
      PrecioNuevo: aplicar(anterior, porcentaje, redondeo),
      MayoristaAnterior: mayAnterior,
      MayoristaNuevo: mayAnterior == null ? null : aplicar(mayAnterior, porcentaje, redondeo),
    };
  });
}

/** Vista previa: no modifica nada. */
export async function previewAjuste(body: Record<string, unknown>) {
  const { porcentaje, redondeo } = parseAjuste(body);
  return { porcentaje, redondeo, productos: await calcularAjuste(porcentaje, redondeo) };
}

/** Aplica el ajuste a todos los productos en una sola transacción. */
export async function aplicarAjuste(body: Record<string, unknown>, usuarioId: number | null) {
  const { porcentaje, redondeo } = parseAjuste(body);
  return sequelize.transaction(async (t) => {
    const detalle = await calcularAjuste(porcentaje, redondeo);
    for (const d of detalle) {
      await Producto.update(
        { ProdPrecio: d.PrecioNuevo, ProdPrecioMayorista: d.MayoristaNuevo },
        { where: { ProdID: d.ProdID }, transaction: t }
      );
    }
    const ajuste = await AjustePrecio.create(
      { Porcentaje: porcentaje, Redondeo: redondeo, UsuarioID: usuarioId, Detalle: detalle },
      { transaction: t }
    );
    return toJSON(ajuste);
  });
}

export async function listAjustes() {
  const ajustes = await AjustePrecio.findAll({ order: [["AjusteID", "DESC"]], limit: 20 });
  return toJSON<Array<Record<string, unknown>>>(ajustes).map((a) => ({
    ...a,
    Detalle: undefined,
    cantidadProductos: Array.isArray(a["Detalle"]) ? (a["Detalle"] as unknown[]).length : 0,
  }));
}

/**
 * Revierte el último ajuste no revertido. Sólo restaura los productos cuyo
 * precio sigue siendo el que dejó el ajuste: si alguno se editó a mano
 * después, se respeta ese cambio y se informa.
 */
export async function revertirAjuste(id: number) {
  return sequelize.transaction(async (t) => {
    const ultimo = await AjustePrecio.findOne({
      where: { Revertido: false },
      order: [["AjusteID", "DESC"]],
      transaction: t,
    });
    if (!ultimo || ultimo.AjusteID !== id) {
      throw conflict("Sólo se puede revertir el último ajuste aplicado");
    }
    let restaurados = 0;
    const omitidos: string[] = [];
    for (const d of ultimo.Detalle) {
      const p = await Producto.findByPk(d.ProdID, { transaction: t });
      if (!p) continue;
      const mismoPrecio = Number(p.ProdPrecio) === Number(d.PrecioNuevo);
      const mismoMayorista =
        (p.ProdPrecioMayorista == null ? null : Number(p.ProdPrecioMayorista)) ===
        (d.MayoristaNuevo == null ? null : Number(d.MayoristaNuevo));
      if (!mismoPrecio || !mismoMayorista) {
        omitidos.push(p.ProdNombre);
        continue;
      }
      await p.update(
        { ProdPrecio: d.PrecioAnterior, ProdPrecioMayorista: d.MayoristaAnterior },
        { transaction: t }
      );
      restaurados += 1;
    }
    await ultimo.update({ Revertido: true, RevertidoEn: new Date() }, { transaction: t });
    return { restaurados, omitidos };
  });
}

// ---------------------------------------------------------------------------
// Backup de productos (exportar / importar JSON)
// ---------------------------------------------------------------------------

/** Exporta todos los productos (incluye inactivos) con sus relaciones. */
export async function exportarProductos() {
  const productos = await Producto.findAll({
    include: [
      { model: Evento, as: "eventos", through: { attributes: [] }, attributes: ["EventoID"] },
      { model: Producto, as: "itemsCombo", through: { attributes: [] }, attributes: ["ProdID"] },
    ],
    order: [["ProdID", "ASC"]],
  });
  return {
    version: 1,
    exportadoEn: new Date().toISOString(),
    productos: toJSON<Array<Record<string, unknown>>>(productos).map((p) => {
      const { eventos, itemsCombo, ...resto } = p as Record<string, unknown> & {
        eventos?: Array<{ EventoID: number }>;
        itemsCombo?: Array<{ ProdID: number }>;
      };
      return {
        ...resto,
        eventoIds: (eventos ?? []).map((e) => e.EventoID),
        itemIds: (itemsCombo ?? []).map((i) => i.ProdID),
      };
    }),
  };
}

/**
 * Importa un backup: actualiza los productos que existen (por ProdID) y crea
 * los que no. No borra nada. Todo o nada: si un producto falla, no se aplica
 * ningún cambio.
 */
export async function importarProductos(body: Record<string, unknown>) {
  const lista = body["productos"];
  if (!Array.isArray(lista) || !lista.length) {
    throw badRequest('El archivo debe tener una lista "productos"');
  }
  if (lista.length > 2000) throw badRequest("Demasiados productos en el archivo");

  return sequelize.transaction(async (t) => {
    let creados = 0;
    let actualizados = 0;
    const pendientesRelaciones: Array<{ producto: Producto; input: ProductoInput }> = [];
    for (const [i, raw] of lista.entries()) {
      const item = (raw ?? {}) as Record<string, unknown>;
      let input: ProductoInput;
      try {
        input = await parseProductoInput(item);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "inválido";
        throw badRequest(`Producto #${i + 1} (${String(item["ProdNombre"] ?? "?")}): ${msg}`);
      }
      const datos = {
        ProdNombre: input.ProdNombre,
        ProdDescripcion: input.ProdDescripcion,
        CatID: input.CatID,
        SubCatID: input.SubCatID,
        ProdEstadoID: input.ProdEstadoID,
        ProdImg: input.ProdImg,
        ProdImgPublicId: input.ProdImgPublicId,
        EsCombo: input.EsCombo,
        ...(input.PermiteTexto !== undefined ? { PermiteTexto: input.PermiteTexto } : {}),
        ProdPrecio: input.ProdPrecio,
        ProdPrecioMayorista: input.ProdPrecioMayorista,
      };
      const id = optionalId(item["ProdID"], "ProdID");
      const existente = id ? await Producto.findByPk(id, { transaction: t }) : null;
      let producto: Producto;
      if (existente) {
        producto = await existente.update(datos, { transaction: t });
        actualizados += 1;
      } else {
        producto = await Producto.create(datos as never, { transaction: t });
        creados += 1;
      }
      pendientesRelaciones.push({ producto, input });
    }
    for (const { producto, input } of pendientesRelaciones) {
      if (input.eventoIds) {
        await (producto as unknown as {
          setEventos: (ids: number[], o: object) => Promise<unknown>;
        }).setEventos(input.eventoIds, { transaction: t });
      }
      if (input.EsCombo && input.itemIds) {
        await (producto as unknown as {
          setItemsCombo: (ids: number[], o: object) => Promise<unknown>;
        }).setItemsCombo(input.itemIds.filter((x) => x !== producto.ProdID), { transaction: t });
      }
    }
    return { creados, actualizados };
  });
}
