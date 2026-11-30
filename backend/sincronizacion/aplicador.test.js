'use strict';
const { combinar, aplicarGrupo, validarEvento } = require('./aplicador');
const { validarCopia } = require('./almacen-copia');
const { validarDestino, estado } = require('./control-aplicacion');
const meta = {
  modelo: 'Registro', tabla: 'registros', huella: 'estructura-v1', claves: ['id'],
  columnaSede: 'sede', global: false,
  campos: ['id', 'nombre', 'telefono', 'sede', 'persona'].map(c =>
    ({ columna: c, campo: c, tipo: ['id', 'sede', 'persona'].includes(c) ? 'Int' : 'String' })),
  relaciones: [{ destino: 'Persona', desde: ['persona'], hacia: ['id'] }]
};
const persona = { modelo: 'Persona', claves: ['id'], campos: [{ campo: 'id', columna: 'id' }], relaciones: [] };
const fila = { id: 109, nombre: 'ANTES', telefono: '100', sede: 16, persona: 109 };
function evento(extra = {}) {
  return { evento_id: 'evento-1', orden: '9007199254740993', origen: 'hospital', transaccion: 'tx-1',
    modelo: 'Registro', tabla: 'registros', huella_modelo: meta.huella,
    operacion: 'UPDATE', clave: { id: 109 }, antes: { ...fila }, despues: { ...fila, telefono: '200' },
    sql_null_antes: [], sql_null_despues: [], ...extra };
}
function almacenPrueba() {
  const db = { fila: { ...fila, id: 900, sede: 18, persona: 800 }, aplicados: [], escrituras: 0 };
  const tx = {
    metadatos: async n => n === 'Registro' ? meta : persona,
    politica: async () => ({ columnas: ['nombre', 'telefono', 'sede'] }),
    identidad: async (_o, m, k) => m === 'Registro' ? (k.id === 109 ? { id: 900 } : undefined)
      : k.id === 109 ? { id: 800 } : k.id === 16 ? { id: 18 } : undefined,
    existe: async () => true,
    bloquear: async () => ({ fila: db.fila, sqlNull: [] }),
    autorizar: async () => true,
    suprimirRecaptura: jest.fn(async () => {}),
    aplicado: async id => db.aplicados.includes(id),
    actualizar: async p => { Object.assign(db.fila, p.cambios); db.escrituras++; },
    marcarAplicado: async id => db.aplicados.push(id)
  };
  // Sede también es una relación: sus PK difieren en las bases reales.
  const m = { ...meta, relaciones: [...meta.relaciones, { destino: 'Establecimiento', desde: ['sede'], hacia: ['id'] }] };
  tx.metadatos = async n => n === 'Registro' ? m : persona;
  const almacen = { transaccion: async fn => {
    const antes = JSON.parse(JSON.stringify(db));
    try { return await fn(tx); }
    catch (e) { Object.assign(db, antes); throw e; }
  } };
  return { db, tx, almacen, m };
}

