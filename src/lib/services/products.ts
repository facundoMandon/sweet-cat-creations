import { api, unwrap, unwrapList } from '../api-client'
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
  ProdPrecio: number
  ProdPrecioMayorista?: number | null
  eventoIds?: number[]
  itemIds?: number[] // productos que componen el combo
}

export const productService = {
  async list(): Promise<Producto[]> {
    const { data } = await api.get('/productos', { params: { pageSize: 200 } })
    return unwrapList<Producto>(data)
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
