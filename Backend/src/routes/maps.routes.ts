import { Router } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { AppError, badRequest } from "../utils/AppError.js";

const router = Router();

/**
 * Geocodifica una dirección escrita a mano (cuando el cliente no eligió un
 * punto en el mapa). Usa GOOGLE_MAPS_SERVER_KEY, una clave restringida por IP
 * o sin restricción de dominio, distinta de la del navegador.
 */
router.post(
  "/geocode",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const direccion = String(req.body?.direccion ?? "").trim();
    if (direccion.length < 3 || direccion.length > 300) {
      throw badRequest("Dirección inválida");
    }
    const key = process.env["GOOGLE_MAPS_SERVER_KEY"];
    if (!key) throw new AppError(503, "Google Maps no está configurado");

    const params = new URLSearchParams({ address: direccion, key, region: "ar" });
    const r = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${params}`);
    const json = (await r.json()) as {
      status?: string;
      results?: Array<{
        formatted_address?: string;
        place_id?: string;
        geometry?: { location?: { lat: number; lng: number } };
      }>;
    };
    const first = json.results?.[0];
    const loc = first?.geometry?.location;
    if (!r.ok || !first || !loc) {
      if (json.status && json.status !== "ZERO_RESULTS") {
        console.error("[maps] geocode", r.status, json.status);
      }
      throw badRequest("No encontramos esa dirección en el mapa");
    }
    res.json({
      success: true,
      data: {
        direccion: first.formatted_address ?? direccion,
        lat: loc.lat,
        lng: loc.lng,
        placeId: first.place_id ?? null,
      },
    });
  })
);

export default router;
