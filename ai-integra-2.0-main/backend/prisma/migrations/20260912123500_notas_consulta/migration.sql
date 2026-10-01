-- CreateTable
CREATE TABLE "notas_consulta" (
    "ntc_id" SERIAL NOT NULL,
    "ntc_paciente_id" INTEGER,
    "ntc_reserva_id" INTEGER,
    "ntc_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ntc_subjetivo" TEXT,
    "ntc_objetivo" TEXT,
    "ntc_analisis" TEXT,
    "ntc_plan" TEXT,
    "ntc_diagnostico_id" INTEGER,
    "ntc_diagnostico_tipo" TEXT,
    "ntc_indicaciones" TEXT,
    "ntc_peso" DOUBLE PRECISION,
    "ntc_talla" DOUBLE PRECISION,
    "ntc_temperatura" DOUBLE PRECISION,
    "ntc_presion_arterial" TEXT,
    "ntc_saturacion" DOUBLE PRECISION,
    "ntc_frecuencia_cardiaca" DOUBLE PRECISION,
    "ntc_frecuencia_respiratoria" DOUBLE PRECISION,

    CONSTRAINT "notas_consulta_pkey" PRIMARY KEY ("ntc_id")
);

