import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as service from "../services/producto.service.js";
import { requiredId } from "../utils/validation.js";

/** Catálogo público: sólo productos visibles. */
export const listCatalogo = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, ...(await service.listProductos(req.query as never, true)) });
});

export const conteosCatalogo = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ success: true, data: await service.conteosCatalogo() });
});

export const getCatalogoProducto = asyncHandler(async (req: Request, res: Response) => {
  const id = requiredId(req.params["id"], "id");
  res.json({ success: true, data: await service.getProducto(id, true) });
});

/** Administración: incluye inactivos. */
export const listProductos = asyncHandler(async (req: Request, res: Response) => {
  res.json({
    success: true,
    ...(await service.listProductos(req.query as never, false)),
  });
});

export const getProducto = asyncHandler(async (req: Request, res: Response) => {
  const id = requiredId(req.params["id"], "id");
  res.json({ success: true, data: await service.getProducto(id, false) });
});

export const createProducto = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json({ success: true, data: await service.createProducto(req.body ?? {}) });
});

export const updateProducto = asyncHandler(async (req: Request, res: Response) => {
  const id = requiredId(req.params["id"], "id");
  res.json({ success: true, data: await service.updateProducto(id, req.body ?? {}) });
});

export const desactivarProducto = asyncHandler(async (req: Request, res: Response) => {
  const id = requiredId(req.params["id"], "id");
  res.json({ success: true, data: await service.desactivarProducto(id) });
});

export const deleteProducto = asyncHandler(async (req: Request, res: Response) => {
  const id = requiredId(req.params["id"], "id");
  await service.deleteProducto(id);
  res.json({ success: true });
});


// --- Ajuste masivo de precios ---
export const previewAjuste = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await service.previewAjuste(req.body ?? {}) });
});

export const aplicarAjuste = asyncHandler(async (req: Request, res: Response) => {
  const usuarioId = req.user?.id ? Number(req.user.id) : null;
  res.status(201).json({
    success: true,
    data: await service.aplicarAjuste(req.body ?? {}, Number.isFinite(usuarioId) ? usuarioId : null),
  });
});

export const listAjustes = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ success: true, data: await service.listAjustes() });
});

export const revertirAjuste = asyncHandler(async (req: Request, res: Response) => {
  const id = requiredId(req.params["id"], "id");
  res.json({ success: true, data: await service.revertirAjuste(id) });
});

// --- Backup ---
export const exportarProductos = asyncHandler(async (_req: Request, res: Response) => {
  const data = await service.exportarProductos();
  const fecha = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Disposition", `attachment; filename="productos-${fecha}.json"`);
  res.json(data);
});

export const importarProductos = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, data: await service.importarProductos(req.body ?? {}) });
});
