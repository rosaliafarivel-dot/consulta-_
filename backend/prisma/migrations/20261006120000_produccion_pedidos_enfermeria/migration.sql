-- Producción diaria y pedidos de Enfermería. Tablas independientes del
-- padrón clínico, vinculadas al usuario que registra la operación.
CREATE TABLE "enfermeria_produccion_diaria" (
  "ped_id" SERIAL NOT NULL,
  "ped_fecha" DATE NOT NULL,
  "ped_servicio" TEXT NOT NULL,
  "ped_tipo_atencion" TEXT NOT NULL,
  "ped_cantidad" INTEGER NOT NULL DEFAULT 0,
  "ped_detalles" JSONB NOT NULL DEFAULT '[]',
  "ped_observacion" TEXT,
  "ped_usuario_id" INTEGER,
  "ped_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ped_actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "enfermeria_produccion_diaria_pkey" PRIMARY KEY ("ped_id")
);
CREATE UNIQUE INDEX "enfermeria_produccion_diaria_fecha_servicio_tipo_key"
  ON "enfermeria_produccion_diaria"("ped_fecha", "ped_servicio", "ped_tipo_atencion");
CREATE INDEX "enfermeria_produccion_diaria_fecha_servicio_idx"
  ON "enfermeria_produccion_diaria"("ped_fecha", "ped_servicio");

CREATE TABLE "enfermeria_pedidos" (
  "pen_id" SERIAL NOT NULL,
  "pen_departamento" TEXT NOT NULL,
  "pen_fecha" DATE NOT NULL,
  "pen_solicitante" TEXT NOT NULL,
  "pen_total_bs" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "pen_aprobado_por" TEXT,
  "pen_autorizado_por" TEXT,
  "pen_recibido_conforme" TEXT,
  "pen_estado" TEXT NOT NULL DEFAULT 'pendiente',
  "pen_usuario_id" INTEGER,
  "pen_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "enfermeria_pedidos_pkey" PRIMARY KEY ("pen_id")
);
CREATE INDEX "enfermeria_pedidos_fecha_departamento_idx"
  ON "enfermeria_pedidos"("pen_fecha", "pen_departamento");

CREATE TABLE "enfermeria_pedidos_detalle" (
  "dpe_id" SERIAL NOT NULL,
  "dpe_pedido_id" INTEGER NOT NULL,
  "dpe_cantidad_pedido" DOUBLE PRECISION NOT NULL,
  "dpe_cantidad_entregada" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "dpe_unidad" TEXT NOT NULL,
  "dpe_articulo" TEXT NOT NULL,
  "dpe_codigo" TEXT,
  "dpe_valor_unitario" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "dpe_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
  CONSTRAINT "enfermeria_pedidos_detalle_pkey" PRIMARY KEY ("dpe_id")
);
CREATE INDEX "enfermeria_pedidos_detalle_pedido_idx"
  ON "enfermeria_pedidos_detalle"("dpe_pedido_id");
ALTER TABLE "enfermeria_pedidos_detalle"
  ADD CONSTRAINT "enfermeria_pedidos_detalle_pedido_fkey"
  FOREIGN KEY ("dpe_pedido_id") REFERENCES "enfermeria_pedidos"("pen_id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "menus" ("mns_id", "mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_padre_id", "mns_orden", "mns_activo") VALUES
  (2709, 27, 'Producción diaria', 'stats-chart-outline', '/enfermeria/produccion', NULL, 9, TRUE),
  (2710, 27, 'Pedidos', 'document-text-outline', '/enfermeria/pedidos', NULL, 10, TRUE)
ON CONFLICT ("mns_id") DO UPDATE SET
  "mns_modulo_id" = EXCLUDED."mns_modulo_id",
  "mns_nombre" = EXCLUDED."mns_nombre",
  "mns_icono" = EXCLUDED."mns_icono",
  "mns_ruta" = EXCLUDED."mns_ruta",
  "mns_padre_id" = EXCLUDED."mns_padre_id",
  "mns_orden" = EXCLUDED."mns_orden",
  "mns_activo" = EXCLUDED."mns_activo";
SELECT setval(pg_get_serial_sequence('menus', 'mns_id'), GREATEST((SELECT MAX("mns_id") FROM "menus"), 1));
