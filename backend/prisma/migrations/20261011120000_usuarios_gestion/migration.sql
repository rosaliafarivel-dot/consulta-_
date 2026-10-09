-- Gestión de usuarios: foto de perfil, zonas de activos fijos y excepciones de módulo por usuario.

-- CreateTable
CREATE TABLE "usuarios_fotos" (
    "ufo_usuario_id" INTEGER NOT NULL,
    "ufo_mime" TEXT NOT NULL,
    "ufo_datos" BYTEA NOT NULL,
    "ufo_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "usuarios_fotos_pkey" PRIMARY KEY ("ufo_usuario_id")
);

-- CreateTable
CREATE TABLE "usuarios_zonas" (
    "uzn_id" SERIAL NOT NULL,
    "uzn_usuario_id" INTEGER NOT NULL,
    "uzn_zona_id" INTEGER NOT NULL,

    CONSTRAINT "usuarios_zonas_pkey" PRIMARY KEY ("uzn_id")
);

-- CreateTable
CREATE TABLE "usuarios_modulos" (
    "umo_id" SERIAL NOT NULL,
    "umo_usuario_id" INTEGER NOT NULL,
    "umo_modulo_id" INTEGER NOT NULL,
    "umo_permitido" BOOLEAN NOT NULL,

    CONSTRAINT "usuarios_modulos_pkey" PRIMARY KEY ("umo_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_zonas_usuario_zona_key" ON "usuarios_zonas"("uzn_usuario_id", "uzn_zona_id");

-- CreateIndex
CREATE INDEX "usuarios_zonas_zona_idx" ON "usuarios_zonas"("uzn_zona_id");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_modulos_usuario_modulo_key" ON "usuarios_modulos"("umo_usuario_id", "umo_modulo_id");

-- AddForeignKey
ALTER TABLE "usuarios_fotos" ADD CONSTRAINT "usuarios_fotos_ufo_usuario_id_fkey" FOREIGN KEY ("ufo_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuarios_zonas" ADD CONSTRAINT "usuarios_zonas_uzn_usuario_id_fkey" FOREIGN KEY ("uzn_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuarios_zonas" ADD CONSTRAINT "usuarios_zonas_uzn_zona_id_fkey" FOREIGN KEY ("uzn_zona_id") REFERENCES "activos_zonas"("azn_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuarios_modulos" ADD CONSTRAINT "usuarios_modulos_umo_usuario_id_fkey" FOREIGN KEY ("umo_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuarios_modulos" ADD CONSTRAINT "usuarios_modulos_umo_modulo_id_fkey" FOREIGN KEY ("umo_modulo_id") REFERENCES "modulos"("mdl_id") ON DELETE CASCADE ON UPDATE CASCADE;
