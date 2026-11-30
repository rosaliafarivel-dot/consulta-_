'use strict';
const V = require('./valores'), A = require('./almacen');
const { q, canon, sha, parar, clave, celda, filaJson, iguales, validarFila } = V;
const SUJETOS = new Set(['personaId','pacienteId','empleadoId','activoId','contratoId','afiliacionId','titularId','beneficiarioId','solicitudId']);
const ARCHIVOS = new Set(['ArchivoAdjunto','InstanciaDicom','RrhhDocumentoEmpleado']);
const {enlaceUsuarioLocal}=require('./relaciones-logicas');
const R=require('./alcance-regional');
function cambios(m, antes, despues, local) {
  const data = {}, conflicto = [];
  for (const f of m.campos) {
    const col = f.columna;
    if (m.claves.includes(col) || m.tecnicos.includes(col) || enlaceUsuarioLocal(m.modelo,f.campo)) continue;
    if (iguales(antes[col], despues[col], f) || iguales(local[col], despues[col], f)) continue;
    if (!iguales(local[col], antes[col], f)) conflicto.push(col); else data[col] = despues[col];
  }
  return { data, conflicto };
}
function sujetoIgual(m, a, b) {
  return m.campos.filter(f => SUJETOS.has(f.campo)).every(f => iguales(a[f.columna], b[f.columna], f));
}
async function buscar(tx, m, fila, campos) {
  if (!campos.length || campos.some(c => !fila[c] || fila[c].sqlNull)) return [];
  return tx.$queryRawUnsafe(`SELECT ${V.exprFila('t', m)} AS fila FROM public.${q(m.tabla)} t,
    jsonb_populate_record(NULL::public.${q(m.tabla)},$1::jsonb) k
    WHERE ${campos.map(c => `t.${q(c)} IS NOT DISTINCT FROM k.${q(c)}`).join(' AND ')} LIMIT 2 FOR UPDATE OF t`, filaJson(fila));
}
function campo(m, nombre) { return m.campos.find(f => f.campo === nombre)?.columna; }
function nativos(m) {
  if (m.modelo === 'Persona') return [['tipoDocumento','numeroDocumento','complemento'],['matricula']].map(a => a.map(n => campo(m,n)));
  if (m.modelo === 'PersonalEmpleado') return [[campo(m,'ci')]];
  if (m.modelo === 'ActivoCustodio') return m.unicos.filter(cols=>!cols.includes(campo(m,'usuarioId')));
  if (m.modelo === 'ContratoPersonal') return [['empleadoId','numero','fechaInicio'].map(n => campo(m,n))];
  if (m.modelo === 'Afiliacion') return [['personaId','empleadorId','fechaInicio','enteGestor'].map(n => campo(m,n))];
  return m.unicos;
}
async function traducir(c, tx, m, row, frame, cache, pila, anterior=false) {
  require('./relaciones-logicas').comprobar(m,row);
  const fila = Object.fromEntries(Object.entries(row).map(([k,v]) => [k,{...v}]));
  const resolverRef=async(dm,pk)=>{
    if(anterior){const [a]=await tx.$queryRawUnsafe(`SELECT local FROM ${A.TAB}v3_alias WHERE origen=$1 AND modelo=$2 AND remota=$3`,frame.origen,dm.modelo,pk);if(a)return a.local;}
    return resolver(c,tx,dm,pk,frame,cache,pila);
  };
  if(m.modelo==='EventoTrazabilidad'){
    const col=campo(m,'detalle'),sinSede=row[m.columnaSede]?.sqlNull;
    const origen=frame.origen==='hospital'?'Mercury':'Hyperium';
    const prefijo=sinSede?`[Origen ${origen}; sede no identificada; las referencias e IDs del texto corresponden al origen] `
      :`[Origen ${origen}; las referencias e IDs del texto corresponden al hospital] `;
    fila[col]=celda(prefijo+JSON.parse(row[col].json));
  }
  if (m.columnaSede && !fila[m.columnaSede].sqlNull) {
    const site = c.metas.get('Establecimiento'), pk = '{"stb_id":' + fila[m.columnaSede].json + '}';
    const nueva = await resolverRef(site,pk);
    fila[m.columnaSede] = { json: JSON.parse(nueva).stb_id.toString(), sqlNull:false };
  }
  for (const r of m.relaciones) {
    if (r.desde.some(col => fila[col].sqlNull) || (r.destino === 'Usuario' && r.desde.some(col=>enlaceUsuarioLocal(m.modelo,m.campos.find(f=>f.columna===col)?.campo)))) continue;
    const dm = c.metas.get(r.destino); if (!dm) parar('REFERENCIA_SIN_MODELO');
    const columnas = r.hacia.map(n => campo(dm,n));
    const pk = '{' + columnas.slice().sort().map(col => JSON.stringify(col) + ':' + row[r.desde[columnas.indexOf(col)]].json).join(',') + '}';
    const local = await resolverRef(dm,pk);
    // Extraer PKs en PostgreSQL evita redondear claves de 64 bits en JavaScript.
    const [traducida] = await tx.$queryRawUnsafe(`SELECT ${V.exprFila('x',dm)} AS fila FROM jsonb_populate_record(NULL::public.${q(dm.tabla)},$1::jsonb)x`, local);
    r.desde.forEach((col,i) => { fila[col] = traducida.fila[columnas[i]]; });
  }
  if (enlaceUsuarioLocal(m.modelo,'usuarioId')) {
    const col = campo(m,'usuarioId'); if(col) fila[col] = celda(null); // vínculo de acceso exclusivamente local
  }
  await require('./referencias').traducirExtras(c,m,fila,resolverRef);
  return fila;
}
async function resolver(c, tx, m, remota, frame, cache, pila = new Set()) {
  const k = m.modelo + ':' + remota;
  if (cache.has(k)) return cache.get(k);
  const previa = await A.alias(tx,frame.origen,m,remota);
  if (previa) {
    const actual=await A.leer(tx,m,previa);if(!actual)parar('MAPA_APUNTA_A_FILA_AUSENTE');
    const contexto=frame.contexto.find(x=>x.modelo===m.modelo&&x.clave===remota);
    if(m.columnaSede&&contexto&&!contexto.fila[m.columnaSede].sqlNull){
      const dm=c.metas.get('Establecimiento'),sitio=await resolver(c,tx,dm,'{"stb_id":'+contexto.fila[m.columnaSede].json+'}',frame,cache,pila);
      if((actual[m.columnaSede].sqlNull||actual[m.columnaSede].json!==String(JSON.parse(sitio).stb_id))
        &&!(c.nodo==='hospital'&&frame.origen==='principal')&&!(c.nodo==='principal'&&frame.origen==='hospital'))parar('REFERENCIA_CON_CONFLICTO_DE_SEDE');
    }
    cache.set(k,previa);return previa;
  }
  if (pila.has(k)) parar('CICLO_DE_REFERENCIAS');
  const [rechazada]=await tx.$queryRawUnsafe(`SELECT EXISTS(SELECT 1 FROM ${A.TAB}v3_semillas WHERE rechazada
    AND cuerpo->>'modelo'=$1 AND cuerpo->>$2=$3) AS hay`,m.modelo,c.nodo==='principal'?'remota':'local',remota);
  if(rechazada.hay)parar('SEMILLA_CON_CAMBIO_REQUIERE_REVISION');
  const contexto = frame.contexto.find(x => x.modelo === m.modelo && x.clave === remota);
  if (!contexto) parar('REFERENCIA_SIN_CONTEXTO');
  if(contexto.retorno){
    const r=contexto.retorno;
    if(!V.uuid(r.prueba))parar('REFERENCIA_RETORNO_EN_ESPERA');
    const [prueba]=await tx.$queryRawUnsafe(`SELECT cuerpo FROM ${A.TAB}v3_marcos_enviados WHERE evento_id=$1::uuid`,r.prueba);
    if(!prueba||!prueba.cuerpo.contexto.some(x=>x.modelo===m.modelo&&x.clave===r.clave)||!await A.leer(tx,m,r.clave))parar('REFERENCIA_RETORNO_NO_VERIFICADA');
    const [eliminado]=await tx.$queryRawUnsafe(`SELECT EXISTS(SELECT 1 FROM ${A.TAB}eventos WHERE origen=$1 AND modelo=$2 AND clave=$3::jsonb
      AND operacion='DELETE' AND orden>$4::bigint) AS hay`,c.nodo,m.modelo,r.clave,prueba.cuerpo.orden);
    if(eliminado.hay)parar('REFERENCIA_RETORNO_REUTILIZADA');
    await A.guardarAlias(tx,frame.origen,m,remota,r.clave,'RETORNO_VERIFICADO',false);cache.set(k,r.clave);return r.clave;
  }
  validarFila(contexto.fila,m);
  const nuevaPila = new Set([...pila,k]);
  const original = contexto.fila, fila = await traducir(c,tx,m,original,frame,cache,nuevaPila);
  let coincidencias = new Map();
  for (const unique of nativos(m)) {
    // Documento sin complemento y afiliación sin empresa son identidades válidas,
    // a pesar de que sus NULL no participen en la unicidad SQL ordinaria.
    const nulosPermitidos = m.modelo === 'Persona' && unique.length === 3 ? [campo(m,'complemento')]
      : m.modelo === 'Afiliacion' ? [campo(m,'empleadorId')] : [];
    if (unique.some(col => !fila[col] || (fila[col].sqlNull && !nulosPermitidos.includes(col)))) continue;
    const consulta = nulosPermitidos.length ? await tx.$queryRawUnsafe(`SELECT ${V.exprFila('t',m)} AS fila
      FROM public.${q(m.tabla)} t,jsonb_populate_record(NULL::public.${q(m.tabla)},$1::jsonb) k
      WHERE ${unique.map(col => `t.${q(col)} IS NOT DISTINCT FROM k.${q(col)}`).join(' AND ')} LIMIT 2 FOR UPDATE OF t`,filaJson(fila)) : await buscar(tx,m,fila,unique);
    for (const r of consulta) coincidencias.set(clave(r.fila,m),r.fila);
  }
  if(m.modelo==='Usuario'&&(coincidencias.size>1||[...coincidencias.values()].some(row=>m.campos.filter(f=>!m.claves.includes(f.columna)).some(f=>!iguales(fila[f.columna],row[f.columna],f)))))coincidencias.clear();
  if (coincidencias.size > 1) parar('IDENTIDAD_AMBIGUA');
  let local;
  if (coincidencias.size) {
    const [pk, row] = [...coincidencias][0];
    if (!sujetoIgual(m,fila,row)) parar('CLAVE_UNICA_DE_OTRO_SUJETO');
    if(m.columnaSede&&!iguales(fila[m.columnaSede],row[m.columnaSede],m.campos.find(f=>f.columna===m.columnaSede))
      &&!(c.nodo==='principal'&&frame.origen==='hospital')){
      const ids=await R.idsLocales(tx);
      if(!(R.regional(m,fila)&&R.regional(m,row)&&R.permite(ids,c.hospital,m,fila)&&R.permite(ids,c.hospital,m,row)))
      parar('CLAVE_UNICA_EN_OTRA_SEDE');
    }
    if(m.modelo==='Usuario')for(const f of m.campos.filter(f=>!m.claves.includes(f.columna)))
      if(!iguales(fila[f.columna],row[f.columna],f))parar('USUARIO_LOCAL_DIFERENTE');
    if (m.modelo === 'Persona') for (const n of ['nombres','primerApellido','segundoApellido','fechaNacimiento','sexo']) {
      const col = campo(m,n), f = m.campos.find(f => f.columna === col);
      if (!iguales(row[col],fila[col],f)) parar('DOCUMENTO_CON_IDENTIDAD_DIFERENTE');
    }
    if (m.modelo === 'PersonalEmpleado') for (const n of ['nombres','apellidos']) {
      const col = campo(m,n), f = m.campos.find(f => f.columna === col);
      if (!iguales(row[col],fila[col],f)) parar('CI_DE_EMPLEADO_DIFERENTE');
    }
    local = pk;
  } else {
    if (m.referencia) {
      if(m.modelo==='Establecimiento'){
        const nombre=JSON.parse(fila[campo(m,'nombre')].json);
        if(!/Caja de Salud de Caminos/i.test(nombre))parar('SEDE_NO_INSTITUCIONAL');
        fila[campo(m,'estado')]=celda('inactivo');
      }else if(m.modelo==='FarmadocSucursal')fila[campo(m,'activo')]=celda(false);
      else if(m.modelo==='Usuario')local=await require('./actores').referencia(c,tx,m,fila,frame.origen,remota);
      else parar('REFERENCIA_LOCAL_NO_CONFIGURADA');
    }
    // Sin clave natural no deducir identidad por compartir el mismo ID.
    // Las identidades de la copia necesitan su semilla verificada aparte.
    if (!frame.base && m.modelo === frame.modelo && frame.operacion !== 'INSERT') parar('IDENTIDAD_NO_CONCILIADA');
    if(!local){await require('./archivos').materializar(c,tx,m,fila,{...frame,clave:remota,archivos:contexto.archivos||[]},null,false,true);
      local = await A.escribir(tx,m,fila,null,true);}
    cache.creadas ||= new Set();cache.creadas.add(k);
    for(const id of contexto.previos||[])await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_entradas SET estado='CUBIERTO_POR_BASE'
      WHERE evento_id=$1::uuid AND origen=$2 AND cuerpo->>'modelo'=$3 AND cuerpo->>'clave'=$4 AND estado IN('PENDIENTE','ESPERA','CONFLICTO')`,id,frame.origen,m.modelo,remota);
  }
  await A.guardarAlias(tx,frame.origen,m,remota,local,'EVENTO_'+frame.evento_id);
  cache.set(k,local); return local;
}
async function aplicarFrame(c,tx,e,cache) {
  e=require('./esquema-empresa').adaptar(c,e);
  const m = c.metas.get(e.modelo);
  if (!m || m.referencia || m.huella !== e.huella_modelo) parar('ESTRUCTURA_NO_COMPATIBLE');
  if (require('./politica').locales.has(m.modelo)) parar('CONFIGURACION_LOCAL_NO_REPLICABLE');
  if (e.antes) validarFila(e.antes,m); if(e.despues)validarFila(e.despues,m);
  if (e.clave !== clave(e.despues || e.antes,m)) parar('CLAVE_NO_COINCIDE');
  if (e.antes && e.despues && clave(e.antes,m) !== clave(e.despues,m)) parar('CAMBIO_DE_PK_NO_PERMITIDO');
  let local = await A.alias(tx,e.origen,m,e.clave);
  let eraNueva = false;
  if (!local && e.operacion === 'DELETE') parar('BORRADO_SIN_IDENTIDAD');
  if (!local) local = await resolver(c,tx,m,e.clave,e,cache);
  eraNueva=cache.creadas?.has(m.modelo+':'+e.clave)||false;
  const actual = await A.leer(tx,m,local,true); if(!actual)parar('FILA_LOCAL_AUSENTE');
  const antes = e.antes ? await traducir(c,tx,m,e.antes,e,cache,new Set(),true) : null;
  const despues = e.despues ? await traducir(c,tx,m,e.despues,e,cache,new Set()) : null;
  if(antes)await require('./archivos').materializar(c,tx,m,antes,e,actual,true);
  if(despues)await require('./archivos').materializar(c,tx,m,despues,e,actual,false);
  // Una sede nula no permite atribuir datos clínicos a una sucursal. Las
  // bitácoras textuales pueden conservarla con procedencia del origen.
  if (!m.global && m.columnaSede) {
    const site = m.columnaSede, ids=await R.idsLocales(tx);
    const esH = row => row && R.permite(ids,c.hospital,m,row);
    const auditoria = ['EventoTrazabilidad','EventoAuditoria'].includes(m.modelo);
    const cargaCentral=e.base&&c.nodo==='principal'&&e.origen==='hospital';
    if (!auditoria && !cargaCentral && !esH(antes) && !esH(despues)) parar('SEDE_NO_AUTORIZADA');
    if (!eraNueva && !auditoria && !cargaCentral && !esH(actual) && !esH(despues)) parar('SEDE_LOCAL_NO_AUTORIZADA');
    if(e.operacion==='UPDATE'&&!eraNueva&&!iguales(actual[site],antes[site],m.campos.find(f=>f.columna===site))
      &&!iguales(actual[site],despues[site],m.campos.find(f=>f.columna===site))&&!(c.nodo==='principal'&&e.origen==='hospital'))parar('CONFLICTO_DE_SEDE');
  }
  if (e.operacion === 'UPDATE') {
    for (const col of m.claves) { antes[col]=actual[col]; despues[col]=actual[col]; }
    const cambio = cambios(m,antes,despues,actual);
    if(cambio.conflicto.length&&c.nodo==='principal'&&e.origen==='hospital'){
      await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_conflictos(evento_id,codigo,version_remota,version_local)
        VALUES($1::uuid,'RESUELTO_CONSERVAR_HYPERIUM',$2::jsonb,$3::jsonb) ON CONFLICT(evento_id) DO UPDATE SET codigo=EXCLUDED.codigo,version_remota=EXCLUDED.version_remota,version_local=EXCLUDED.version_local`,e.evento_id,V.filaJson(despues),V.filaJson(actual));
    }else if (cambio.conflicto.length && !(c.nodo==='hospital'&&e.origen==='principal')) {const e=new V.Pendiente('CONFLICTO_DE_EDICION');e.versionLocal=actual;throw e;}
    // Los campos JSON/polimórficos y archivos necesitan adaptadores de referencia
    // antes de permitir modificaciones; no se marcan silenciosamente aplicados.
    if(c.nodo==='principal'&&e.origen==='hospital'&&cambio.conflicto.length){
      // Hyperium es la versión elegida en un conflicto de edición concurrente.
    }else if(c.nodo==='hospital'&&e.origen==='principal'){
      const data={};for(const f of m.campos)if(!m.claves.includes(f.columna)&&!m.tecnicos.includes(f.columna)
        &&!enlaceUsuarioLocal(m.modelo,f.campo))data[f.columna]=despues[f.columna];
      if(Object.keys(data).some(k=>!iguales(data[k],actual[k],m.campos.find(f=>f.columna===k)))){
        await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_conflictos(evento_id,codigo,version_remota,version_local)
          VALUES($1::uuid,'RESUELTO_CONSERVAR_HYPERIUM',$2::jsonb,$3::jsonb) ON CONFLICT(evento_id) DO UPDATE SET codigo=EXCLUDED.codigo,version_remota=EXCLUDED.version_remota,version_local=EXCLUDED.version_local`,e.evento_id,V.filaJson(despues),V.filaJson(actual));
        await A.escribir(tx,m,data,local,false);
      }
    }else if (Object.keys(cambio.data).length) await A.escribir(tx,m,cambio.data,local,false);
  } else if (e.operacion === 'DELETE') {
    for (const f of m.campos.filter(f=>!m.claves.includes(f.columna)&&!m.tecnicos.includes(f.columna)&&!enlaceUsuarioLocal(m.modelo,f.campo))) if(!iguales(antes[f.columna],actual[f.columna],f))parar('BORRADO_CON_CAMBIOS_LOCALES');
    const fks=await tx.$queryRawUnsafe(`SELECT ns.nspname AS esquema,t.relname AS tabla,
      ARRAY(SELECT a.attname FROM unnest(co.conkey) WITH ORDINALITY k(n,pos) JOIN pg_attribute a ON a.attrelid=co.conrelid AND a.attnum=k.n ORDER BY k.pos) AS desde,
      ARRAY(SELECT a.attname FROM unnest(co.confkey) WITH ORDINALITY k(n,pos) JOIN pg_attribute a ON a.attrelid=co.confrelid AND a.attnum=k.n ORDER BY k.pos) AS hacia
      FROM pg_constraint co JOIN pg_class t ON t.oid=co.conrelid JOIN pg_namespace ns ON ns.oid=t.relnamespace
      WHERE co.contype='f' AND co.confrelid=$1::regclass`,'public.'+q(m.tabla));
    for(const rel of fks){const[n]=await tx.$queryRawUnsafe(`SELECT EXISTS(SELECT 1 FROM ${q(rel.esquema)}.${q(rel.tabla)} h,
      jsonb_populate_record(NULL::public.${q(m.tabla)},$1::jsonb)p WHERE ${rel.desde.map((col,i)=>`h.${q(col)}=p.${q(rel.hacia[i])}`).join(' AND ')}) AS existe`,local);if(n.existe)parar('BORRADO_TIENE_DEPENDENCIAS');}
    for (const hijo of c.metas.values()) for (const rel of hijo.relaciones.filter(r=>r.destino===m.modelo)) {
      const cols = rel.hacia.map(n=>campo(m,n));
      const [n] = await tx.$queryRawUnsafe(`SELECT EXISTS(SELECT 1 FROM public.${q(hijo.tabla)} h,
        jsonb_populate_record(NULL::public.${q(m.tabla)},$1::jsonb)p WHERE ${rel.desde.map((col,i)=>`h.${q(col)}=p.${q(cols[i])}`).join(' AND ')}) AS existe`,local);
      if(n.existe)parar('BORRADO_TIENE_DEPENDENCIAS');
    }
    await tx.$executeRawUnsafe(`DELETE FROM public.${q(m.tabla)} t WHERE ${A.wherePk(m,local)}`,local);
    await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_alias SET borrada=true WHERE origen=$1 AND modelo=$2 AND remota=$3`,e.origen,m.modelo,e.clave);
  } else if (!eraNueva) {
    const distintos = m.campos.filter(f=>!m.claves.includes(f.columna)&&!m.tecnicos.includes(f.columna)
      && !enlaceUsuarioLocal(m.modelo,f.campo)).some(f=>!iguales(despues[f.columna],actual[f.columna],f));
    if(distintos&&c.nodo==='principal'&&e.origen==='hospital'&&e.base){
      await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_conflictos(evento_id,codigo,version_remota,version_local)
        VALUES($1::uuid,'RESUELTO_CONSERVAR_HYPERIUM',$2::jsonb,$3::jsonb) ON CONFLICT(evento_id) DO UPDATE SET codigo=EXCLUDED.codigo,version_remota=EXCLUDED.version_remota,version_local=EXCLUDED.version_local`,e.evento_id,V.filaJson(despues),V.filaJson(actual));
    }else if(distintos&&c.nodo==='hospital'&&e.origen==='principal'&&e.base){
      const data={};for(const f of m.campos)if(!m.claves.includes(f.columna)&&!m.tecnicos.includes(f.columna)
        &&!enlaceUsuarioLocal(m.modelo,f.campo))data[f.columna]=despues[f.columna];
      await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_conflictos(evento_id,codigo,version_remota,version_local)
        VALUES($1::uuid,'RESUELTO_CONSERVAR_HYPERIUM',$2::jsonb,$3::jsonb) ON CONFLICT(evento_id) DO UPDATE SET codigo=EXCLUDED.codigo,version_remota=EXCLUDED.version_remota,version_local=EXCLUDED.version_local`,e.evento_id,V.filaJson(despues),V.filaJson(actual));
      await A.escribir(tx,m,data,local,false);
    }else if (distintos) {const err=new V.Pendiente(e.base?'DIFERENCIA_DE_CARGA_INICIAL':'INSERT_YA_EXISTE_CON_DIFERENCIAS');err.versionLocal=actual;throw err;}
  }
  await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_entradas SET estado='APLICADO',codigo=NULL WHERE evento_id=$1::uuid`,e.evento_id);
  await tx.$executeRawUnsafe(`UPDATE ${A.TAB}entrantes SET estado='APLICADO' WHERE evento_id=$1::uuid`,e.evento_id);
  if(e.base&&Array.isArray(e.previos))for(const id of e.previos) {
    await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_entradas SET estado='CUBIERTO_POR_BASE' WHERE evento_id=$1::uuid AND origen=$2
      AND cuerpo->>'modelo'=$3 AND cuerpo->>'clave'=$4 AND estado IN('PENDIENTE','ESPERA','CONFLICTO')`,id,e.origen,m.modelo,e.clave);
  }
}
async function aplicarPendientes(c,limiteMs=1500) {
  const [control]=await c.p.$queryRawUnsafe(`SELECT activo,confirmado FROM ${A.TAB}v3_control WHERE id=1`);
  if(!control?.activo||!control.confirmado)return{aplicados:0,conflictos:0,esperandoConfirmacion:true};
  if(c.nodo==='principal'){
    const [pendiente]=await c.p.$queryRawUnsafe(`SELECT EXISTS(SELECT 1 FROM ${A.TAB}v3_semillas WHERE NOT confirmada) AS hay`);
    if(pendiente.hay)return{aplicados:0,conflictos:0,esperandoSemillas:true};
  }
  const inicio=Date.now();let aplicados=0,conflictos=0;
  const grupos=await c.p.$queryRawUnsafe(`SELECT origen,transaccion FROM ${A.TAB}v3_entradas WHERE estado IN('PENDIENTE','ESPERA','CONFLICTO')
    GROUP BY origen,transaccion ORDER BY min(intentos),min((cuerpo->>'orden')::numeric) LIMIT 50`);
  for(const g of grupos) {
    if(Date.now()-inicio>limiteMs)break;
    try {
      const n=await c.p.$transaction(async tx=>{
        await tx.$executeRawUnsafe("SET LOCAL lock_timeout='2s'");
        await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(74120318)');
        await tx.$executeRawUnsafe("SET LOCAL integra.sync_aplicando_remoto='1'");
        if(c.nodo==='principal')await tx.$queryRawUnsafe("SELECT set_config('integra.sync_enlace_origen',$1,true)",g.origen);
        const [manifest]=await tx.$queryRawUnsafe(`SELECT esperados::text AS n FROM ${A.TAB}transacciones_entrantes WHERE origen=$1 AND transaccion=$2`,g.origen,g.transaccion);
        const rows=await tx.$queryRawUnsafe(`SELECT cuerpo,estado FROM ${A.TAB}v3_entradas WHERE origen=$1 AND transaccion=$2 FOR UPDATE`,g.origen,g.transaccion);
        if(!manifest||manifest.n!==String(rows.length))parar('TRANSACCION_INCOMPLETA');
        const pendientes=rows.filter(r=>['PENDIENTE','ESPERA','CONFLICTO'].includes(r.estado)).map(r=>r.cuerpo).sort((a,b)=>BigInt(a.orden)<BigInt(b.orden)?-1:1);
        const cache=new Map();for(const e of pendientes)await aplicarFrame(c,tx,e,cache);return pendientes.length;
      },{isolationLevel:'Serializable',timeout:60000});aplicados+=n;
    }catch(e){
      const codigo=e.codigo||e.meta?.code||e.code||'APLICACION_NO_COMPLETADA';
      if(codigo==='TRANSACCION_INCOMPLETA')continue;
      await c.p.$transaction(async tx=>{
        const espera=/REFERENCIA|IDENTIDAD_NO_CONCILIADA|ARCHIVO|CICLO|MAPA_APUNTA/.test(codigo);
        await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_entradas SET codigo=$3,intentos=intentos+1,estado=$4 WHERE origen=$1 AND transaccion=$2 AND estado IN('PENDIENTE','ESPERA','CONFLICTO')`,g.origen,g.transaccion,codigo,espera?'ESPERA':'CONFLICTO');
        // El diario conserva ambas versiones de origen. Nunca se purgan eventos.
        await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_conflictos(evento_id,codigo,version_remota,version_local)
          SELECT evento_id,$3,cuerpo,$4::jsonb FROM ${A.TAB}v3_entradas WHERE origen=$1 AND transaccion=$2 AND estado IN('ESPERA','CONFLICTO')
          ON CONFLICT(evento_id) DO UPDATE SET codigo=EXCLUDED.codigo,version_local=COALESCE(${A.TAB}v3_conflictos.version_local,EXCLUDED.version_local)`,g.origen,g.transaccion,codigo,e.versionLocal?canon(e.versionLocal):null);
      });conflictos++;
    }
  }
  return{aplicados,conflictos};
}
module.exports={cambios,sujetoIgual,resolver,traducir,aplicarFrame,aplicarPendientes};
