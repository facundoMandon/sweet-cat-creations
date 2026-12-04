-- Migración idempotente: modalidad de entrega del pedido (envío a domicilio
-- o retiro en el local). Correr en Neon ANTES de desplegar el backend que la usa.
-- Los pedidos existentes quedan como "envio".

BEGIN;

ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS "PedidoModalidad" VARCHAR(10) NOT NULL DEFAULT 'envio';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'pedidos_modalidad_check'
  ) THEN
    ALTER TABLE pedidos
      ADD CONSTRAINT pedidos_modalidad_check CHECK ("PedidoModalidad" IN ('envio', 'retiro'));
  END IF;
END $$;

COMMIT;
