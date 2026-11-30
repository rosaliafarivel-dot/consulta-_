'use strict';
const crypto = require('node:crypto');
const { validar, validarContexto, procesarGrupo, sha, canon, CAMPOS, MODELO, TABLA, NOMBRE_HOSPITAL } = require('./aplicar-trazabilidad-recibida-v2');
const meta = { modelo: MODELO, tabla: TABLA, huella: 'a'.repeat(64), claves: ['trz_id'],
  columnaSede: 'sede_establecimiento_id', global: false, relaciones: [], campos: CAMPOS.map(columna => ({ columna })) };
function recibida(cambios = {}) {
  const e = { evento_id: crypto.randomUUID(), origen: 'hospital', modelo: MODELO, tabla: TABLA,
    transaccion: 'tx-fixture', orden: '1', operacion: 'INSERT', antes: null,
    despues: { sede_establecimiento_id: 16, trz_id: 109, trz_fecha: '2026-11-23', trz_hora: '12:30',
      trz_usuario: 'USUARIO DE PRUEBA', trz_tipo: 'acceso', trz_accion: 'GET /api/personas/109',
      trz_modulo: 'historia-clinica', trz_detalle: 'LECTURA DE PRUEBA', trz_ip: '127.0.0.1' },
    sql_null_antes: [], sql_null_despues: [], afecta_hospital: true, huella_modelo: meta.huella, ...cambios };
  return { evento_id: e.evento_id, origen: e.origen, modelo: e.modelo, transaccion: e.transaccion,
    huella: sha(canon(e)), evento: e, estado: 'PENDIENTE' };
}
test('traduce exclusivamente la sede y señala la procedencia de referencias textuales', () => {
  const r = recibida(); r.evento.clave = { trz_id: 109 }; r.huella = sha(canon(r.evento));
  const fila = validar(r.evento, r, meta, { origen: 16, local: 18 });
  expect(fila.sede_establecimiento_id).toBe(18);
  expect(fila.trz_accion).toBe('GET /api/personas/109');
  expect(fila.trz_detalle).toContain('Origen Mercury');
  expect(r.evento.despues.sede_establecimiento_id).toBe(16);
});
test.each(['origen', 'evento_id', 'transaccion', 'modelo'])('rechaza envoltorio alterado: %s', campo => {
  const r = recibida(); r[campo] = 'ALTERADO';
  expect(() => validar(r.evento, r, meta, { origen: 16, local: 18 })).toThrow('ENVOLTORIO_NO_COINCIDE');
});
test('rechaza datos modificados después de recibirlos', () => {
  const r = recibida(); r.evento.despues.trz_detalle = 'ALTERADO';
  expect(() => validar(r.evento, r, meta, { origen: 16, local: 18 })).toThrow('HUELLA_DE_EVENTO_INVALIDA');
});
test('rechaza una sede distinta aunque el cuerpo tenga huella válida', () => {
  const r = recibida(); r.evento.clave = { trz_id: 109 }; r.evento.despues.sede_establecimiento_id = 20; r.huella = sha(canon(r.evento));
  expect(() => validar(r.evento, r, meta, { origen: 16, local: 18 })).toThrow('SEDE_DE_ORIGEN_NO_AUTORIZADA');
});
test('una bitácora sin sede conserva NULL y su procedencia; nunca se asigna al hospital', () => {
  const r = recibida(); r.evento.clave = { trz_id: 109 };
  r.evento.despues.sede_establecimiento_id = null; r.evento.afecta_hospital = false; r.huella = sha(canon(r.evento));
  const fila = validar(r.evento, r, meta, { origen: 16, local: 18 });
  expect(fila.sede_establecimiento_id).toBeNull(); expect(fila.trz_detalle).toContain('sede no identificada');
  expect(r.evento.despues.trz_detalle).toBe('LECTURA DE PRUEBA');
});
test('no acepta clasificación contradictoria para una bitácora sin sede', () => {
  const r = recibida(); r.evento.clave = { trz_id: 109 }; r.evento.despues.sede_establecimiento_id = null; r.huella = sha(canon(r.evento));
  expect(() => validar(r.evento, r, meta, { origen: 16, local: 18 })).toThrow('CLASIFICACION_DE_SEDE_INCONSISTENTE');
});
test('el ejecutable no permite aplicar desde Mercury ni contra una base remota', () => {
  expect(() => validarContexto('hospital', 'mercury-systemproductname', new URL('postgres://u@localhost/integra'))).toThrow('SOLO_HYPERIUM_PRINCIPAL');
  expect(() => validarContexto('principal', 'hyperium-hpelitedesk800g2twr', new URL('postgres://u@externo/integra'))).toThrow('SE_REQUIERE_INTEGRA_LOCAL');
});

