CREATE TABLE "gestion_representantes_pagador" (
  "declaracionId" TEXT NOT NULL REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "tipo" TEXT NOT NULL CHECK ("tipo" IN ('TRABAJADOR', 'OTRO')),
  "personaId" INTEGER,
  "nombre" TEXT NOT NULL,
  "documento" TEXT NOT NULL,
  "complemento" TEXT,
  "actor" TEXT NOT NULL,
  "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("declaracionId", "version"),
  CHECK (("tipo" = 'TRABAJADOR') = ("personaId" IS NOT NULL))
);
