import axios from "axios";

export interface ApiError {
  /** Mensaje listo para mostrar al usuario. */
  message: string;
  /** Campo del formulario al que se refiere el error (si el backend lo informa). */
  field?: string;
  status?: number;
  /** true si no hubo respuesta del servidor (caído, CORS o sin conexión). */
  network: boolean;
}

/** Nombres técnicos del backend → etiquetas que ve el usuario. */
const ETIQUETAS: Record<string, string> = {
  ProdNombre: "Nombre",
  ProdDescripcion: "Descripción",
  ProdPrecio: "Precio minorista",
  ProdPrecioMayorista: "Precio mayorista",
  CatID: "Categoría",
  SubCatID: "Subcategoría",
  ProdEstadoID: "Estado",
  ProdImg: "Imagen",
  eventoIds: "Eventos",
  itemIds: "Productos del combo",
  CatDescripcion: "Descripción",
  SubCatDescripcion: "Descripción",
  EventoNombre: "Nombre del evento",
  PedidoFechaEntrega: "Fecha de entrega",
  ClienteTelefono: "Teléfono",
  ClienteDireccion: "Dirección",
  nombre: "Nombre",
  apellido: "Apellido",
  email: "Email",
  password: "Contraseña",
  telefono: "Teléfono",
  direccion: "Dirección",
};

export function etiquetaCampo(field: string): string {
  return ETIQUETAS[field] ?? field;
}

/** Reemplaza `El campo "ProdPrecio"` por `El campo "Precio minorista"`. */
function humanizar(message: string): string {
  return message.replace(/"([A-Za-z_]+)"/g, (m, f: string) =>
    ETIQUETAS[f] ? `"${ETIQUETAS[f]}"` : m,
  );
}

/** Traduce cualquier error (axios u otro) a un mensaje claro. */
export function parseApiError(err: unknown): ApiError {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return {
        network: true,
        message:
          "No pudimos conectar con el servidor. Puede estar despertando: esperá unos segundos y probá de nuevo.",
      };
    }
    const status = err.response.status;
    const data = err.response.data as
      { message?: string; details?: { field?: string } } | undefined;
    const field = data?.details?.field;
    let message = data?.message ? humanizar(data.message) : "";
    if (!message) {
      message =
        status === 401
          ? "Tu sesión venció. Volvé a iniciar sesión."
          : status === 403
            ? "No tenés permisos para esta acción."
            : status === 404
              ? "No encontramos lo que buscabas."
              : status >= 500
                ? "Error del servidor. Probá de nuevo en un momento."
                : "No se pudo completar la operación.";
    }
    return { network: false, status, message, ...(field ? { field } : {}) };
  }
  return {
    network: false,
    message: err instanceof Error ? err.message : "Ocurrió un error inesperado.",
  };
}
