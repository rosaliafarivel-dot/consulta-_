-- CreateTable
CREATE TABLE "menu_rol" (
    "mns_id" INTEGER NOT NULL,
    "rls_id" INTEGER NOT NULL,

    CONSTRAINT "menu_rol_pkey" PRIMARY KEY ("mns_id","rls_id")
);

-- AddForeignKey
ALTER TABLE "menu_rol" ADD CONSTRAINT "menu_rol_mns_id_fkey" FOREIGN KEY ("mns_id") REFERENCES "menus"("mns_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_rol" ADD CONSTRAINT "menu_rol_rls_id_fkey" FOREIGN KEY ("rls_id") REFERENCES "roles"("rls_id") ON DELETE CASCADE ON UPDATE CASCADE;
