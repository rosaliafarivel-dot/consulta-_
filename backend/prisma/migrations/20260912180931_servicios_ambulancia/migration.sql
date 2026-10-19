-- CreateTable
CREATE TABLE "servicios_ambulancia" (
    "sva_id" SERIAL NOT NULL,
    "sva_ambulancia_id" INTEGER NOT NULL,
    "sva_personal_id" INTEGER,
    "sva_tipo_servicio" TEXT NOT NULL,
    "sva_paciente" TEXT NOT NULL,
    "sva_ci" TEXT,
    "sva_triaje_id" INTEGER,
    "sva_origen" TEXT NOT NULL,
    "sva_destino" TEXT NOT NULL,
    "sva_fecha_salida" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sva_fecha_llegada" TIMESTAMP(3),
    "sva_estado" TEXT NOT NULL DEFAULT 'en_curso',
    "sva_observaciones" TEXT,
    "sva_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "servicios_ambulancia_pkey" PRIMARY KEY ("sva_id")
);

-- AddForeignKey
ALTER TABLE "servicios_ambulancia" ADD CONSTRAINT "servicios_ambulancia_sva_ambulancia_id_fkey" FOREIGN KEY ("sva_ambulancia_id") REFERENCES "ambulancias"("amb_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "servicios_ambulancia" ADD CONSTRAINT "servicios_ambulancia_sva_personal_id_fkey" FOREIGN KEY ("sva_personal_id") REFERENCES "personal_ambulancia"("pam_id") ON DELETE SET NULL ON UPDATE CASCADE;

