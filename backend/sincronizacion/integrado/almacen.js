'use strict';
const { q, canon, clave, exprFila, exprEvento, parar } = require('./valores');
const TAB = 'integra_sync_runtime.';
function sqlInstalar(rol, nodo) {
  if (!['principal','hospital'].includes(nodo)) parar('NODO_INVALIDO');
  return `BEGIN; SET LOCAL lock_timeout='3s';
DO $$ BEGIN IF current_database()<>'integra' OR NOT EXISTS(SELECT 1 FROM ${TAB}configuracion WHERE id=1 AND nodo='${nodo}') THEN RAISE EXCEPTION 'Destino incorrecto'; END IF; END $$;
CREATE TABLE IF NOT EXISTS ${TAB}v3_control(id integer PRIMARY KEY CHECK(id=1),nodo text NOT NULL,publicado boolean NOT NULL DEFAULT false,activo boolean NOT NULL DEFAULT false,migrado boolean NOT NULL DEFAULT false);
ALTER TABLE ${TAB}v3_control ADD COLUMN IF NOT EXISTS confirmado boolean NOT NULL DEFAULT false;
INSERT INTO ${TAB}v3_control(id,nodo) VALUES(1,'${nodo}') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS ${TAB}v3_base(evento_id uuid PRIMARY KEY,previos jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS ${TAB}v3_entradas(evento_id uuid PRIMARY KEY,origen text NOT NULL,transaccion text NOT NULL,cuerpo jsonb NOT NULL,huella text NOT NULL,estado text NOT NULL DEFAULT 'PENDIENTE',codigo text,intentos integer NOT NULL DEFAULT 0,recibido_en timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS ${TAB}v3_alias(origen text NOT NULL,modelo text NOT NULL,remota text NOT NULL,local text NOT NULL,fuente text NOT NULL,borrada boolean NOT NULL DEFAULT false,PRIMARY KEY(origen,modelo,remota),UNIQUE(origen,modelo,local));
CREATE TABLE IF NOT EXISTS ${TAB}v3_notificaciones(id text PRIMARY KEY,cuerpo jsonb NOT NULL,confirmada boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS ${TAB}v3_marcos_enviados(evento_id uuid PRIMARY KEY,cuerpo jsonb NOT NULL);
CREATE TABLE IF NOT EXISTS ${TAB}v3_semillas(id text PRIMARY KEY,cuerpo jsonb NOT NULL,confirmada boolean NOT NULL DEFAULT false,rechazada boolean NOT NULL DEFAULT false);
CREATE TABLE IF NOT EXISTS ${TAB}v3_conflictos(evento_id uuid PRIMARY KEY,codigo text NOT NULL,version_remota jsonb NOT NULL,version_local jsonb,creado_en timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS ${TAB}v3_fallos_salida(evento_id uuid PRIMARY KEY,codigo text NOT NULL,creado_en timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS ${TAB}v3_migraciones(id text PRIMARY KEY,datos jsonb NOT NULL,creado_en timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS v3_entradas_pendientes_idx ON ${TAB}v3_entradas(estado,origen,transaccion);
GRANT SELECT,INSERT,UPDATE ON ${TAB}v3_control,${TAB}v3_base,${TAB}v3_entradas,${TAB}v3_alias,${TAB}v3_notificaciones,${TAB}v3_marcos_enviados,${TAB}v3_semillas,${TAB}v3_conflictos,${TAB}v3_fallos_salida,${TAB}v3_migraciones TO ${q(rol)};
GRANT INSERT ON ${TAB}eventos TO ${q(rol)};
GRANT DELETE ON ${TAB}v3_fallos_salida TO ${q(rol)};
DO $$ DECLARE s text; BEGIN SELECT pg_get_serial_sequence('integra_sync_runtime.eventos','orden') INTO s;
IF s IS NOT NULL THEN EXECUTE format('GRANT USAGE,SELECT ON SEQUENCE %s TO %I',s,'${rol.replace(/'/g,"''")}'); END IF; END $$;
REVOKE ALL ON ${TAB}v3_control,${TAB}v3_base,${TAB}v3_entradas,${TAB}v3_alias,${TAB}v3_notificaciones,${TAB}v3_marcos_enviados,${TAB}v3_semillas,${TAB}v3_conflictos,${TAB}v3_fallos_salida,${TAB}v3_migraciones FROM PUBLIC;
${require('./archivos').sql(rol)}
COMMIT;`;
}
function wherePk(m, pk, alias = 't') {
  return `EXISTS(SELECT 1 FROM jsonb_populate_record(NULL::public.${q(m.tabla)},$1::jsonb) k WHERE ${m.claves.map(c => `${alias}.${q(c)}=k.${q(c)}`).join(' AND ')})`;
}
async function leer(tx, m, pk, bloquear = false) {
  const r = await tx.$queryRawUnsafe(`SELECT ${exprFila('t', m)} AS fila FROM public.${q(m.tabla)} t WHERE ${wherePk(m, pk)}${bloquear ? ' FOR UPDATE' : ''}`, pk);
  if (r.length > 1) parar('CLAVE_NO_UNICA'); return r[0]?.fila;
}
async function alias(tx, origen, m, pk) {
  const [a] = await tx.$queryRawUnsafe(`SELECT local,borrada FROM ${TAB}v3_alias WHERE origen=$1 AND modelo=$2 AND remota=$3`, origen, m.modelo, pk);
  if (a?.borrada) parar('CLAVE_REMOTA_REUTILIZADA'); return a?.local;
}
async function guardarAlias(tx, origen, m, remota, local, fuente, notificar = true) {
  const [a] = await tx.$queryRawUnsafe(`SELECT local,borrada FROM ${TAB}v3_alias WHERE origen=$1 AND modelo=$2 AND remota=$3`, origen, m.modelo, remota);
  if (a && (a.local !== local || a.borrada)) parar('MAPA_EXISTENTE_DISTINTO');
  if (!a) await tx.$executeRawUnsafe(`INSERT INTO ${TAB}v3_alias(origen,modelo,remota,local,fuente) VALUES ($1,$2,$3,$4,$5)`, origen, m.modelo, remota, local, fuente);
  if (notificar) {
    const cuerpo = { modelo: m.modelo, remota: local, local: remota, prueba: /^EVENTO_/.test(fuente)?fuente.slice(7):null }, { sha } = require('./valores');
    await tx.$executeRawUnsafe(`INSERT INTO ${TAB}v3_notificaciones(id,cuerpo) VALUES ($1,$2::jsonb) ON CONFLICT DO NOTHING`, sha(canon(cuerpo)), canon(cuerpo));
  }
}
async function escribir(tx, m, fila, pk, insertar) {
  const columnas = Object.keys(fila).filter(c => !insertar || !m.generadas.includes(c));
  const valor = c => fila[c].json === 'null' && !fila[c].sqlNull ? "'null'::jsonb" : 'n.' + q(c);
  const json = require('./valores').filaJson(fila);
  if (insertar) {
    const [r] = await tx.$queryRawUnsafe(`INSERT INTO public.${q(m.tabla)} (${columnas.map(q).join(',')})
      SELECT ${columnas.map(valor).join(',')} FROM jsonb_populate_record(NULL::public.${q(m.tabla)},$1::jsonb) n
      RETURNING ${m.claves.map(c => `${q(c)}::text AS ${q(c)}`).join(',')}`, json);
    // Devolver el PK mediante JSON de PostgreSQL, no convertir Int64 a Number.
    const key = '{' + m.claves.slice().sort().map(c => {
      const f = m.campos.find(f => f.columna === c);
      return JSON.stringify(c) + ':' + (['Int','BigInt'].includes(f.tipo) ? r[c] : JSON.stringify(r[c]));
    }).join(',') + '}';
    return key;
  }
  const cols = columnas.filter(c => !m.claves.includes(c)); if (!cols.length) return pk;
  const asignaciones=cols.map(c=>q(c)+'='+valor(c));
  for(const col of m.actualizados||[])if(!cols.includes(col))asignaciones.push(q(col)+'=CURRENT_TIMESTAMP');
  const n = await tx.$executeRawUnsafe(`UPDATE public.${q(m.tabla)} t SET ${asignaciones.join(',')}
    FROM jsonb_populate_record(NULL::public.${q(m.tabla)},$2::jsonb) n WHERE ${wherePk(m, pk)}`, pk, json);
  if (n !== 1) parar('ACTUALIZACION_NO_UNICA'); return pk;
}
async function publicarBase(c) {
  await c.p.$transaction(async tx => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(74120317)');
    const [control] = await tx.$queryRawUnsafe(`SELECT publicado FROM ${TAB}v3_control WHERE id=1 FOR UPDATE`);
    if (control.publicado) return;
    const crypto = require('node:crypto');
    for (const m of c.metas.values()) {
      if (m.referencia || require('./politica').locales.has(m.modelo)) continue;
      const semilla = ((1n << 128n) + BigInt('0x' + crypto.randomBytes(16).toString('hex'))).toString();
      const pk = `jsonb_build_object(${m.claves.map(col => `'${col.replace(/'/g,"''")}',t.${q(col)}`).join(',')})`;
      const jsons = m.campos.filter(f => f.tipo === 'Json');
      const nulls = jsons.length ? `array_remove(ARRAY[${jsons.map(f => `CASE WHEN t.${q(f.columna)} IS NULL THEN '${f.columna.replace(/'/g,"''")}'::text END`).join(',')}],NULL)` : "ARRAY[]::text[]";
      const hosp = m.global ? 'true' : m.columnaSede ? `COALESCE(t.${q(m.columnaSede)}=$4,false)` : 'false';
      const filtro = 'true'; // La carga inicial agrega también registros legacy de otras sedes en el principal.
      // Un identificador sintético > 2^128 no colisiona con un xid de PostgreSQL.
      await tx.$executeRawUnsafe(`WITH creados AS (INSERT INTO ${TAB}eventos
        (origen,modelo,tabla,operacion,clave,antes,despues,huella_modelo,sql_null_antes,sql_null_despues,afecta_hospital,transaccion)
        SELECT $1,$2,$3,'INSERT',${pk},NULL,to_jsonb(t),$5,ARRAY[]::text[],${nulls},${hosp},
        ($6::numeric+row_number() OVER (ORDER BY ${m.claves.map(col => 't.' + q(col)).join(',')}))::text
        FROM public.${q(m.tabla)} t WHERE (${filtro}) AND $4::integer>0
        ${m.modelo==='EventoTrazabilidad'&&c.nodo==='principal'?`AND NOT EXISTS(SELECT 1 FROM ${TAB}v3_alias a WHERE a.modelo='EventoTrazabilidad' AND a.local::jsonb=${pk} AND a.fuente='APLICADO_V2')`:''}
        RETURNING evento_id,origen,modelo,clave,orden)
        INSERT INTO ${TAB}v3_base(evento_id,previos)
        SELECT e.evento_id,COALESCE((SELECT jsonb_agg(p.evento_id) FROM ${TAB}eventos p
          WHERE p.origen=e.origen AND p.modelo=e.modelo AND p.clave=e.clave AND p.orden<e.orden),'[]'::jsonb) FROM creados e`,
      c.nodo, m.modelo, m.tabla, c.hospital, m.huella, semilla);
    }
    await tx.$executeRawUnsafe(`UPDATE ${TAB}v3_control SET publicado=true WHERE id=1`);
  }, { isolationLevel: 'RepeatableRead', timeout: 900000 });
}
async function exacto(c, tx, id) {
  const [h] = await tx.$queryRawUnsafe(`SELECT evento_id::text,origen,modelo,tabla,operacion,transaccion,orden::text,huella_modelo,afecta_hospital
    FROM ${TAB}eventos WHERE evento_id=$1::uuid AND origen=$2`, id, c.nodo);
  if (!h) return null;
  const m = c.metas.get(h.modelo); if (!m || m.referencia || (m.huella !== h.huella_modelo&&!(m.modelo==='Empresa'&&require('./esquema-empresa').versiones(m).has(h.huella_modelo)))) parar('ESTRUCTURA_NO_COMPATIBLE');
  const [r] = await tx.$queryRawUnsafe(`SELECT CASE WHEN e.antes IS NULL THEN NULL ELSE ${exprEvento('e','antes',m)} END AS antes,
    CASE WHEN e.despues IS NULL THEN NULL ELSE ${exprEvento('e','despues',m)} END AS despues,b.previos
    FROM ${TAB}eventos e LEFT JOIN ${TAB}v3_base b ON b.evento_id=e.evento_id WHERE e.evento_id=$1::uuid`, id);
  if(m.modelo==='Empresa'&&h.huella_modelo!==m.huella)for(const lado of ['antes','despues'])if(r[lado])for(const f of require('./esquema-empresa').opcionales){
    if(r[lado][f.columna]?.sqlNull===null)r[lado][f.columna]=require('./valores').celda(null);
  }
  return require('./esquema-empresa').adaptar(c,{ ...h, ...r, clave: clave(r.despues || r.antes, m), base: r.previos !== null });
}
module.exports = { TAB, sqlInstalar, leer, alias, guardarAlias, escribir, publicarBase, exacto, wherePk };
