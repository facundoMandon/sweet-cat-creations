import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireAdmin } from "../middlewares/role.middleware.js";
import {
  calendarConfigurado,
  calendarId,
  listarRecordatorios,
} from "../services/calendar.service.js";

const router = Router();

// Sólo el admin ve los recordatorios (incluyen nombres y direcciones).
router.use(authMiddleware, requireAdmin);

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    if (!calendarConfigurado()) {
      res.json({
        success: true,
        data: { configurado: false, calendarId: null, eventos: [] },
      });
      return;
    }
    const items = await listarRecordatorios();
    res.json({
      success: true,
      data: {
        configurado: true,
        calendarId: calendarId(),
        eventos: items.map((e) => ({
          id: e.id,
          titulo: e.summary ?? "",
          descripcion: e.description ?? "",
          htmlLink: e.htmlLink ?? "",
          fecha: e.start?.date ?? e.start?.dateTime?.slice(0, 10) ?? "",
          pedidoId: Number(e.extendedProperties?.private?.["pedidoId"] ?? 0),
          diasAntes: Number(e.extendedProperties?.private?.["diasAntes"] ?? 0),
        })),
      },
    });
  })
);

export default router;