const base = process.env.INTEGRA_SYNC_TEST_DATABASE;
const integration = base ? test : test.skip;
integration('PostgreSQL: inserción con PK local, reintento idempotente, rollback y no recaptura', async () => {
  if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(base)) throw Error('SOLO_COPIA');
  require('dotenv').config();
  const url = new URL(process.env.DATABASE_URL); url.pathname = '/' + base;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw Error('SOLO_LOCAL');
  const { PrismaClient } = require('@prisma/client');
  const p = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  const rollback = Symbol('FIN_FIXTURE');
  try {
    await p.$transaction(async tx => {
      await tx.$executeRawUnsafe('CREATE SCHEMA IF NOT EXISTS integra_sync_runtime');
      await tx.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS integra_sync_runtime.configuracion
        (id smallint PRIMARY KEY,nodo text,hospital_sede_local integer)`);
      await tx.$executeRawUnsafe(`INSERT INTO integra_sync_runtime.configuracion(id,nodo,hospital_sede_local)
        VALUES (1,'principal',18) ON CONFLICT(id) DO UPDATE SET nodo='principal',hospital_sede_local=18`);
      await tx.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS integra_sync_runtime.modelos
        (modelo text PRIMARY KEY,tabla text,definicion jsonb)`);
      await tx.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS integra_sync_runtime.entrantes
        (evento_id uuid PRIMARY KEY,origen text,modelo text,transaccion text,huella text,evento jsonb,estado text)`);
      await tx.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS integra_sync_runtime.transacciones_entrantes
        (origen text,transaccion text,esperados bigint,PRIMARY KEY(origen,transaccion))`);
      // La copia de pruebas no tiene la función instalada en producción.
      const [f] = await tx.$queryRawUnsafe("SELECT to_regprocedure('integra_sync_runtime.capturar_v1()') IS NOT NULL AS existe");
      if (!f.existe) await tx.$executeRawUnsafe(`CREATE FUNCTION integra_sync_runtime.capturar_v1() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$`);
      await tx.$executeRawUnsafe(`INSERT INTO integra_sync_runtime.modelos(modelo,tabla,definicion)
        VALUES ($1,$2,$3::jsonb) ON CONFLICT(modelo) DO UPDATE SET tabla=EXCLUDED.tabla,definicion=EXCLUDED.definicion`, MODELO, TABLA, JSON.stringify(meta));
      await tx.$executeRawUnsafe("UPDATE public.establecimientos SET stb_nombre='FIXTURE_NOMBRE_TEMPORAL_'||stb_id WHERE stb_nombre=$1 AND stb_id<>18", NOMBRE_HOSPITAL);
      await tx.$executeRawUnsafe('UPDATE public.establecimientos SET stb_nombre=$1 WHERE stb_id=18', NOMBRE_HOSPITAL);
      const [local] = await tx.$queryRawUnsafe('SELECT to_jsonb(t) AS fila FROM public.eventos_trazabilidad t ORDER BY trz_id LIMIT 1');
      expect(local).toBeDefined();
      const r = recibida(); r.evento.clave = { trz_id: local.fila.trz_id }; r.evento.despues.trz_id = local.fila.trz_id;
      r.huella = sha(canon(r.evento));
      await tx.$executeRawUnsafe(`INSERT INTO integra_sync_runtime.entrantes
        (evento_id,origen,modelo,transaccion,huella,evento,estado) VALUES ($1::uuid,'hospital',$2,$3,$4,$5::jsonb,'PENDIENTE')`,
      r.evento_id, MODELO, r.transaccion, r.huella, JSON.stringify(r.evento));
      await tx.$executeRawUnsafe(`INSERT INTO integra_sync_runtime.transacciones_entrantes VALUES ('hospital',$1,1)`, r.transaccion);
      const conexion = { $transaction: async fn => {
        await tx.$executeRawUnsafe('SAVEPOINT ensayo');
        try { const result = await fn(tx); await tx.$executeRawUnsafe('RELEASE SAVEPOINT ensayo'); return result; }
        catch (e) { await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT ensayo'); await tx.$executeRawUnsafe('RELEASE SAVEPOINT ensayo'); throw e; }
      } };
      const contar = async () => (await tx.$queryRawUnsafe('SELECT count(*)::text AS n FROM public.eventos_trazabilidad'))[0].n;
      const inicial = await contar();
      expect(await procesarGrupo(conexion, r.transaccion, false, base)).toMatchObject({ insertados: 1, simulacionRevertida: true });
      expect(await contar()).toBe(inicial);
      expect((await tx.$queryRawUnsafe('SELECT estado FROM integra_sync_runtime.entrantes WHERE evento_id=$1::uuid', r.evento_id))[0].estado).toBe('PENDIENTE');
      await expect(procesarGrupo(conexion, r.transaccion, true, base,
        { antesDeConfirmar: async () => { throw Error('FALLO_DESPUES_DE_INSERTAR'); } })).rejects.toThrow('FALLO_DESPUES_DE_INSERTAR');
      expect(await contar()).toBe(inicial);
      expect(await procesarGrupo(conexion, r.transaccion, true, base, { antesDeConfirmar: async c => {
        const [marca] = await c.$queryRawUnsafe("SELECT current_setting('integra.sync_aplicando_remoto',true) AS valor");
        expect(marca.valor).toBe('1');
      } })).toEqual({ insertados: 1, repetidos: 0, eventos: 1 });
      expect(await contar()).toBe(String(BigInt(inicial) + 1n));
      expect(await procesarGrupo(conexion, r.transaccion, true, base)).toEqual({ insertados: 0, repetidos: 1, eventos: 1 });
      const [anterior] = await tx.$queryRawUnsafe('SELECT to_jsonb(t) AS fila FROM public.eventos_trazabilidad t WHERE trz_id=$1', local.fila.trz_id);
      expect(anterior.fila).toEqual(local.fila);
      const [ledger] = await tx.$queryRawUnsafe('SELECT id_origen,id_local FROM integra_sync_runtime.trazabilidad_aplicada_v1 WHERE evento_id=$1::uuid', r.evento_id);
      expect(ledger.id_origen).toBe(local.fila.trz_id); expect(ledger.id_local).not.toBe(ledger.id_origen);
      // Grupo incompleto: no confirma un registro que espera otro evento.
      await tx.$executeRawUnsafe("UPDATE integra_sync_runtime.transacciones_entrantes SET esperados=2 WHERE origen='hospital' AND transaccion=$1", r.transaccion);
      await expect(procesarGrupo(conexion, r.transaccion, true, base)).rejects.toThrow('TRANSACCION_INCOMPLETA');
      expect(await contar()).toBe(String(BigInt(inicial) + 1n));
      // Caso real reportado en Hyperium: INSERT sin sede y afecta_hospital=false.
      const sinSede = recibida();
      sinSede.transaccion = 'tx-fixture-null'; sinSede.evento.transaccion = sinSede.transaccion;
      sinSede.evento.despues.trz_id = local.fila.trz_id + 1;
      sinSede.evento.clave = { trz_id: sinSede.evento.despues.trz_id };
      sinSede.evento.despues.sede_establecimiento_id = null;
      sinSede.evento.afecta_hospital = false; sinSede.huella = sha(canon(sinSede.evento));
      await tx.$executeRawUnsafe(`INSERT INTO integra_sync_runtime.entrantes
        (evento_id,origen,modelo,transaccion,huella,evento,estado) VALUES ($1::uuid,'hospital',$2,$3,$4,$5::jsonb,'PENDIENTE')`,
      sinSede.evento_id, MODELO, sinSede.transaccion, sinSede.huella, JSON.stringify(sinSede.evento));
      await tx.$executeRawUnsafe("INSERT INTO integra_sync_runtime.transacciones_entrantes VALUES ('hospital',$1,1)", sinSede.transaccion);
      expect(await procesarGrupo(conexion, sinSede.transaccion, true, base)).toEqual({ insertados: 1, repetidos: 0, eventos: 1 });
      const [sinSedeAplicada] = await tx.$queryRawUnsafe(`SELECT t.sede_establecimiento_id AS sede,t.trz_detalle AS detalle
        FROM public.eventos_trazabilidad t JOIN integra_sync_runtime.trazabilidad_aplicada_v1 a ON a.id_local=t.trz_id
        WHERE a.evento_id=$1::uuid`, sinSede.evento_id);
      expect(sinSedeAplicada.sede).toBeNull(); expect(sinSedeAplicada.detalle).toContain('Origen Mercury; sede no identificada');
      expect(await procesarGrupo(conexion, sinSede.transaccion, true, base)).toEqual({ insertados: 0, repetidos: 1, eventos: 1 });
      throw rollback;
    }, { timeout: 60000 });
  } catch (e) { if (e !== rollback) throw e; }
  finally { await p.$disconnect(); }
}, 70000);