test('fusiona columnas independientes y preserva la edición local', async () => {
  const t = almacenPrueba(); t.db.fila.nombre = 'EDITADO LOCAL';
  const r = await aplicarGrupo([evento()], 1, t.almacen);
  expect(r).toEqual({ aplicados: 1, registrosModificados: 1 });
  expect(t.db.fila).toMatchObject({ id: 900, persona: 800, sede: 18, nombre: 'EDITADO LOCAL', telefono: '200' });
  expect(t.tx.suprimirRecaptura).toHaveBeenCalledTimes(1);
});
test('los mismos números de ID no bastan para modificar una persona', async () => {
  const t = almacenPrueba(); t.tx.identidad = async () => undefined;
  await expect(aplicarGrupo([evento()], 1, t.almacen)).rejects.toMatchObject({ codigo: 'IDENTIDAD_NO_CONCILIADA' });
  expect(t.db.escrituras).toBe(0);
});
test('referencia a otro paciente bloquea la modificación aunque sólo cambie el teléfono', async () => {
  const t = almacenPrueba(); t.db.fila.persona = 700;
  await expect(aplicarGrupo([evento()], 1, t.almacen)).rejects.toMatchObject({ codigo: 'SUJETO_O_REFERENCIA_DIFERENTE' });
});
test('una referencia sin correspondencia no se copia como número local', async () => {
  const t = almacenPrueba(), original = t.tx.identidad;
  t.tx.identidad = async (o, m, k) => m === 'Persona' ? undefined : original(o, m, k);
  await expect(aplicarGrupo([evento()], 1, t.almacen)).rejects.toMatchObject({ codigo: 'REFERENCIA_SIN_IDENTIDAD' });
});
test('conflicto simultáneo conserva el valor local y deja el evento sin aplicar', async () => {
  const t = almacenPrueba(); t.db.fila.telefono = '300';
  await expect(aplicarGrupo([evento()], 1, t.almacen)).rejects.toMatchObject({ codigo: 'CONFLICTO_DE_EDICION' });
  expect(t.db.fila.telefono).toBe('300'); expect(t.db.aplicados).toEqual([]);
});
test('un fallo en la segunda fila revierte toda la transacción y sus estados', async () => {
  const t = almacenPrueba();
  const segundo = evento({ evento_id: 'evento-2', orden: '9007199254740994',
    antes: { ...fila, telefono: '200' }, despues: { ...fila, telefono: '400', nombre: 'DESPUES' } });
  t.db.fila.nombre = 'EDICION CONCURRENTE';
  await expect(aplicarGrupo([segundo, evento()], 2, t.almacen)).rejects.toMatchObject({ codigo: 'CONFLICTO_DE_EDICION' });
  expect(t.db.fila.telefono).toBe('100'); expect(t.db.aplicados).toEqual([]); expect(t.db.escrituras).toBe(0);
});
test('se aplican en orden numérico exacto aun fuera del rango seguro de Number', async () => {
  const t = almacenPrueba();
  const segundo = evento({ evento_id: 'evento-2', orden: '9007199254740994',
    antes: { ...fila, telefono: '200' }, despues: { ...fila, telefono: '400' } });
  await aplicarGrupo([segundo, evento()], '2', t.almacen);
  expect(t.db.fila.telefono).toBe('400');
});
test('no aplica una transacción recibida parcialmente', async () => {
  const t = almacenPrueba();
  await expect(aplicarGrupo([evento()], 2, t.almacen)).rejects.toMatchObject({ codigo: 'TRANSACCION_INCOMPLETA' });
  expect(t.tx.suprimirRecaptura).not.toHaveBeenCalled();
});
test('un reintento no vuelve a escribir ni duplica acuses', async () => {
  const t = almacenPrueba(); await aplicarGrupo([evento()], 1, t.almacen);
  expect(await aplicarGrupo([evento()], 1, t.almacen)).toEqual({ aplicados: 0, yaAplicados: 1 });
  expect(t.db.escrituras).toBe(1); expect(t.db.aplicados).toHaveLength(1);
});
test('una sede no autorizada no recibe modificaciones', async () => {
  const t = almacenPrueba(); t.tx.autorizar = async () => false;
  await expect(aplicarGrupo([evento()], 1, t.almacen)).rejects.toMatchObject({ codigo: 'SEDE_NO_AUTORIZADA' });
});
test('inserciones y eliminaciones no se marcan como aplicadas', async () => {
  for (const e of [evento({ operacion: 'INSERT', antes: null }), evento({ operacion: 'DELETE', despues: null })]) {
    const t = almacenPrueba();
    await expect(aplicarGrupo([e], 1, t.almacen)).rejects.toMatchObject({ codigo: 'CARGA_O_BORRADO_PENDIENTE' });
    expect(t.db.aplicados).toEqual([]);
  }
});
test('cambios de PK y estructuras incompatibles se rechazan', () => {
  expect(() => validarEvento(evento({ huella_modelo: 'otra' }), meta)).toThrow('ESTRUCTURA_NO_COMPATIBLE');
  expect(() => validarEvento(evento({ clave: { id: 110 }, despues: { ...fila, id: 110 } }), meta)).toThrow('CAMBIO_DE_CLAVE_PRIMARIA');
});
test('conserva la diferencia entre NULL SQL y JSON null', () => {
  const m = { claves: ['id'], campos: [{ columna: 'j', tipo: 'Json' }] };
  expect(combinar(m, { j: null }, { j: null }, { j: null }, ['j'], [], ['j']))
    .toEqual({ cambios: { j: null }, nulosJson: { j: false }, conflictos: [] });
});
test('no escribe importes a partir del JSON numérico del protocolo v2', () => {
  const m = { claves: ['id'], campos: [{ columna: 'importe', tipo: 'Decimal' }] };
  expect(() => combinar(m, { importe: 1 }, { importe: 2 }, { importe: 1 })).toThrow('DECIMAL_REQUIERE_PROTOCOLO_EXACTO');
});
test('destinos de escritura distintos de una copia son rechazados', () => {
  for (const base of ['integra', 'postgres', '', 'integra_revision_sedes_x;DROP DATABASE integra'])
    expect(() => validarCopia(base)).toThrow('SOLO_COPIA_DE_REVISION');
  expect(() => validarCopia('integra_revision_sedes_real_p_20261120201232_c58f4a')).not.toThrow();
});
test('el control comprueba que principal no se ejecute por error en Mercury', () => {
  const url = new URL('postgresql://usuario@localhost:5432/integra');
  expect(() => validarDestino('principal', url, 'mercury-systemproductname')).toThrow('EQUIPO_NO_CORRESPONDE_AL_NODO');
  expect(() => validarDestino('hospital', url, 'mercury-systemproductname')).not.toThrow();
});
test('estado sólo consulta y devuelve conteos sin contenido de eventos', async () => {
  const consultas = [], cfg = { nodo: 'hospital' };
  const tx = { $executeRawUnsafe: async sql => { consultas.push(sql); },
    $queryRawUnsafe: async sql => { consultas.push(sql); return sql.includes('SELECT nodo,') ? [cfg] : [{}]; } };
  const p = { $transaction: async fn => fn(tx) };
  expect(await estado(p, 'hospital')).toMatchObject({ soloLectura: true, sincronizacionCompleta: false });
  expect(consultas[0]).toBe('SET TRANSACTION READ ONLY');
  expect(consultas.slice(1).every(sql => sql.trim().startsWith('SELECT'))).toBe(true);
  expect(consultas.some(sql => /SELECT\s+(evento|antes|despues)\s+FROM/i.test(sql))).toBe(false);
});
