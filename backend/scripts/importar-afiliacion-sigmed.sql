\set ON_ERROR_STOP on
\set VERBOSITY terse
\timing on
BEGIN;
-- The importer is only for the consolidated local INTEGRA, not branch replicas.
DO $$ BEGIN
 IF current_database() <> 'integra' THEN RAISE EXCEPTION 'Base de destino inesperada'; END IF;
 IF EXISTS (SELECT 1 FROM padron_legado WHERE pld_legado_id < 0 AND coalesce(pld_datos->>'origen','') <> 'SIGMED.afinal') THEN RAISE EXCEPTION 'Espacio de IDs de origen ocupado'; END IF;
END $$;
LOCK TABLE personas, padron_legado, afiliaciones, relaciones_familiares, empresas IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE regiones AS
 SELECT v.regional,e.stb_id AS sede FROM (VALUES
 ('LA PAZ','Regional La Paz / Sopocachi'),('COCHABAMBA','Regional Cochabamba'),('SANTA CRUZ','Regional Santa Cruz'),('ORURO','Regional Oruro'),('POTOSI','Regional Potosí'),('SUCRE','Regional Chuquisaca'),('TARIJA','Regional Tarija'),('TRINIDAD','Regional Beni'),('COBIJA','Regional Pando'),('TUPIZA','Regional Tupiza'),('RIBERALTA','Regional Riberalta')
 ) AS v(regional,nombre) JOIN establecimientos e ON e.stb_nombre=v.nombre||' - Caja de Salud de Caminos y R.A.' AND e.stb_estado='activo';
ALTER TABLE regiones ADD PRIMARY KEY(regional);
DO $$ BEGIN IF (SELECT count(*) FROM regiones)<>11 THEN RAISE EXCEPTION 'Se requieren exactamente las once regionales activas'; END IF; END $$;
CREATE TEMP TABLE sp (id int primary key, regional text, tipo text, doc text, comp text, exp text, nombres text, paterno text, materno text, nacimiento date, sexo text, nacionalidad text, civil text, telefono text, movil text, direccion text, matricula text, mat_legada text, rol text, estado text, rechazo text, datos jsonb);
CREATE TEMP TABLE se (nit text primary key, nombre text, patronal text, regional text, codigo_regional text, tipo text, direccion text, telefono text, sector text, estado text, fecha date, constitucion date, representante text, telefono_rep text, correo text);
CREATE TEMP TABLE sa (persona int, regional text, nit text, patronal text, condicion text, detalle text, salario numeric(14,2), cargo text, inicio date, fin date, estado text);
CREATE TEMP TABLE sr (titular int, beneficiario int, regional text, parentesco text, inicio date, fin date, parentesco_origen text, estado text);
\copy sp FROM 'backups/sigmed-20261126/personas.csv' WITH (FORMAT csv, ENCODING 'UTF8')
\copy se FROM 'backups/sigmed-20261126/empresas.csv' WITH (FORMAT csv, ENCODING 'UTF8')
\copy sa FROM 'backups/sigmed-20261126/afiliaciones.csv' WITH (FORMAT csv, ENCODING 'UTF8')
\copy sr FROM 'backups/sigmed-20261126/relaciones.csv' WITH (FORMAT csv, ENCODING 'UTF8')
DO $$ BEGIN IF (SELECT count(*) FROM sp)<>200687 THEN RAISE EXCEPTION 'Cantidad de filas de origen inesperada'; END IF; END $$;
CREATE INDEX ON sp (tipo,doc,comp);
CREATE INDEX ON sp (mat_legada);
ANALYZE sp;
-- Preserve any INTEGRA identity already present; do not overwrite or merge.
CREATE TEMP TABLE conflictos AS
 SELECT s.id,min(p.per_id) AS persona_existente FROM sp s JOIN personas p ON
 (s.doc IS NOT NULL AND p.per_tipo_documento=s.tipo AND upper(trim(p.per_numero_documento))=s.doc AND coalesce(upper(trim(p.per_complemento)),'')=coalesce(s.comp,''))
 OR (s.mat_legada IS NOT NULL AND upper(trim(p.per_matricula))=s.mat_legada)
 GROUP BY s.id;
ALTER TABLE conflictos ADD PRIMARY KEY(id);
CREATE TEMP TABLE asignadas AS
 SELECT s.id,r.sede,nextval(pg_get_serial_sequence('personas','per_id'))::int AS persona_id
 FROM sp s JOIN regiones r USING(regional) LEFT JOIN conflictos c USING(id)
 WHERE s.rechazo IS NULL AND c.id IS NULL AND NOT EXISTS (SELECT 1 FROM padron_legado p WHERE p.pld_legado_id=-s.id);
