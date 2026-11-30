-- CreateTable
CREATE TABLE "personas_fotos" (
    "fot_persona_id" INTEGER NOT NULL,
    "fot_mime" TEXT NOT NULL,
    "fot_datos" BYTEA NOT NULL,
    "fot_actualizado_en" TIMESTAMP(3) NOT NULL,
    "fot_actualizado_por" INTEGER,

    CONSTRAINT "personas_fotos_pkey" PRIMARY KEY ("fot_persona_id")
);

-- AddForeignKey
ALTER TABLE "personas_fotos" ADD CONSTRAINT "personas_fotos_fot_persona_id_fkey" FOREIGN KEY ("fot_persona_id") REFERENCES "personas"("per_id") ON DELETE CASCADE ON UPDATE CASCADE;
