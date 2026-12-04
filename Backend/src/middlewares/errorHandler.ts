import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError.js";

/** 404 para rutas no registradas. */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    message: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Manejo global de errores. Traduce errores conocidos de Sequelize a códigos
 * HTTP apropiados y nunca expone detalles internos al cliente.
 */
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.status).json({
      success: false,
      message: err.message,
      ...(err.details !== undefined ? { details: err.details } : {}),
    });
    return;
  }

  const name = (err as { name?: string })?.name ?? "";

  if (name === "SequelizeValidationError") {
    console.error("[validation]", err);
    const errores = (err as { errors?: Array<{ path?: string; message?: string }> }).errors ?? [];
    const primero = errores[0];
    res.status(400).json({
      success: false,
      message: primero?.path ? `El campo "${primero.path}" es inválido` : "Datos inválidos",
      ...(primero?.path ? { details: { field: primero.path } } : {}),
    });
    return;
  }
  if (name === "SequelizeUniqueConstraintError") {
    console.error("[unique]", err);
    const path = (err as { errors?: Array<{ path?: string }> }).errors?.[0]?.path;
    res.status(409).json({
      success: false,
      message: "El registro ya existe",
      ...(path ? { details: { field: path } } : {}),
    });
    return;
  }
  if (name === "SequelizeDatabaseError") {
    // Suele indicar que falta correr una migración (columna o tabla inexistente).
    console.error("[db]", err);
    res.status(500).json({
      success: false,
      message: "Error de base de datos. Revisá que estén corridas las migraciones de Backend/sql.",
    });
    return;
  }
  if (name === "SequelizeForeignKeyConstraintError") {
    console.error("[fk]", err);
    res.status(409).json({
      success: false,
      message:
        "La operación viola una relación existente entre registros",
    });
    return;
  }

  // Log interno completo, respuesta genérica hacia afuera.
  console.error("[error]", err);
  res
    .status(500)
    .json({ success: false, message: "Error interno del servidor" });
}
