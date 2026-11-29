CREATE TABLE IF NOT EXISTS "rrhh_empleados" (
  "pem_id" SERIAL PRIMARY KEY,
  "pem_codigo" TEXT NOT NULL UNIQUE,
  "pem_nombres" TEXT NOT NULL,
  "pem_apellidos" TEXT NOT NULL,
  "pem_ci" TEXT NOT NULL UNIQUE,
  "pem_cargo" TEXT NOT NULL,
  "pem_servicio" TEXT NOT NULL,
  "pem_telefono" TEXT,
  "pem_correo" TEXT,
  "pem_fecha_nacimiento" DATE,
  "pem_fecha_ingreso" DATE NOT NULL,
  "pem_estado" TEXT NOT NULL DEFAULT 'activo',
  "pem_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "pem_actualizado_en" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "rrhh_empleados_apellidos_nombres_idx" ON "rrhh_empleados"("pem_apellidos", "pem_nombres");
CREATE INDEX IF NOT EXISTS "rrhh_empleados_servicio_estado_idx" ON "rrhh_empleados"("pem_servicio", "pem_estado");

CREATE TABLE IF NOT EXISTS "rrhh_contratos" (
  "cpe_id" SERIAL PRIMARY KEY,
  "cpe_empleado_id" INTEGER NOT NULL REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE,
  "cpe_tipo" TEXT NOT NULL,
  "cpe_numero" TEXT,
  "cpe_fecha_inicio" DATE NOT NULL,
  "cpe_fecha_fin" DATE,
  "cpe_salario" DECIMAL(12,2),
  "cpe_estado" TEXT NOT NULL DEFAULT 'vigente',
  "cpe_observaciones" TEXT,
  "cpe_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "rrhh_contratos_empleado_fecha_fin_idx" ON "rrhh_contratos"("cpe_empleado_id", "cpe_fecha_fin");

CREATE TABLE IF NOT EXISTS "rrhh_asistencias" (
  "asp_id" SERIAL PRIMARY KEY,
  "asp_empleado_id" INTEGER NOT NULL REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE,
  "asp_fecha" DATE NOT NULL,
  "asp_hora_entrada" TIME(0),
  "asp_hora_salida" TIME(0),
  "asp_observaciones" TEXT,
  "asp_registrado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rrhh_asistencias_empleado_fecha_key" UNIQUE ("asp_empleado_id", "asp_fecha")
);
CREATE INDEX IF NOT EXISTS "rrhh_asistencias_fecha_idx" ON "rrhh_asistencias"("asp_fecha");

CREATE TABLE IF NOT EXISTS "rrhh_saldos_vacacion" (
  "svp_id" SERIAL PRIMARY KEY,
  "svp_empleado_id" INTEGER NOT NULL REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE,
  "svp_anio" INTEGER NOT NULL,
  "svp_dias_asignados" INTEGER NOT NULL DEFAULT 15,
  "svp_dias_usados" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "rrhh_saldos_vacacion_empleado_anio_key" UNIQUE ("svp_empleado_id", "svp_anio")
);

CREATE TABLE IF NOT EXISTS "rrhh_solicitudes_vacacion" (
  "svp_id" SERIAL PRIMARY KEY,
  "svp_empleado_id" INTEGER NOT NULL REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE,
  "svp_fecha_inicio" DATE NOT NULL,
  "svp_fecha_fin" DATE NOT NULL,
  "svp_dias_solicitados" INTEGER NOT NULL,
  "svp_estado" TEXT NOT NULL DEFAULT 'pendiente',
  "svp_motivo" TEXT,
  "svp_solicitado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "rrhh_solicitudes_vacacion_empleado_estado_idx" ON "rrhh_solicitudes_vacacion"("svp_empleado_id", "svp_estado");

