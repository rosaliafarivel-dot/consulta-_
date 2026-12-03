BEGIN;

CREATE TYPE "EstadoDocumentoEmitido" AS ENUM ('VIGENTE', 'SUSTITUIDO', 'ANULADO');

CREATE TABLE "expedientes_documentales" (
    "id" SERIAL PRIMARY KEY,
    "uuid" UUID NOT NULL UNIQUE,
    "codigo" TEXT NOT NULL UNIQUE,
    "origen" TEXT NOT NULL,
    "referencia" TEXT NOT NULL,
    "empresa_id" INTEGER REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "gestion" INTEGER,
    "periodo" TEXT,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE ("origen", "referencia")
);
CREATE INDEX "expedientes_documentales_empresa_id_idx" ON "expedientes_documentales" ("empresa_id");

CREATE TABLE "documentos_emitidos" (
    "id" SERIAL PRIMARY KEY,
    "uuid" UUID NOT NULL UNIQUE,
    "codigo" TEXT NOT NULL UNIQUE,
    "expediente_id" INTEGER NOT NULL REFERENCES "expedientes_documentales"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "revision_origen" TEXT NOT NULL,
    "version" INTEGER NOT NULL CHECK ("version" > 0),
    "anterior_id" INTEGER REFERENCES "documentos_emitidos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "sha256" CHAR(64) NOT NULL CHECK ("sha256" ~ '^[a-f0-9]{64}$'),
    "contenido" BYTEA NOT NULL,
    "nombre" TEXT NOT NULL,
    "usuario_id" INTEGER REFERENCES "usuarios"("srs_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "emisor" TEXT NOT NULL,
    "emitido_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "estado" "EstadoDocumentoEmitido" NOT NULL DEFAULT 'VIGENTE',
    UNIQUE ("expediente_id", "tipo", "version"),
    UNIQUE ("expediente_id", "tipo", "revision_origen")
);
CREATE INDEX "documentos_emitidos_usuario_id_idx" ON "documentos_emitidos" ("usuario_id");
CREATE INDEX "documentos_emitidos_anterior_id_idx" ON "documentos_emitidos" ("anterior_id");
CREATE UNIQUE INDEX "documentos_emitidos_version_vigente_key"
    ON "documentos_emitidos" ("expediente_id", "tipo") WHERE "estado" = 'VIGENTE';

CREATE TABLE "movimientos_documentales" (
    "id" SERIAL PRIMARY KEY,
    "documento_id" INTEGER NOT NULL REFERENCES "documentos_emitidos"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "usuario_id" INTEGER REFERENCES "usuarios"("srs_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "estado_previo" "EstadoDocumentoEmitido" NOT NULL,
    "estado_nuevo" "EstadoDocumentoEmitido" NOT NULL,
    "motivo" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "movimientos_documentales_documento_id_fecha_idx" ON "movimientos_documentales" ("documento_id", "fecha");
CREATE INDEX "movimientos_documentales_usuario_id_idx" ON "movimientos_documentales" ("usuario_id");

CREATE FUNCTION proteger_documento_emitido() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'El registro documental conserva el PDF original';
    END IF;
    IF (NEW.id, NEW.uuid, NEW.codigo, NEW.expediente_id, NEW.tipo, NEW.titulo, NEW.revision_origen,
        NEW.version, NEW.anterior_id, NEW.sha256, NEW.contenido, NEW.nombre, NEW.usuario_id, NEW.emisor, NEW.emitido_en)
        IS DISTINCT FROM
       (OLD.id, OLD.uuid, OLD.codigo, OLD.expediente_id, OLD.tipo, OLD.titulo, OLD.revision_origen,
        OLD.version, OLD.anterior_id, OLD.sha256, OLD.contenido, OLD.nombre, OLD.usuario_id, OLD.emisor, OLD.emitido_en) THEN
        RAISE EXCEPTION 'Los datos de la emisión son inmutables';
    END IF;
    IF NEW.estado IS DISTINCT FROM OLD.estado AND
        (OLD.estado = 'ANULADO' OR NEW.estado = 'VIGENTE') THEN
        RAISE EXCEPTION 'La transición documental no es válida';
    END IF;
    RETURN NEW;
END
$$;
CREATE TRIGGER "documentos_emitidos_inmutables"
    BEFORE UPDATE OR DELETE ON "documentos_emitidos"
    FOR EACH ROW EXECUTE FUNCTION proteger_documento_emitido();

COMMIT;