ALTER TABLE asignadas ADD PRIMARY KEY(id);
-- Use explicit assigned keys so NULL document/matrícula rows are mapped reliably.
CREATE TEMP TABLE insertadas AS
 WITH ins AS (
 INSERT INTO personas (per_id,per_establecimiento_id,per_tipo_documento,per_numero_documento,per_complemento,per_lugar_expedicion,per_nombres,per_primer_apellido,per_segundo_apellido,per_fecha_nacimiento,per_sexo,per_nacionalidad,per_estado_civil,per_telefono,per_telefono_movil,per_direccion,per_matricula,per_estado_identidad,per_creado_en,per_actualizado_en)
 SELECT a.persona_id,a.sede,s.tipo,s.doc,s.comp,s.exp,s.nombres,s.paterno,s.materno,s.nacimiento,s.sexo,s.nacionalidad,s.civil,s.telefono,s.movil,s.direccion,s.matricula,'PENDIENTE',now(),now()
 FROM asignadas a JOIN sp s USING(id) ON CONFLICT DO NOTHING RETURNING per_id)
 SELECT a.* FROM asignadas a JOIN ins ON ins.per_id=a.persona_id;
ALTER TABLE insertadas ADD PRIMARY KEY(id);
CREATE TEMP TABLE legado_nuevo AS
 WITH ins AS (
 INSERT INTO padron_legado (pld_legado_id,pld_establecimiento_id,pld_persona_id,pld_estado_importacion,pld_motivo_rechazo,pld_detalle_rechazo,pld_coincide_con_persona_id,pld_matricula_legada,pld_tipo_afiliado,pld_estado_legado,pld_datos,pld_importado_en)
 SELECT -s.id,r.sede,i.persona_id,CASE WHEN i.id IS NOT NULL THEN 'IMPORTADO' ELSE 'RECHAZADO' END,
 CASE WHEN i.id IS NOT NULL THEN NULL WHEN c.id IS NOT NULL THEN 'DOCUMENTO_DUPLICADO' ELSE coalesce(s.rechazo,'DATOS_INCOMPLETOS') END,
 CASE WHEN i.id IS NOT NULL THEN NULL WHEN c.id IS NOT NULL THEN 'Posible correspondencia con identidad preexistente; no fusionada' ELSE 'SIGMED: requiere saneamiento de datos de origen' END,
 c.persona_existente,s.mat_legada,s.rol,s.estado,s.datos,now()
 FROM sp s LEFT JOIN regiones r USING(regional) LEFT JOIN insertadas i USING(id) LEFT JOIN conflictos c USING(id)
 ON CONFLICT (pld_legado_id) DO NOTHING RETURNING pld_estado_importacion)
 SELECT * FROM ins;
-- Company NIT and patronal constraints: one legal identity, no artificial NITs.
CREATE TEMP TABLE empresas_nuevas AS
 WITH cand AS (SELECT se.*,count(*) FILTER(WHERE patronal IS NOT NULL) OVER(PARTITION BY patronal) AS np FROM se), ins AS (
 INSERT INTO empresas (mpr_razon_social,mpr_nit,mpr_numero_patronal,mpr_regional_patronal,mpr_tipo_empleador,mpr_direccion,mpr_telefono,mpr_sector,mpr_estado,mpr_fecha_afiliacion,mpr_fecha_constitucion,mpr_representante_legal,mpr_telefono_representante,mpr_correo_oficial)
 SELECT c.nombre,c.nit,CASE WHEN c.np=1 AND NOT EXISTS(SELECT 1 FROM empresas e WHERE e.mpr_numero_patronal=c.patronal) THEN c.patronal END,c.codigo_regional,c.tipo,coalesce(c.direccion,''),coalesce(c.telefono,''),coalesce(c.sector,''),c.estado,c.fecha,c.constitucion,c.representante,c.telefono_rep,c.correo
 FROM cand c ON CONFLICT DO NOTHING RETURNING mpr_id)
 SELECT * FROM ins;
