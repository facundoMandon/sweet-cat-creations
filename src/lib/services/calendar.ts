import { api, unwrap } from "../api-client";
import type { RecordatorioCalendario } from "../types";

export const calendarService = {
  /** Recordatorios de entrega del Google Calendar del emprendimiento (admin). */
  async list() {
    const { data } = await api.get("/calendario");
    return unwrap<{
      configurado: boolean;
      calendarId: string | null;
      eventos: RecordatorioCalendario[];
    }>(data);
  },
};
