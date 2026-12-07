const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const backend = path.resolve(__dirname, '..');
const { PrismaClient, Prisma } = require(path.join(backend,'node_modules/.prisma/integra-app-client'));
require('dotenv').config({ path: path.join(backend, '.env') });
const { DATABASE_URL } = process.env;
const [carpeta, sedeDestino, usuarioOrigen, modo = 'verificar'] = process.argv.slice(2);
assert.ok(carpeta && sedeDestino && usuarioOrigen && ['verificar', 'aplicar'].includes(modo),
  'Uso: node scripts/importar-almacen-medicamentos.js <carpeta extraída del ZIP> <id sede> <id admin> [verificar|aplicar]');
const prisma = new PrismaClient({datasourceUrl:DATABASE_URL});
const sede = Number(sedeDestino);
const usuario = Number(usuarioOrigen);
assert.ok(sede > 0 && usuario > 0);
const tablas = {
  alm_med_partidas:12, alm_med_productos:4497, alm_med_proveedores:156,
  alm_med_unidades_destino:31, alm_med_solicitantes:0, alm_med_ingresos:3,
  alm_med_lotes:322, alm_med_salidas:2, alm_med_detalle_salidas:2,
  alm_med_cierres_mensuales:1, alm_med_cierre_mensual_detalles:319,
};
function leer(file) {
  return fs.readFileSync(path.resolve(carpeta,'05-base-de-datos',file),'utf8').split(/\r?\n/);
}
const datos = Object.fromEntries(Object.keys(tablas).map(tabla=>[tabla,[]]));
function registrar(tabla,header,values) {
  assert.ok(Object.hasOwn(tablas,tabla));
  const columns=header.split(', ');
  assert.equal(values.length,columns.length);
  const row=Object.fromEntries(columns.map((key,i)=>[key,values[i]]));
  if ('sede_establecimiento_id' in row){
    assert.equal(row.sede_establecimiento_id,'1');
    row.sede_establecimiento_id=sede;
  }
  for (const clave of columns.filter(key=>key.endsWith('_usuario_id'))){
    assert.equal(row[clave],'1');
    row[clave]=usuario;
  }
  if(tabla==='alm_med_productos')assert.equal(row.ampr_medicamento_core_id,null);
  if(tabla==='alm_med_ingresos'){
    assert.match(row.amin_autorizado_por,/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
    assert.ok(['apertura','reembolso','compra_local'].includes(row.amin_numero_orden_compra));
    row.amin_autorizado_por=row.amin_recibido_por;
    row.amin_recibido_por=row.amin_observacion;
    row.amin_observacion=row.amin_tipo_ingreso;
    row.amin_tipo_ingreso=row.amin_numero_orden_compra;
    row.amin_numero_orden_compra=null;
  }
  if(tabla==='alm_med_salidas' && row.amsa_entregado_a){
    row.amsa_entregado_a=row.amsa_entregado_a.replace('ÔÇö','—');
  }
  datos[tabla].push(row);
}
// Aceptar solamente literales de pg_dump. Los comandos del respaldo nunca se ejecutan.
for(const line of leer('alm_med_datos_reales.sql')){
  if(!line.startsWith('INSERT'))continue;
  const [,tabla,header,raw]=line.match(/^INSERT INTO public\.(alm_med_\w+) \(([^)]+)\) VALUES \((.*)\);$/);
  const tokens=raw.match(/'(?:[^']|'')*'|-?\d+(?:\.\d+)?|NULL|true|false/g);
  assert.ok(tokens.join(', ')===raw,'Literal no reconocido');
  const values=tokens.map(v=>v==='NULL'?null:v.startsWith("'")?v.slice(1,-1).replaceAll("''","'"):v);
  registrar(tabla,header,values);
}
const referencia=leer('integra_almacen_test_completo.sql');
const inicio=referencia.findIndex(l=>l.startsWith('COPY public.alm_med_cierre_mensual_detalles ('));
assert.ok(inicio>=0);
const campos=referencia[inicio].match(/\(([^)]+)\) FROM stdin;$/)[1];
for(let i=inicio+1;referencia[i]!=='\\.';i++){
  const values=referencia[i].split('\t').map(v=>{
    if(v==='\\N')return null;
    assert.ok(!v.includes('\\'));
    return v;
  });
  registrar('alm_med_cierre_mensual_detalles',campos,values);
}
const models=Prisma.dmmf.datamodel.models;
for(const [tabla,count] of Object.entries(tablas)){
  assert.equal(datos[tabla].length,count,tabla);
  const campos=models.find(m=>m.dbName===tabla).fields.filter(f=>f.kind==='scalar').map(f=>f.dbName).sort();
  for(const row of datos[tabla])assert.deepEqual(Object.keys(row).sort(),campos);
}

async function importar(tx){
  const e=await tx.establecimiento.findUnique({where:{id:sede}});
  assert.ok(e, 'La sede indicada no existe');
  assert.equal(e.estado,'activo');
  const u=await tx.usuario.findUnique({where:{id:usuario}});
  assert.equal(u?.usuario, 'admin', 'El usuario de origen corresponde al login admin');
  console.log('Sede',e.id,e.nombre,'usuario',u.usuario);
  const nombres=Object.keys(tablas);
  await tx.$executeRawUnsafe('LOCK TABLE '+nombres.map(t=>'public.'+t).join(', ')+' IN SHARE ROW EXCLUSIVE MODE');
  for(const tabla of nombres) {
    const [{count}]=await tx.$queryRawUnsafe('SELECT count(*)::int AS count FROM public.'+tabla);
    if(count)throw new Error('Ya hay registros en '+tabla+'. Se omite toda la carga.');
  }
  for(const tabla of nombres){
    const rows=datos[tabla];
    if(!rows.length)continue;
    const id=models.find(m=>m.dbName===tabla).fields.find(f=>f.isId).dbName;
    const n=await tx.$executeRawUnsafe('INSERT INTO public.'+tabla+' SELECT * FROM json_populate_recordset(NULL::public.'+tabla+', $1::json)',JSON.stringify(rows));
    assert.equal(n,tablas[tabla]);
    const next=Math.max(...rows.map(r=>Number(r[id])))+1;
    assert.ok(Number.isSafeInteger(next)&&next>0);
    await tx.$executeRawUnsafe('ALTER SEQUENCE public.'+tabla+'_'+id+'_seq RESTART WITH '+next);
  }
  console.log('Filas insertadas',tablas);
}
if(modo==='aplicar') {
  prisma.$transaction(importar,{timeout:60000}).then(()=>console.log('COMMIT confirmado')).catch(e=>{
    console.error(e.message.slice(-500));
    process.exitCode=1;
  }).finally(()=>prisma.$disconnect());
} else console.log('Lectura verificada');
