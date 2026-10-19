-- DropForeignKey
ALTER TABLE "estudios_dicom" DROP CONSTRAINT "estudios_dicom_edc_solicitud_imagen_id_fkey";

-- AlterTable
ALTER TABLE "configuracion_interoperabilidad" ADD COLUMN     "cfi_dicom_ae_title_local" TEXT,
ADD COLUMN     "cfi_dicom_habilitado" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "estudios_dicom" ALTER COLUMN "edc_solicitud_imagen_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "instancias_dicom" (
    "ind_id" SERIAL NOT NULL,
    "ind_estudio_dicom_id" INTEGER NOT NULL,
    "ind_series_instance_uid" TEXT NOT NULL,
    "ind_sop_instance_uid" TEXT NOT NULL,
    "ind_ruta_archivo" TEXT NOT NULL,
    "ind_tamanio_bytes" INTEGER NOT NULL,
    "ind_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instancias_dicom_pkey" PRIMARY KEY ("ind_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "instancias_dicom_ind_sop_instance_uid_key" ON "instancias_dicom"("ind_sop_instance_uid");

-- AddForeignKey
ALTER TABLE "estudios_dicom" ADD CONSTRAINT "estudios_dicom_edc_solicitud_imagen_id_fkey" FOREIGN KEY ("edc_solicitud_imagen_id") REFERENCES "solicitudes_imagen"("sim_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "instancias_dicom" ADD CONSTRAINT "instancias_dicom_ind_estudio_dicom_id_fkey" FOREIGN KEY ("ind_estudio_dicom_id") REFERENCES "estudios_dicom"("edc_id") ON DELETE RESTRICT ON UPDATE CASCADE;

