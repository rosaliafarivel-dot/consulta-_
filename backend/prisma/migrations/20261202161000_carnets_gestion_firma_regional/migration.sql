BEGIN;

ALTER TABLE "carnets_emitidos"
  ADD COLUMN "cae_gestion" INTEGER,
  ADD COLUMN "cae_numero" INTEGER;

WITH anteriores AS (
  SELECT "cae_titular_persona_id", "cae_operacion_id", "cae_persona_id",
    EXTRACT(YEAR FROM "cae_emitido_en" AT TIME ZONE 'UTC' AT TIME ZONE 'America/La_Paz')::INTEGER AS gestion
  FROM "carnets_emitidos"
), numerados AS (
  SELECT *, ROW_NUMBER() OVER (
    PARTITION BY gestion
    ORDER BY e."cae_emitido_en", a."cae_titular_persona_id", a."cae_operacion_id", a."cae_persona_id"
  )::INTEGER AS numero
  FROM anteriores a JOIN "carnets_emitidos" e
    USING ("cae_titular_persona_id", "cae_operacion_id", "cae_persona_id")
)
UPDATE "carnets_emitidos" e
  SET "cae_gestion" = n.gestion, "cae_numero" = n.numero
  FROM numerados n
  WHERE (e."cae_titular_persona_id", e."cae_operacion_id", e."cae_persona_id") =
        (n."cae_titular_persona_id", n."cae_operacion_id", n."cae_persona_id");

ALTER TABLE "carnets_emitidos"
  ALTER COLUMN "cae_gestion" SET NOT NULL,
  ALTER COLUMN "cae_numero" SET NOT NULL;

CREATE UNIQUE INDEX "carnets_emitidos_cae_gestion_cae_numero_key"
  ON "carnets_emitidos" ("cae_gestion", "cae_numero");

CREATE TABLE "correlativos_carnet" (
  "ccg_gestion" INTEGER PRIMARY KEY,
  "ccg_ultimo_numero" INTEGER NOT NULL
);

INSERT INTO "correlativos_carnet"
SELECT "cae_gestion", MAX("cae_numero")
FROM "carnets_emitidos"
GROUP BY "cae_gestion";

CREATE TABLE "firmas_regionales_carnet" (
  "frc_clave" TEXT PRIMARY KEY,
  "frc_regional" TEXT NOT NULL,
  "frc_jefe_medico" TEXT NOT NULL,
  "frc_firma_mime" TEXT NOT NULL,
  "frc_firma" BYTEA NOT NULL,
  "frc_actualizado_por" INTEGER NOT NULL,
  "frc_actualizado_en" TIMESTAMP(3) NOT NULL
);

CREATE INDEX "carnets_emitidos_cae_sede_id_cae_gestion_cae_numero_idx"
  ON "carnets_emitidos" ("cae_sede_id", "cae_gestion", "cae_numero");

COMMIT;
