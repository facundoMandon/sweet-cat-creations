import { Router } from 'express';
import * as productoCtrl from '../controllers/producto.controller.js';
import { authMiddleware, optionalAuth } from '../middlewares/auth.middleware.js';
import { requireAdmin } from '../middlewares/role.middleware.js';

const requireAuth = authMiddleware;
const router = Router();

// Catálogo público (activos y sin stock). Auth opcional: no es obligatorio
// estar logueado para navegar, pero si hay token se respeta igual.
router.get('/catalogo', optionalAuth, productoCtrl.listCatalogo);
router.get('/catalogo/conteos', optionalAuth, productoCtrl.conteosCatalogo);
router.get('/catalogo/:id', optionalAuth, productoCtrl.getCatalogoProducto);

// Administración (incluye productos inactivos).
// Rutas fijas antes de "/:id" para que no las capture el parámetro.
router.get('/exportar', requireAuth, requireAdmin, productoCtrl.exportarProductos);
router.post('/importar', requireAuth, requireAdmin, productoCtrl.importarProductos);
router.get('/ajustes-precio', requireAuth, requireAdmin, productoCtrl.listAjustes);
router.post('/ajustes-precio/preview', requireAuth, requireAdmin, productoCtrl.previewAjuste);
router.post('/ajustes-precio', requireAuth, requireAdmin, productoCtrl.aplicarAjuste);
router.post('/ajustes-precio/:id/revertir', requireAuth, requireAdmin, productoCtrl.revertirAjuste);
router.get('/', requireAuth, requireAdmin, productoCtrl.listProductos);
router.get('/:id', requireAuth, requireAdmin, productoCtrl.getProducto);
router.post('/', requireAuth, requireAdmin, productoCtrl.createProducto);
router.patch('/:id', requireAuth, requireAdmin, productoCtrl.updateProducto);
router.patch('/:id/desactivar', requireAuth, requireAdmin, productoCtrl.desactivarProducto);
router.delete('/:id', requireAuth, requireAdmin, productoCtrl.deleteProducto);

export default router;