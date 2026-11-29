-- Conserva el precio unitario real de cada lote; el importe sigue expresándose en centavos.
ALTER TABLE "iin_lotes"
  ALTER COLUMN "lot_precio_unitario" SET DATA TYPE DECIMAL(14,6);

-- En este proyecto los reembolsos conservan sus facturas en una tabla propia.
ALTER TABLE "iin_reembolso_detalles"
  ALTER COLUMN "rbd_precio_unitario" SET DATA TYPE DECIMAL(14,6);
