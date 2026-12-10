import { api, limpiarParams, traerTodo, unwrap, unwrapPage, type Pagina, type PaginaParams } from '../api-client'
import type { AjusteDetalle, AjustePrecio, Producto } from '../types'

export interface ProductoInput {
  ProdNombre: string
  ProdDescripcion: string | null
  CatID: number
  SubCatID: number
  ProdEstadoID: number
  ProdImg: string | null
  ProdImgPublicId?: string | null | undefined
  EsCombo: boolean
  PermiteTexto: boolean
  ProdPrecio: number
  ProdPrecioMayorista?: number | null
  eventoIds?: number[]
  itemIds?: number[] // productos que componen el combo
}

export const productService = {
  /** Todos los productos (admin), para selectores como los ítems de un combo. */
  async list(): Promise<Producto[]> {
    return traerTodo<Producto>('/productos')
  },

  /** Una página del listado del admin (incluye inactivos). */
  async page(params: PaginaParams): Promise<Pagina<Producto>> {
    const { data } = await api.get('/productos', { params: limpiarParams(params) })
    return unwrapPage<Producto>(data, params)
  },

  async get(id: number): Promise<Producto> {
    const { data } = await api.get(`/productos/${id}`)
    return unwrap<Producto>(data)
  },

  async create(input: ProductoInput): Promise<Producto> {
    const { data } = await api.post('/productos', input)
    return unwrap<Producto>(data)
  },

  async update(id: number, input: ProductoInput): Promise<Producto> {
    const { data } = await api.patch(`/productos/${id}`, input)
    return unwrap<Producto>(data)
  },

  async remove(id: number): Promise<void> {
    await api.delete(`/productos/${id}`)
  },

  // --- Ajuste masivo de precios ---
  async previewAjuste(porcentaje: number, redondeo: number) {
    const { data } = await api.post('/productos/ajustes-precio/preview', { porcentaje, redondeo })
    return unwrap<{ porcentaje: number; redondeo: number; productos: AjusteDetalle[] }>(data)
  },

  async aplicarAjuste(porcentaje: number, redondeo: number): Promise<AjustePrecio> {
    const { data } = await api.post('/productos/ajustes-precio', { porcentaje, redondeo })
    return unwrap<AjustePrecio>(data)
  },

  async listAjustes(): Promise<AjustePrecio[]> {
    const { data } = await api.get('/productos/ajustes-precio')
    return unwrap<AjustePrecio[]>(data)
  },

  async revertirAjuste(id: number) {
    const { data } = await api.post(`/productos/ajustes-precio/${id}/revertir`)
    return unwrap<{ restaurados: number; omitidos: string[] }>(data)
  },

  // --- Backup ---
  async exportar(): Promise<unknown> {
    const { data } = await api.get('/productos/exportar')
    return data
  },

  async importar(backup: unknown) {
    const { data } = await api.post('/productos/importar', backup)
    return unwrap<{ creados: number; actualizados: number }>(data)
  },
}

export interface ConteosCatalogo {
  total: number
  combos: number
  categorias: { CatID: number; cantidad: number }[]
  subcategorias: { CatID: number; SubCatID: number; cantidad: number }[]
  eventos: { EventoID: number; cantidad: number }[]
}

/** Catálogo público: activos y sin stock, sin necesidad de sesión. */
export const catalogoService = {
  /** Filtros: q, catId, subCatId, eventoId, esCombo, estadoId; sort "disponibles" pone primero lo que tiene stock. */
  async page(params: PaginaParams): Promise<Pagina<Producto>> {
    const { data } = await api.get('/productos/catalogo', { params: limpiarParams(params) })
    return unwrapPage<Producto>(data, params)
  },
  async get(id: number): Promise<Producto> {
    const { data } = await api.get(`/productos/catalogo/${id}`)
    return unwrap<Producto>(data)
  },
  async conteos(): Promise<ConteosCatalogo> {
    const { data } = await api.get('/productos/catalogo/conteos')
    return unwrap<ConteosCatalogo>(data)
  },
}
