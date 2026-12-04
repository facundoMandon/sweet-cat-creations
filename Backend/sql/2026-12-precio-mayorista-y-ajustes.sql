-- Migración idempotente: precio mayorista opcional + historial de ajustes
-- masivos de precios. Correr en Neon (con backup previo) ANTES de desplegar
-- el backend que trae estos cambios.

BEGIN;

-- 1) Precio mayorista: NULL = el producto tiene un único precio.
ALTER TABLE productos
  ADD COLUMN IF NOT EXISTS "ProdPrecioMayorista" DECIMAL(12, 2);

-- 2) Historial de ajustes masivos (permite revertir el último).
CREATE TABLE IF NOT EXISTS ajustes_precio (
  "AjusteID"    SERIAL PRIMARY KEY,
  "Porcentaje"  DECIMAL(6, 2) NOT NULL,
  "Redondeo"    INTEGER NOT NULL DEFAULT 0,
  "UsuarioID"   INTEGER,
  "Detalle"     JSONB NOT NULL,
  "Revertido"   BOOLEAN NOT NULL DEFAULT FALSE,
  "RevertidoEn" TIMESTAMPTZ,
  "createdAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt"   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3) Índice para la lista de producción por fecha.
CREATE INDEX IF NOT EXISTS pedidos_fecha_entrega_idx
  ON pedidos ("PedidoFechaEntrega");

COMMIT;
