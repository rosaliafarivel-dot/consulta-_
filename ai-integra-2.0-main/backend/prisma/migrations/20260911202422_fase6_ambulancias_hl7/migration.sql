-- CreateTable
CREATE TABLE "ambulancias" (
    "amb_id" SERIAL NOT NULL,
    "amb_placa" TEXT NOT NULL,
    "amb_marca" TEXT NOT NULL,
    "amb_modelo" TEXT NOT NULL,
    "amb_anio" INTEGER NOT NULL,
    "amb_tipo" TEXT NOT NULL,
    "amb_establecimiento_id" INTEGER NOT NULL,
    "amb_estado" TEXT NOT NULL DEFAULT 'disponible',
    "amb_numero_chasis" TEXT,
    "amb_numero_motor" TEXT,
    "amb_capacidad_pacientes" INTEGER NOT NULL DEFAULT 1,
    "amb_equipamiento" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "amb_kilometraje" INTEGER,
    "amb_fecha_adquisicion" DATE,
    "amb_fecha_ultimo_mantenimiento" DATE,
    "amb_fecha_proximo_mantenimiento" DATE,

    CONSTRAINT "ambulancias_pkey" PRIMARY KEY ("amb_id")
);

-- CreateTable
CREATE TABLE "personal_ambulancia" (
    "pam_id" SERIAL NOT NULL,
    "pam_ci" TEXT NOT NULL,
    "pam_nombre" TEXT NOT NULL,
    "pam_apellido_paterno" TEXT NOT NULL,
    "pam_apellido_materno" TEXT NOT NULL,
    "pam_tipo" TEXT NOT NULL,
    "pam_especialidad" TEXT,
    "pam_licencia_conducir" TEXT,
    "pam_telefono" TEXT,
    "pam_establecimiento_id" INTEGER NOT NULL,
    "pam_estado" TEXT NOT NULL DEFAULT 'activo',

    CONSTRAINT "personal_ambulancia_pkey" PRIMARY KEY ("pam_id")
);

-- CreateTable
CREATE TABLE "ambulancia_programacion" (
    "apg_id" SERIAL NOT NULL,
    "apg_ambulancia_id" INTEGER NOT NULL,
    "apg_dia_semana" TEXT NOT NULL,
    "apg_hora_inicio" TEXT NOT NULL,
    "apg_hora_fin" TEXT NOT NULL,
    "apg_personal_ids" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "apg_activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ambulancia_programacion_pkey" PRIMARY KEY ("apg_id")
);

-- CreateTable
CREATE TABLE "hl7_mensajes" (
    "hl7_id" SERIAL NOT NULL,
    "hl7_tipo" TEXT NOT NULL,
    "hl7_entidad_tipo" TEXT NOT NULL,
    "hl7_entidad_id" INTEGER NOT NULL,
    "hl7_contenido" TEXT NOT NULL,
    "hl7_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hl7_mensajes_pkey" PRIMARY KEY ("hl7_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ambulancias_amb_placa_key" ON "ambulancias"("amb_placa");

-- CreateIndex
CREATE UNIQUE INDEX "personal_ambulancia_pam_ci_key" ON "personal_ambulancia"("pam_ci");

-- AddForeignKey
ALTER TABLE "ambulancias" ADD CONSTRAINT "ambulancias_amb_establecimiento_id_fkey" FOREIGN KEY ("amb_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "personal_ambulancia" ADD CONSTRAINT "personal_ambulancia_pam_establecimiento_id_fkey" FOREIGN KEY ("pam_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ambulancia_programacion" ADD CONSTRAINT "ambulancia_programacion_apg_ambulancia_id_fkey" FOREIGN KEY ("apg_ambulancia_id") REFERENCES "ambulancias"("amb_id") ON DELETE CASCADE ON UPDATE CASCADE;