CREATE TEMP TABLE empresas_map AS SELECT s.nit,e.mpr_id FROM se s JOIN empresas e ON e.mpr_nit=s.nit AND upper(trim(e.mpr_razon_social))=s.nombre;
ALTER TABLE empresas_map ADD PRIMARY KEY(nit);
-- A single non-contradictory row per historical interval, and only a current
-- affiliation explicitly marked active by both SIGMED current and detailed tables.
CREATE TEMP TABLE afiliaciones_nuevas AS
 WITH cand AS (SELECT sa.*,count(*) OVER(PARTITION BY persona,inicio,fin) AS n FROM sa), ins AS (
 INSERT INTO afiliaciones (sede_establecimiento_id,afl_persona_id,afl_ente_gestor,afl_empleador_id,afl_condicion,afl_condicion_detalle,afl_numero_patronal,afl_total_ganado,afl_cargo,afl_regional,afl_fecha_inicio,afl_fecha_fin,afl_estado,afl_motivo,afl_creado_en)
 SELECT i.sede,i.persona_id,'Caja de Salud de Caminos y R.A.',e.mpr_id,c.condicion,c.detalle,c.patronal,c.salario,c.cargo,c.regional,c.inicio,c.fin,c.estado,'SIGMED: corte 2026-09-17',now()
 FROM cand c JOIN insertadas i ON i.id=c.persona LEFT JOIN empresas_map e ON e.nit=c.nit
 WHERE c.n=1 AND (c.fin IS NOT NULL OR c.estado='ACTIVA') RETURNING afl_id,afl_persona_id,afl_estado)
 SELECT * FROM ins;
CREATE INDEX ON afiliaciones_nuevas(afl_persona_id,afl_estado);
-- Do not invent certificates or mark family identity as verified. Closed links
-- require their actual end date; active links require an imported active titular.
CREATE TEMP TABLE relaciones_nuevas AS
 WITH cand AS (SELECT sr.*,count(*) OVER(PARTITION BY titular,beneficiario,inicio,fin) AS n,
 count(*) FILTER(WHERE estado='PENDIENTE' AND parentesco='CONYUGE') OVER(PARTITION BY titular) AS nconyuges FROM sr), ins AS (
 INSERT INTO relaciones_familiares (sede_establecimiento_id,rlf_titular_persona_id,rlf_beneficiario_persona_id,rlf_parentesco,rlf_fecha_inicio,rlf_fecha_fin,rlf_estado,rlf_observacion,rlf_creado_en)
 SELECT b.sede,t.persona_id,b.persona_id,c.parentesco,c.inicio,c.fin,c.estado,'SIGMED (corte 2026-09-17). Parentesco original: '||coalesce(c.parentesco_origen,''),now()
 FROM cand c JOIN insertadas t ON t.id=c.titular JOIN insertadas b ON b.id=c.beneficiario AND b.sede=t.sede
 WHERE c.n=1 AND (c.fin IS NOT NULL OR (c.estado='PENDIENTE' AND (c.parentesco<>'CONYUGE' OR c.nconyuges=1) AND EXISTS(SELECT 1 FROM afiliaciones_nuevas a WHERE a.afl_persona_id=t.persona_id AND a.afl_estado='ACTIVA')))
 RETURNING rlf_id,rlf_estado)
 SELECT * FROM ins;
-- Summary only; no personal data in logs.
SELECT 'personas nuevas' AS concepto,count(*) AS cantidad FROM insertadas
UNION ALL SELECT 'filas legado nuevas',count(*) FROM legado_nuevo
UNION ALL SELECT 'legado rechazado',count(*) FROM legado_nuevo WHERE pld_estado_importacion='RECHAZADO'
UNION ALL SELECT 'empresas nuevas',count(*) FROM empresas_nuevas
UNION ALL SELECT 'afiliaciones activas',count(*) FROM afiliaciones_nuevas WHERE afl_estado='ACTIVA'
UNION ALL SELECT 'afiliaciones historicas',count(*) FROM afiliaciones_nuevas WHERE afl_estado='DESAFILIADA'
UNION ALL SELECT 'vinculos vigentes pendientes de respaldo',count(*) FROM relaciones_nuevas WHERE rlf_estado='PENDIENTE'
UNION ALL SELECT 'vinculos historicos',count(*) FROM relaciones_nuevas WHERE rlf_estado='TERMINADA';
SELECT r.regional,count(i.id) AS personas_nuevas FROM regiones r LEFT JOIN insertadas i ON i.sede=r.sede GROUP BY r.regional ORDER BY r.regional;
DO $$ BEGIN
 IF (SELECT count(*) FROM insertadas)<>(SELECT count(*) FROM legado_nuevo WHERE pld_estado_importacion='IMPORTADO') THEN RAISE EXCEPTION 'Cantidad de personas y trazas no coincide'; END IF;
 IF (SELECT count(*) FROM padron_legado WHERE pld_datos->>'origen'='SIGMED.afinal')<>200687 THEN RAISE EXCEPTION 'Archivo de origen incompleto'; END IF;
END $$;
\if :aplicar
COMMIT;
\else
ROLLBACK;
\endif
