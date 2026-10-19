-- CreateTable
CREATE TABLE "estudios_dicom" (
    "edc_id" SERIAL NOT NULL,
    "edc_solicitud_imagen_id" INTEGER NOT NULL,
    "edc_study_instance_uid" TEXT NOT NULL,
    "edc_accession_number" TEXT NOT NULL,
    "edc_modality" TEXT NOT NULL,
    "edc_patient_id" TEXT NOT NULL,
    "edc_study_date" DATE NOT NULL,
    "edc_study_description" TEXT NOT NULL,
    "edc_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "estudios_dicom_pkey" PRIMARY KEY ("edc_id")
);

-- CreateTable
CREATE TABLE "consentimientos_acceso" (
    "cac_id" SERIAL NOT NULL,
    "cac_asegurado_id" INTEGER NOT NULL,
    "cac_otorgado_por" TEXT NOT NULL,
    "cac_alcance" TEXT NOT NULL,
    "cac_expiracion" TIMESTAMP(3) NOT NULL,
    "cac_estado" TEXT NOT NULL DEFAULT 'pendiente',
    "cac_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consentimientos_acceso_pkey" PRIMARY KEY ("cac_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "estudios_dicom_edc_solicitud_imagen_id_key" ON "estudios_dicom"("edc_solicitud_imagen_id");

-- CreateIndex
CREATE UNIQUE INDEX "estudios_dicom_edc_study_instance_uid_key" ON "estudios_dicom"("edc_study_instance_uid");

-- CreateIndex
CREATE UNIQUE INDEX "estudios_dicom_edc_accession_number_key" ON "estudios_dicom"("edc_accession_number");

-- AddForeignKey
ALTER TABLE "estudios_dicom" ADD CONSTRAINT "estudios_dicom_edc_solicitud_imagen_id_fkey" FOREIGN KEY ("edc_solicitud_imagen_id") REFERENCES "solicitudes_imagen"("sim_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consentimientos_acceso" ADD CONSTRAINT "consentimientos_acceso_cac_asegurado_id_fkey" FOREIGN KEY ("cac_asegurado_id") REFERENCES "asegurados"("sgr_id") ON DELETE RESTRICT ON UPDATE CASCADE;
