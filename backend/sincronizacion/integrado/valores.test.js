const { decimal, filaJson, clave, validarFila, exprEvento, exprFila, iguales } = require('./valores');
const m = { modelo:'Prueba',tabla:'fixture',claves:['id'],campos:[
  {campo:'id',columna:'id',tipo:'BigInt',requerido:true}, {campo:'importe',columna:'importe',tipo:'Decimal',requerido:true},
  {campo:'j',columna:'j',tipo:'Json',requerido:false}] };
test('no redondea importes, BigInt ni claves al reconstruir JSON de PostgreSQL', () => {
  const f = {id:{json:'9223372036854775807',sqlNull:false},importe:{json:'9007199254740993.27',sqlNull:false},j:{json:'null',sqlNull:true}};
  validarFila(f,m);
  expect(filaJson(f)).toContain('9007199254740993.27'); expect(clave(f,m)).toBe('{"id":9223372036854775807}');
});
test('comparación decimal exacta reconoce escalas equivalentes', () => {
  expect(decimal('10.00')).toBe(decimal('1e1')); expect(decimal('0.000')).toBe(decimal('-0'));
  expect(decimal('9007199254740993.01')).not.toBe(decimal('9007199254740993.02'));
});
test('JSON null y SQL NULL no se confunden', () => {
  expect(iguales({json:'null',sqlNull:true},{json:'null',sqlNull:false},m.campos[2])).toBe(false);
});
const base = process.env.INTEGRA_SYNC_TEST_DATABASE;
(base?test:test.skip)('PostgreSQL conserva exactitud al extraer evento y reinsertar celdas', async () => {
  if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(base)) throw Error('SOLO_COPIA');
  require('dotenv').config(); const u = new URL(process.env.DATABASE_URL);u.pathname='/'+base;
  if(!['localhost','127.0.0.1','[::1]'].includes(u.hostname))throw Error('SOLO_LOCAL');
  const {PrismaClient}=require('@prisma/client'),p=new PrismaClient({datasources:{db:{url:u.toString()}}});
  try { await p.$transaction(async tx=>{
    await tx.$executeRawUnsafe('CREATE TEMP TABLE fixture(id bigint,importe numeric(30,2),j jsonb) ON COMMIT DROP');
    await tx.$executeRawUnsafe("INSERT INTO fixture VALUES(9223372036854775807,9007199254740993.27,'null'::jsonb)");
    const [row]=await tx.$queryRawUnsafe(`SELECT ${exprFila('t',m)} AS fila FROM fixture t`);
    validarFila(row.fila,m);expect(row.fila.importe.json).toBe('9007199254740993.27');
    const [ev]=await tx.$queryRawUnsafe(`SELECT ${exprEvento('e','despues',m)} AS fila FROM
      (SELECT to_jsonb(t) AS despues,ARRAY[]::text[] AS sql_null_despues FROM fixture t)e`);
    expect(ev.fila).toEqual(row.fila);
    const [valor]=await tx.$queryRawUnsafe('SELECT (x.importe)::text AS importe,(x.id)::text AS id FROM jsonb_populate_record(NULL::fixture,$1::jsonb)x',filaJson(ev.fila));
    expect(valor).toEqual({importe:'9007199254740993.27',id:'9223372036854775807'});
    await tx.$executeRawUnsafe('ALTER TABLE fixture ADD COLUMN ids integer[]');
    await tx.$executeRawUnsafe('UPDATE fixture SET ids=ARRAY[2,17]');
    const ml={...m,campos:[...m.campos,{campo:'ids',columna:'ids',tipo:'Int',lista:true,requerido:true}]};
    const [lista]=await tx.$queryRawUnsafe(`SELECT ${exprFila('t',ml)} AS fila FROM fixture t`);
    validarFila(lista.fila,ml);
    const [restaurada]=await tx.$queryRawUnsafe('SELECT x.ids FROM jsonb_populate_record(NULL::fixture,$1::jsonb)x',filaJson(lista.fila));
    expect(restaurada.ids).toEqual([2,17]);
    await tx.$executeRawUnsafe('ALTER TABLE fixture ADD COLUMN hora time(0)');
    await tx.$executeRawUnsafe("UPDATE fixture SET hora='08:30:00'::time");
    const mh={...m,campos:[...m.campos,{campo:'horaEntrada',columna:'hora',tipo:'DateTime',requerido:false}]};
    const [conHora]=await tx.$queryRawUnsafe(`SELECT ${exprFila('t',mh)} AS fila FROM fixture t`);
    expect(iguales(conHora.fila.hora,{json:'"1970-01-01T08:30:00.000Z"',sqlNull:false},mh.campos.at(-1))).toBe(true);
  }); } finally {await p.$disconnect();}
});
