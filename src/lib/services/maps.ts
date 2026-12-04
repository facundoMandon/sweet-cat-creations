import { api, unwrap } from "../api-client";

export interface GeocodeResultado {
  direccion: string;
  lat: number;
  lng: number;
  placeId: string | null;
}

export const mapsService = {
  /** Geocodifica una dirección escrita a mano (lo resuelve el backend). */
  async geocodificar(direccion: string): Promise<GeocodeResultado> {
    const { data } = await api.post("/maps/geocode", { direccion });
    return unwrap<GeocodeResultado>(data);
  },
};
