-- CreateTable
CREATE TABLE "eventos_dicom" (
    "evd_id" SERIAL NOT NULL,
    "evd_study_instance_uid" TEXT,
    "evd_sop_instance_uid" TEXT,
    "evd_estado" TEXT NOT NULL,
    "evd_emparejado" BOOLEAN NOT NULL DEFAULT false,
    "evd_motivo" TEXT,
    "evd_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eventos_dicom_pkey" PRIMARY KEY ("evd_id")
);

