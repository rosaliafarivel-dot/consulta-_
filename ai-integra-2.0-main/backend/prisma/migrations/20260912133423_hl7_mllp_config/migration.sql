-- AlterTable
ALTER TABLE "hl7_mensajes" ADD COLUMN     "hl7_enviado_en" TIMESTAMP(3),
ADD COLUMN     "hl7_estado" TEXT NOT NULL DEFAULT 'pendiente',
ADD COLUMN     "hl7_intentos" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "hl7_ultimo_error" TEXT;

-- CreateTable
CREATE TABLE "configuracion_interoperabilidad" (
    "cfi_id" SERIAL NOT NULL,
    "cfi_hl7_habilitado" BOOLEAN NOT NULL DEFAULT false,
    "cfi_hl7_host" TEXT,
    "cfi_hl7_puerto" INTEGER,
    "cfi_hl7_timeout_ms" INTEGER NOT NULL DEFAULT 5000,
    "cfi_actualizado_en" TIMESTAMP(3) NOT NULL,
    "cfi_actualizado_por" INTEGER,

    CONSTRAINT "configuracion_interoperabilidad_pkey" PRIMARY KEY ("cfi_id")
);

