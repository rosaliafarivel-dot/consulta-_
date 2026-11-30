BEGIN;

-- DropIndex
DROP INDEX "notas_cargo_nca_nota_aviso_id_key";

-- AlterTable
ALTER TABLE "notas_cargo" ADD COLUMN     "nca_periodo_mora" VARCHAR(7);

-- CreateTable
CREATE TABLE "mora_cortes" (
    "id" SERIAL NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "fecha" DATE NOT NULL,
    "revision" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    "huella" TEXT NOT NULL,
    "completo" BOOLEAN NOT NULL,
    "total" DECIMAL(18,2) NOT NULL,
    "actualizado" DECIMAL(18,2) NOT NULL,
    "congelado" DECIMAL(18,2) NOT NULL,
    "registrado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mora_cortes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mora_cortes_periodos" (
    "id" SERIAL NOT NULL,
    "corteId" INTEGER NOT NULL,
    "periodo" VARCHAR(7) NOT NULL,
    "planillaId" INTEGER,
    "total" DECIMAL(18,2),
    "datos" JSONB NOT NULL,

    CONSTRAINT "mora_cortes_periodos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mora_congelamientos" (
    "id" SERIAL NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "corteId" INTEGER NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "responsable" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "registrado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "motivo" TEXT NOT NULL,
    "referencia" TEXT,
    "nombreArchivo" TEXT,
    "respaldo" BYTEA,
    "total" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "mora_congelamientos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mora_congelamientos_periodos" (
    "empresaId" INTEGER NOT NULL,
    "periodo" VARCHAR(7) NOT NULL,
    "congelamientoId" INTEGER NOT NULL,
    "periodoCorteId" INTEGER NOT NULL,
    "total" DECIMAL(18,2) NOT NULL,
    "datos" JSONB NOT NULL,

    CONSTRAINT "mora_congelamientos_periodos_pkey" PRIMARY KEY ("empresaId","periodo")
);

-- CreateIndex
CREATE UNIQUE INDEX "mora_cortes_empresaId_fecha_revision_key" ON "mora_cortes"("empresaId", "fecha", "revision");

-- CreateIndex
CREATE INDEX "mora_cortes_periodos_planillaId_idx" ON "mora_cortes_periodos"("planillaId");

-- CreateIndex
CREATE UNIQUE INDEX "mora_cortes_periodos_corteId_periodo_key" ON "mora_cortes_periodos"("corteId", "periodo");

-- CreateIndex
CREATE INDEX "mora_congelamientos_empresaId_fecha_idx" ON "mora_congelamientos"("empresaId", "fecha");

-- CreateIndex
CREATE INDEX "mora_congelamientos_corteId_idx" ON "mora_congelamientos"("corteId");

-- CreateIndex
CREATE INDEX "mora_congelamientos_usuarioId_idx" ON "mora_congelamientos"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "mora_congelamientos_id_empresaId_key" ON "mora_congelamientos"("id", "empresaId");

-- CreateIndex
CREATE INDEX "mora_congelamientos_periodos_congelamientoId_empresaId_idx" ON "mora_congelamientos_periodos"("congelamientoId", "empresaId");

-- CreateIndex
CREATE INDEX "mora_congelamientos_periodos_periodoCorteId_idx" ON "mora_congelamientos_periodos"("periodoCorteId");

-- CreateIndex
CREATE UNIQUE INDEX "notas_cargo_nca_nota_aviso_id_nca_periodo_mora_key" ON "notas_cargo"("nca_nota_aviso_id", "nca_periodo_mora");

-- AddForeignKey
ALTER TABLE "mora_cortes" ADD CONSTRAINT "mora_cortes_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_cortes_periodos" ADD CONSTRAINT "mora_cortes_periodos_corteId_fkey" FOREIGN KEY ("corteId") REFERENCES "mora_cortes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_cortes_periodos" ADD CONSTRAINT "mora_cortes_periodos_planillaId_fkey" FOREIGN KEY ("planillaId") REFERENCES "planillas_salarios"("pls_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_congelamientos" ADD CONSTRAINT "mora_congelamientos_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_congelamientos" ADD CONSTRAINT "mora_congelamientos_corteId_fkey" FOREIGN KEY ("corteId") REFERENCES "mora_cortes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_congelamientos" ADD CONSTRAINT "mora_congelamientos_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("srs_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_congelamientos_periodos" ADD CONSTRAINT "mora_congelamientos_periodos_congelamientoId_empresaId_fkey" FOREIGN KEY ("congelamientoId", "empresaId") REFERENCES "mora_congelamientos"("id", "empresaId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_congelamientos_periodos" ADD CONSTRAINT "mora_congelamientos_periodos_periodoCorteId_fkey" FOREIGN KEY ("periodoCorteId") REFERENCES "mora_cortes_periodos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "mora_cortes" ADD CONSTRAINT "mora_cortes_importes_check"
  CHECK ("revision" > 0 AND "actualizado" >= 0 AND "congelado" >= 0 AND "total" = "actualizado" + "congelado");
ALTER TABLE "mora_congelamientos_periodos" ADD CONSTRAINT "mora_importe_congelado_check" CHECK ("total" > 0);

CREATE FUNCTION mora_rechazar_cambio_historico() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'El registro de mora es inalterable. Una corrección requiere un nuevo corte.';
END;
$$;

CREATE TRIGGER mora_cortes_inmutables BEFORE UPDATE OR DELETE ON "mora_cortes"
  FOR EACH ROW EXECUTE FUNCTION mora_rechazar_cambio_historico();
CREATE TRIGGER mora_cortes_periodos_inmutables BEFORE UPDATE OR DELETE ON "mora_cortes_periodos"
  FOR EACH ROW EXECUTE FUNCTION mora_rechazar_cambio_historico();
CREATE TRIGGER mora_congelamientos_inmutables BEFORE UPDATE OR DELETE ON "mora_congelamientos"
  FOR EACH ROW EXECUTE FUNCTION mora_rechazar_cambio_historico();
CREATE TRIGGER mora_congelamientos_periodos_inmutables BEFORE UPDATE OR DELETE ON "mora_congelamientos_periodos"
  FOR EACH ROW EXECUTE FUNCTION mora_rechazar_cambio_historico();

COMMIT;

