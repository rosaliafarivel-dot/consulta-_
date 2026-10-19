-- CreateTable
CREATE TABLE "roles" (
    "rls_id" SERIAL NOT NULL,
    "rls_nombre" TEXT NOT NULL,
    "rls_codigo" TEXT NOT NULL,
    "rls_descripcion" TEXT,
    "rls_estado" TEXT NOT NULL DEFAULT 'activo',

    CONSTRAINT "roles_pkey" PRIMARY KEY ("rls_id")
);

-- CreateTable
CREATE TABLE "usuarios" (
    "srs_id" SERIAL NOT NULL,
    "srs_nombre" TEXT NOT NULL,
    "srs_apellido" TEXT NOT NULL,
    "srs_email" TEXT NOT NULL,
    "srs_usuario" TEXT NOT NULL,
    "srs_password_hash" TEXT NOT NULL,
    "srs_rol_id" INTEGER NOT NULL,
    "srs_establecimiento_id" INTEGER,
    "srs_estado" TEXT NOT NULL DEFAULT 'activo',
    "srs_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("srs_id")
);

-- CreateTable
CREATE TABLE "modulos" (
    "mdl_id" SERIAL NOT NULL,
    "mdl_nombre" TEXT NOT NULL,
    "mdl_descripcion" TEXT,
    "mdl_icono" TEXT,
    "mdl_ruta" TEXT NOT NULL,
    "mdl_orden" INTEGER NOT NULL DEFAULT 0,
    "mdl_color" TEXT,
    "mdl_activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "modulos_pkey" PRIMARY KEY ("mdl_id")
);

-- CreateTable
CREATE TABLE "modulo_rol" (
    "mdl_id" INTEGER NOT NULL,
    "rls_id" INTEGER NOT NULL,

    CONSTRAINT "modulo_rol_pkey" PRIMARY KEY ("mdl_id","rls_id")
);

-- CreateTable
CREATE TABLE "menus" (
    "mns_id" SERIAL NOT NULL,
    "mns_modulo_id" INTEGER NOT NULL,
    "mns_nombre" TEXT NOT NULL,
    "mns_icono" TEXT,
    "mns_ruta" TEXT NOT NULL,
    "mns_padre_id" INTEGER,
    "mns_orden" INTEGER NOT NULL DEFAULT 0,
    "mns_activo" BOOLEAN NOT NULL DEFAULT true,
    "mns_grupo" TEXT,

    CONSTRAINT "menus_pkey" PRIMARY KEY ("mns_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roles_rls_codigo_key" ON "roles"("rls_codigo");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_srs_email_key" ON "usuarios"("srs_email");

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_srs_usuario_key" ON "usuarios"("srs_usuario");

-- AddForeignKey
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_srs_rol_id_fkey" FOREIGN KEY ("srs_rol_id") REFERENCES "roles"("rls_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "modulo_rol" ADD CONSTRAINT "modulo_rol_mdl_id_fkey" FOREIGN KEY ("mdl_id") REFERENCES "modulos"("mdl_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "modulo_rol" ADD CONSTRAINT "modulo_rol_rls_id_fkey" FOREIGN KEY ("rls_id") REFERENCES "roles"("rls_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menus" ADD CONSTRAINT "menus_mns_modulo_id_fkey" FOREIGN KEY ("mns_modulo_id") REFERENCES "modulos"("mdl_id") ON DELETE CASCADE ON UPDATE CASCADE;
