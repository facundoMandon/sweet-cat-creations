-- Migración idempotente: cada producto indica si acepta texto personalizado
-- (dedicatoria). Correr en Neon ANTES de desplegar el backend que la usa.
--
-- Al crear la columna, se deja activado sólo en los productos que ya
-- recibieron algún texto personalizado en pedidos anteriores. El resto queda
-- desactivado y se activa desde el admin, en Productos > Editar.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_name = 'productos' AND column_name = 'PermiteTexto'
  ) THEN
    ALTER TABLE productos
      ADD COLUMN "PermiteTexto" BOOLEAN NOT NULL DEFAULT FALSE;

    UPDATE productos
       SET "PermiteTexto" = TRUE
     WHERE "ProdID" IN (
       SELECT DISTINCT "ProdID"
         FROM producto_pedidos
        WHERE COALESCE(TRIM("TextoPersonalizado"), '') <> ''
     );
  END IF;
END $$;

COMMIT;
