'use strict';
const crypto = require('node:crypto');
const { crearAlmacenCopia, validarCopia } = require('./almacen-copia');
const { aplicarGrupo } = require('./aplicador');
// Nunca toma la base del .env como destino de escritura. Requiere el nombre
// explícito de una copia y además comprueba current_database() en el adaptador.
const base = process.env.INTEGRA_SYNC_TEST_DATABASE;
const ejecutar = base ? test : test.skip;
ejecutar('PostgreSQL: ejecuta una actualización tipada y revierte filas, JSON null y marcador de captura', async () => {
  validarCopia(base);
  require('dotenv').config();
  const url = new URL(process.env.DATABASE_URL);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw Error('PRUEBA_SOLO_EN_COPIA_LOCAL');
  url.pathname = '/' + base;
  const { PrismaClient } = require('@prisma/client');
  const p = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  const tabla = 'sync_test_' + crypto.randomBytes(6).toString('hex');
  const m = { modelo: 'CatalogoPrueba', tabla, huella: 'fixture', claves: ['id'], global: true, relaciones: [],
    campos: [{ campo: 'id', columna: 'id', tipo: 'Int' }, { campo: 'nombre', columna: 'nombre', tipo: 'String' },
      { campo: 'telefono', columna: 'telefono', tipo: 'String' }, { campo: 'j', columna: 'j', tipo: 'Json' }] };
  const final = Symbol('REVERTIR_FIXTURE');
  try {
    await p.$transaction(async tx => {
      await tx.$executeRawUnsafe(`CREATE TABLE public."${tabla}" (id integer PRIMARY KEY,nombre text NOT NULL,telefono text,j jsonb)`);
      await tx.$executeRawUnsafe(`INSERT INTO public."${tabla}" VALUES (900,'LOCAL','100',NULL)`);
      let dentro;
      // Savepoint sólo para ensayar el adaptador sobre la MISMA conexión de la
      // fixture. Reproduce el rollback que Prisma hace en una transacción real.
      const conexion = { $transaction: async fn => {
        await tx.$executeRawUnsafe('SAVEPOINT simulacion');
        try { return await fn(tx); }
        catch (e) {
          dentro = (await tx.$queryRawUnsafe(`SELECT telefono,j IS NULL AS sql_null,
            jsonb_typeof(j) AS tipo_json,current_setting('integra.sync_aplicando_remoto',true) AS remoto FROM public."${tabla}"`))[0];
          await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT simulacion');
          throw e;
        }
      } };
      const almacen = crearAlmacenCopia(conexion, { base, metadatos: [m],
        identidades: [{ origen: 'hospital', modelo: m.modelo, claveOrigen: { id: 109 }, claveLocal: { id: 900 }, verificada: true }],
        politicas: { [m.modelo]: { columnas: ['telefono', 'j'] } } });
      const antes = { id: 109, nombre: 'LOCAL', telefono: '100', j: null };
      const e = { evento_id: 'fixture-1', orden: '1', origen: 'hospital', transaccion: 'fixture', modelo: m.modelo,
        tabla, huella_modelo: m.huella, operacion: 'UPDATE', clave: { id: 109 }, antes,
        despues: { ...antes, telefono: '200' }, sql_null_antes: ['j'], sql_null_despues: [] };
      expect(await aplicarGrupo([e], 1, almacen)).toMatchObject({ aplicados: 1, registrosModificados: 1, simulacionRevertida: true });
      expect(dentro).toEqual({ telefono: '200', sql_null: false, tipo_json: 'null', remoto: '1' });
      const [despues] = await tx.$queryRawUnsafe(`SELECT telefono,j IS NULL AS sql_null FROM public."${tabla}"`);
      expect(despues).toEqual({ telefono: '100', sql_null: true });
      throw final;
    }, { timeout: 30000 });
  } catch (e) { if (e !== final) throw e; }
  finally { await p.$disconnect(); }
}, 40000);
