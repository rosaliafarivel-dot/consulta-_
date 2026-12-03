CREATE TABLE "carnets_emitidos" (
  "cae_titular_persona_id" INTEGER NOT NULL,
  "cae_operacion_id" TEXT NOT NULL,
  "cae_persona_id" INTEGER NOT NULL,
  "cae_usuario_id" INTEGER NOT NULL,
  "cae_sede_id" INTEGER NOT NULL,
  "cae_emitido_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "carnets_emitidos_pkey" PRIMARY KEY ("cae_titular_persona_id", "cae_operacion_id", "cae_persona_id"),
  CONSTRAINT "carnets_emitidos_cae_titular_persona_id_fkey" FOREIGN KEY ("cae_titular_persona_id")
    REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "carnets_emitidos_cae_persona_id_fkey" FOREIGN KEY ("cae_persona_id")
    REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "carnets_emitidos_cae_titular_persona_id_cae_emitido_en_idx"
  ON "carnets_emitidos"("cae_titular_persona_id", "cae_emitido_en");
