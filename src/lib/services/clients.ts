import { api, limpiarParams, traerTodo, unwrap, unwrapPage, type Pagina, type PaginaParams } from '../api-client'
import type { Cliente, Notificacion } from '../types'

export interface ClienteInput {
  ClienteNombre: string
  ClienteApellido?: string
  /** Sólo en el alta: identidad del usuario asociado. */
  ClienteEmail?: string
  password?: string
  ClienteTelefono: string
  /** Opcional: si retira en el local no se manda y no se pisa la del perfil. */
  ClienteDireccion?: string
  /** Punto exacto guardado del perfil (elegido en el mapa). */
  ClienteLat?: number | null
  ClienteLng?: number | null
  ClientePlaceID?: string | null
}

export const clientService = {
  async list(): Promise<Cliente[]> {
    return traerTodo<Cliente>('/clientes')
  },
  async page(params: PaginaParams): Promise<Pagina<Cliente>> {
    const { data } = await api.get('/clientes', { params: limpiarParams(params) })
    return unwrapPage<Cliente>(data, params)
  },
  async get(id: number): Promise<Cliente> {
    const { data } = await api.get(`/clientes/${id}`)
    return unwrap<Cliente>(data)
  },
  async create(input: ClienteInput): Promise<Cliente> {
    const { data } = await api.post('/clientes', input)
    return unwrap<Cliente>(data)
  },
  async update(id: number, input: ClienteInput): Promise<Cliente> {
    const { data } = await api.patch(`/clientes/${id}`, input)
    return unwrap<Cliente>(data)
  },
  async remove(id: number): Promise<void> {
    await api.delete(`/clientes/${id}`)
  },
}

export const notificationService = {
  async page(params: PaginaParams): Promise<Pagina<Notificacion>> {
    const { data } = await api.get('/notificaciones', { params: limpiarParams(params) })
    return unwrapPage<Notificacion>(data, params)
  },
}
