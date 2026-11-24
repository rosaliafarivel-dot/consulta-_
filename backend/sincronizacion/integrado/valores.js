'use strict';
const crypto = require('node:crypto');
const q = s => '"' + s.replace(/"/g, '""') + '"';
const ordenar = v => Array.isArray(v) ? v.map(ordenar) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, ordenar(v[k])])) : v;
const canon = v => JSON.stringify(ordenar(v));
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const mac = (k, v) => crypto.createHmac('sha256', k).update(canon(v)).digest('hex');
const uuid = v => typeof v === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
class Pendiente extends Error { constructor(codigo) { super(codigo); this.codigo = codigo; } }
const parar = s => { throw new Pendiente(s); };
// Cada celda contiene JSON textual de PostgreSQL; los números nunca pasan por
// Number al reconstruir filas, claves, importes ni condiciones SQL.
function filaJson(fila) {
  return '{' + Object.keys(fila).sort().map(c => JSON.stringify(c) + ':' + fila[c].json).join(',') + '}';
}
function validarFila(fila, m) {
  if (!fila || typeof fila !== 'object' || Array.isArray(fila)
    || canon(Object.keys(fila).sort()) !== canon(m.campos.map(f => f.columna).sort())) parar('FILA_INCOMPLETA');
  for (const [col, celda] of Object.entries(fila)) {
    if (!celda || typeof celda.json !== 'string' || typeof celda.sqlNull !== 'boolean') parar('CELDA_INVALIDA');
    let valor; try { valor = JSON.parse(celda.json); } catch { parar('JSON_DE_CELDA_INVALIDO'); }
    if (celda.sqlNull && valor !== null) parar('NULL_INCONSISTENTE');
    const f = m.campos.find(f => f.columna === col);
    if(f.lista&&!celda.sqlNull){
      const R=require('./referencias'),elementos=R.parsear(celda.json);
      if(!Array.isArray(elementos))parar('LISTA_INVALIDA');
      for(const item of elementos){
        if(['Int','BigInt'].includes(f.tipo)&&(!(item instanceof R.Numero)||!/^[-]?\d+$/.test(item.texto)))parar('ENTERO_DE_LISTA_INVALIDO');
        if(f.tipo==='String'&&typeof item!=='string')parar('TEXTO_DE_LISTA_INVALIDO');
      }
      continue;
    }
    if(celda.asset){if(f.tipo!=='Bytes'||celda.sqlNull||celda.json!=='null')parar('CELDA_BINARIA_INVALIDA');require('./archivos').info(celda.asset);continue;}
    if (valor === null && !celda.sqlNull && f.tipo !== 'Json') parar('NULL_INCONSISTENTE');
    if (f.requerido && celda.sqlNull) parar('CAMPO_REQUERIDO_NULO');
    if (['Int','BigInt','Decimal','Float'].includes(f.tipo) && !celda.sqlNull
      && !/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(celda.json)) parar('NUMERO_NO_VALIDO');
    if(['Int','BigInt'].includes(f.tipo)&&!celda.sqlNull&&!/^-?(?:0|[1-9]\d*)$/.test(celda.json))parar('ENTERO_INVALIDO');
  }
}
function clave(fila, m) { return '{' + m.claves.slice().sort().map(c => JSON.stringify(c) + ':' + fila[c].json).join(',') + '}'; }
function celda(valor) { return { json: JSON.stringify(valor), sqlNull: valor == null }; }
function decimal(s) {
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(s);
  if (!match) parar('DECIMAL_INVALIDO');
  const exp = Number(match[4] || 0); if (Math.abs(exp) > 20000) parar('DECIMAL_FUERA_DE_RANGO');
  let digitos = match[2] + (match[3] || ''), escala = (match[3] || '').length - exp;
  digitos = digitos.replace(/^0+/, '') || '0';
  while (digitos.endsWith('0') && digitos.length > 1) { digitos = digitos.slice(0, -1); escala--; }
  return (digitos === '0' ? '' : match[1]) + digitos + 'E' + (digitos === '0' ? 0 : -escala);
}
function fechaCanon(v){
  let s=v instanceof Date?v.toISOString():String(v);
  if(/^\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(s))s='1970-01-01T'+s+'Z';
  else if(/^\d{4}-\d{2}-\d{2}T/.test(s)&&!/(Z|[+-]\d{2}:?\d{2})$/.test(s))s+='Z';
  if(!Number.isFinite(Date.parse(s)))parar('FECHA_INVALIDA');
  return new Date(s).toISOString();
}
function valorCanon(c, f) {
  if (c.sqlNull) return 'SQL_NULL';
  if(f.lista){const R=require('./referencias'),v=R.parsear(c.json);if(!Array.isArray(v))parar('LISTA_INVALIDA');return R.serializar(v.map(x=>x instanceof R.Numero?new R.Numero(decimal(x.texto)):x));}
  if (['Int','BigInt','Decimal','Float'].includes(f.tipo)) return decimal(c.json);
  const v = JSON.parse(c.json);
  if (f.tipo === 'DateTime' && typeof v === 'string') {
    return fechaCanon(v);
  }
  if(f.tipo==='Json'){
    const r=require('./referencias');
    const normalizar=x=>x instanceof r.Numero?new r.Numero(decimal(x.texto)):Array.isArray(x)?x.map(normalizar)
      :x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,normalizar(v)])):x;
    return r.serializar(normalizar(r.parsear(c.json)));
  }
  return c.json;
}
function iguales(a, b, f) { return a && b && valorCanon(a, f) === valorCanon(b, f); }
function exprFila(alias, m) {
  return `jsonb_build_object(${m.campos.map(f => `'${f.columna.replace(/'/g,"''")}',jsonb_build_object('json',COALESCE(to_jsonb(${alias}.${q(f.columna)})::text,'null'),'sqlNull',${alias}.${q(f.columna)} IS NULL)`).join(',')})`;
}
function exprEvento(alias, lado, m) {
  return `jsonb_build_object(${m.campos.map(f => `'${f.columna.replace(/'/g,"''")}',jsonb_build_object('json',COALESCE((${alias}.${lado}->'${f.columna.replace(/'/g,"''")}')::text,'null'),'sqlNull',${alias}.${lado}->'${f.columna.replace(/'/g,"''")}'='null'::jsonb${f.tipo === 'Json' ? ` AND '${f.columna.replace(/'/g,"''")}'=ANY(${alias}.sql_null_${lado})` : ''})`).join(',')})`;
}
function especificaciones(Prisma, globales) {
  const capt = require('./captura-anterior');
  const metas = capt.metadatos(Prisma.dmmf.datamodel.models, globales);
  const mapa = new Map(metas.map(m => [m.modelo, m]));
  for (const modelo of Prisma.dmmf.datamodel.models) {
    const pk = modelo.primaryKey?.fields || modelo.fields.filter(f => f.isId).map(f => f.name);
    const m = mapa.get(modelo.name);
    if (!m) continue;
    for(const f of m.campos)f.lista=!!modelo.fields.find(x=>x.name===f.campo).isList;
    m.unicos = [...modelo.uniqueFields, ...modelo.fields.filter(f => f.isUnique).map(f => [f.name])]
      .map(u => u.map(n => modelo.fields.find(f => f.name === n).dbName || n));
    if(m.claves.length>1)m.unicos.push(m.claves);
    m.generadas = modelo.fields.filter(f => f.isId && f.hasDefaultValue && f.default?.name === 'autoincrement').map(f => f.dbName || f.name);
    m.tecnicos = modelo.fields.filter(f => f.isUpdatedAt || ['creadoEn','actualizadoEn'].includes(f.name)).map(f => f.dbName || f.name);
    m.actualizados = modelo.fields.filter(f=>f.isUpdatedAt).map(f=>f.dbName||f.name);
    m.jsPk = pk;
  }
  for (const nombre of ['Usuario','Establecimiento','FarmadocSucursal']) {
    const modelo = Prisma.dmmf.datamodel.models.find(m => m.name === nombre);
    const permitidos = nombre === 'Usuario' ? ['id','usuario','email','nombre','apellido'] : null;
    const escalares = modelo.fields.filter(f => f.kind !== 'object' && f.name !== 'adminUsuarioId' && (!permitidos || permitidos.includes(f.name)));
    const campos = escalares.map(f => ({ campo: f.name, columna: f.dbName || f.name, tipo: f.type, requerido: f.isRequired }));
    const col = n => campos.find(f => f.campo === n)?.columna;
    mapa.set(nombre, { modelo: nombre, tabla: modelo.dbName, campos, claves: [col('id')], global: true,
      referencia: true, huella: sha(canon(campos)), columnaSede: col('sedeId') || null,
      relaciones: modelo.fields.filter(f => f.kind === 'object' && f.relationFromFields?.length && f.relationFromFields.every(n => col(n)))
        .map(f => ({ destino: f.type, desde: f.relationFromFields.map(col), hacia: f.relationToFields })),
      unicos: nombre === 'Usuario' ? [[col('usuario')],[col('email')]] : nombre === 'Establecimiento' ? [[col('nombre')]] : [[col('nombre'),col('departamentoId')]],
      generadas: [col('id')], tecnicos: campos.filter(f => ['creadoEn','actualizadoEn'].includes(f.campo)).map(f => f.columna) });
  }
  return require('./relaciones-logicas').extender(mapa);
}
module.exports = { q, canon, sha, mac, uuid, Pendiente, parar, filaJson, validarFila, clave, celda, decimal, iguales, exprFila, exprEvento, especificaciones,fechaCanon };
