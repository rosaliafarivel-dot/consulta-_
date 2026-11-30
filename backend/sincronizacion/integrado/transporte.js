'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),https=require('node:https');
const V=require('./valores'),A=require('./almacen'),S=require('./semillas'),R=require('./alcance-regional');
const legado=require('./transporte-anterior');
const MAX=8*1024*1024,CUPO=2*1024*1024;
async function contextoFila(c,tx,m,fila,contextos,visitados,corteOrden=null,previosFijos=null,salidaDeHospital=false){
  require('./relaciones-logicas').comprobar(m,fila);
  if(c.nodo==='principal'&&!m.global&&m.columnaSede&&!salidaDeHospital
    &&!R.permite(await R.idsLocales(tx),c.hospital,m,fila))V.parar('REFERENCIA_FUERA_DEL_HOSPITAL');
  const key=m.modelo+':'+V.clave(fila,m);if(visitados.has(key))return;visitados.add(key);
  if(contextos.length>=500)V.parar('CONTEXTO_DEMASIADO_GRANDE');
  const pk=V.clave(fila,m);
  const [retorno]=await tx.$queryRawUnsafe(`SELECT remota,fuente FROM ${A.TAB}v3_alias WHERE origen=$1 AND modelo=$2 AND local=$3`,c.nodo==='principal'?'hospital':'principal',m.modelo,pk);
  const previos=previosFijos===null?await tx.$queryRawUnsafe(`SELECT evento_id::text AS id FROM ${A.TAB}eventos WHERE origen=$1 AND modelo=$2 AND clave=$3::jsonb AND($4::bigint IS NULL OR orden<=$4::bigint)`,c.nodo,m.modelo,pk,corteOrden):previosFijos.map(id=>({id}));
  contextos.push({modelo:m.modelo,clave:pk,fila,previos:previos.map(x=>x.id),
    retorno:retorno?{clave:retorno.remota,prueba:retorno.fuente.startsWith('EVENTO_')?retorno.fuente.slice(7):null}:null});
  await contextoReferencias(c,tx,m,fila,contextos,visitados);
}
async function contextoReferencias(c,tx,m,fila,contextos,visitados){
  const refs=[...m.relaciones];
  if(m.columnaSede&&!fila[m.columnaSede].sqlNull)refs.push({destino:'Establecimiento',desde:[m.columnaSede],hacia:['id']});
  for(const r of refs){
    if(r.desde.some(col=>fila[col].sqlNull))continue;
    const dm=c.metas.get(r.destino);if(!dm)V.parar('REFERENCIA_SIN_MODELO');
    const pkCols=r.hacia.map(n=>dm.campos.find(f=>f.campo===n)?.columna);if(pkCols.some(x=>!x))V.parar('REFERENCIA_INCOMPATIBLE');
    const pk='{'+pkCols.slice().sort().map(col=>JSON.stringify(col)+':'+fila[r.desde[pkCols.indexOf(col)]].json).join(',')+'}';
    const padre=await A.leer(tx,dm,pk);if(padre)await contextoFila(c,tx,dm,padre,contextos,visitados);
  }
  for(const r of require('./referencias').extras(c,m,fila)){
    const dm=c.metas.get(r.destino),padre=await A.leer(tx,dm,r.clave);
    if(padre)await contextoFila(c,tx,dm,padre,contextos,visitados);
  }
}
async function marco(c,id){
  const [cache]=await c.p.$queryRawUnsafe(`SELECT cuerpo FROM ${A.TAB}v3_marcos_enviados WHERE evento_id=$1::uuid`,id);if(cache)return cache.cuerpo;
  return c.p.$transaction(async tx=>{
    const e=await A.exacto(c,tx,id);if(!e)return null;
    const F=require('./archivos');
    const archivosAntes=e.antes?await F.prepararFila(c,tx,c.metas.get(e.modelo),e.antes,'DELETE'):[];
    const archivosDespues=e.despues?await F.prepararFila(c,tx,c.metas.get(e.modelo),e.despues,e.operacion):[];
    const modelo=c.metas.get(e.modelo),salidaDeHospital=e.antes&&modelo.columnaSede&&e.antes[modelo.columnaSede].json===String(c.hospital);
    const contexto=[];await contextoFila(c,tx,modelo,e.despues||e.antes,contexto,new Set(),e.orden,e.base?e.previos:null,salidaDeHospital);
    if(e.antes&&e.despues)await contextoReferencias(c,tx,c.metas.get(e.modelo),e.antes,contexto,new Set(contexto.map(x=>x.modelo+':'+x.clave)));
    for(const r of contexto){r.archivos=r.modelo===e.modelo&&r.clave===e.clave?(e.despues?archivosDespues:archivosAntes)
      :await F.prepararFila(c,tx,c.metas.get(r.modelo),r.fila,'INSERT');}
    const cuerpo={...e,contexto,archivosAntes,archivosDespues};
    if(Buffer.byteLength(V.canon(cuerpo))>CUPO)V.parar('EVENTO_REQUIERE_FRAGMENTACION');
    await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_marcos_enviados(evento_id,cuerpo) VALUES($1::uuid,$2::jsonb) ON CONFLICT DO NOTHING`,id,V.canon(cuerpo));
    const [persistido]=await tx.$queryRawUnsafe(`SELECT cuerpo FROM ${A.TAB}v3_marcos_enviados WHERE evento_id=$1::uuid`,id);return persistido.cuerpo;
  },{isolationLevel:'RepeatableRead',timeout:60000});
}
async function saliente(c,pedidos=[]){
  if(!Array.isArray(pedidos)||pedidos.length>20||!pedidos.every(V.uuid))V.parar('PETICIONES_INVALIDAS');
  if(!c.ultimaRevisionArchivos||Date.now()-c.ultimaRevisionArchivos>=300000){
    c.ultimaRevisionArchivos=Date.now();
    const fallos=await c.p.$queryRawUnsafe(`SELECT f.evento_id::text AS id FROM ${A.TAB}v3_fallos_salida f JOIN ${A.TAB}eventos e ON e.evento_id=f.evento_id
      WHERE f.codigo='ARCHIVO_LOCAL_NO_DISPONIBLE'
        OR(f.codigo='REFERENCIA_JSON_AMBIGUA' AND e.modelo='CierreCensoEnfermeria')
        OR(f.codigo='REFERENCIA_DE_ORIGEN_REQUIERE_REVISION' AND e.modelo='ConsentimientoProcedimiento')
        OR(f.codigo='REFERENCIA_POLIMORFICA_DESCONOCIDA' AND e.modelo='BitacoraAlmacen')
      ORDER BY f.creado_en,f.evento_id LIMIT 20`);
    for(const f of fallos)try{await marco(c,f.id);await c.p.$executeRawUnsafe(`DELETE FROM ${A.TAB}v3_fallos_salida WHERE evento_id=$1::uuid`,f.id);}catch(e){
      if(!e.codigo&&!['ENOENT','EACCES','ENOTDIR'].includes(e.code))throw e;
      const codigo=e.code==='ENOENT'&&await require('./archivos').pruebaSinArchivo(c,f.id)?'EXCLUIDO_PRUEBA_AUTORIZADO':e.codigo||'ARCHIVO_LOCAL_NO_DISPONIBLE';
      await c.p.$executeRawUnsafe(`UPDATE ${A.TAB}v3_fallos_salida SET codigo=$2,creado_en=now() WHERE evento_id=$1::uuid`,f.id,codigo);
    }
  }
  const peer=c.nodo==='principal'?'hospital':'principal';
  const ids=await c.p.$queryRawUnsafe(`SELECT e.evento_id::text AS id FROM ${A.TAB}eventos e
    WHERE e.origen=$1 ${c.nodo==='principal'?'AND e.afecta_hospital IS TRUE':''}
    AND e.modelo NOT IN('HL7Mensaje','ConsentimientoAcceso','IinUsuarioAlmacen') AND NOT EXISTS(SELECT 1 FROM ${A.TAB}v3_fallos_salida f WHERE f.evento_id=e.evento_id)
    AND (e.evento_id IN(SELECT jsonb_array_elements_text($3::jsonb)::uuid) OR NOT EXISTS(
      SELECT 1 FROM ${A.TAB}confirmaciones a WHERE a.evento_id=e.evento_id AND a.destino=$2)) ORDER BY e.orden LIMIT 20`,c.nodo,peer,V.canon(pedidos));
  const eventos=[];let bytes=0,grandes=0;
  const [semillasPendientes]=await c.p.$queryRawUnsafe(`SELECT EXISTS(SELECT 1 FROM ${A.TAB}v3_semillas WHERE NOT confirmada) OR NOT (SELECT confirmado FROM ${A.TAB}v3_control WHERE id=1) AS hay`);
  for(const r of c.nodo==='principal'&&semillasPendientes.hay?[]:ids){try{const e=await marco(c,r.id);if(!e)continue;const size=Buffer.byteLength(V.canon(e));if(bytes+size>CUPO)break;eventos.push(e);bytes+=size;}catch(e){if(!e.codigo&&!['ENOENT','EACCES','ENOTDIR'].includes(e.code))throw e;grandes++;
    const codigo=e.code==='ENOENT'&&await require('./archivos').pruebaSinArchivo(c,r.id)?'EXCLUIDO_PRUEBA_AUTORIZADO':e.codigo||'ARCHIVO_LOCAL_NO_DISPONIBLE';
    await c.p.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_fallos_salida(evento_id,codigo) VALUES($1::uuid,$2) ON CONFLICT(evento_id) DO UPDATE SET codigo=EXCLUDED.codigo`,r.id,codigo);
  }}
  const txs=[...new Set(eventos.map(e=>e.transaccion))];
  const transacciones=await c.p.$queryRawUnsafe(`SELECT transaccion,count(*)::text AS esperados FROM ${A.TAB}eventos
    WHERE origen=$1 AND modelo NOT IN('HL7Mensaje','ConsentimientoAcceso','IinUsuarioAlmacen') ${c.nodo==='principal'?'AND afecta_hospital IS TRUE':''} AND transaccion IN(SELECT jsonb_array_elements_text($2::jsonb)) GROUP BY transaccion`,c.nodo,V.canon(txs));
  const pedir=await c.p.$queryRawUnsafe(`SELECT e.evento_id::text AS id FROM ${A.TAB}entrantes e
    WHERE e.estado='PENDIENTE' AND e.modelo NOT IN('HL7Mensaje','ConsentimientoAcceso','IinUsuarioAlmacen') AND NOT EXISTS(SELECT 1 FROM ${A.TAB}v3_entradas v WHERE v.evento_id=e.evento_id) LIMIT 20`);
  const alias=await c.p.$queryRawUnsafe(`SELECT id,cuerpo FROM ${A.TAB}v3_notificaciones WHERE NOT confirmada ORDER BY id LIMIT 200`);
  const semillas=c.nodo==='principal'?await c.p.$queryRawUnsafe(`SELECT id,cuerpo FROM ${A.TAB}v3_semillas WHERE NOT confirmada ORDER BY id LIMIT 300`):[];
  let confirmado;
  if(c.nodo==='hospital')confirmado=JSON.parse(fs.readFileSync(path.join(c.home,'integra-conciliacion/identidades-confirmadas-mercury-v1.json'),'utf8'));
  return{version:3,origen:c.nodo,eventos,transacciones,pedir:pedir.map(r=>r.id),alias,semillas,confirmado,grandes,
    solicitudesArchivos:await require('./archivos').solicitudes(c)};
}
function validarPaquete(c,lote){
  const peer=c.nodo==='principal'?'hospital':'principal';
  if(lote?.version!==3||lote.origen!==peer||!Array.isArray(lote.eventos)||lote.eventos.length>20
    ||!Array.isArray(lote.transacciones)||lote.transacciones.length>20)V.parar('PAQUETE_INVALIDO');
  const ids=new Set(),txs=new Map();
  for(const t of lote.transacciones){if(!/^\d+$/.test(t.transaccion)||!/^\d{1,18}$/.test(t.esperados)||BigInt(t.esperados)<1n||txs.has(t.transaccion))V.parar('MANIFIESTO_INVALIDO');txs.set(t.transaccion,t.esperados);}
  for(const original of lote.eventos){const e=require('./esquema-empresa').adaptar(c,original),m=c.metas.get(e.modelo);
    if(!V.uuid(e.evento_id)||ids.has(e.evento_id)||e.origen!==peer||!m||m.referencia||m.tabla!==e.tabla||m.huella!==e.huella_modelo
      ||!['INSERT','UPDATE','DELETE'].includes(e.operacion)||!/^\d+$/.test(e.orden)||!txs.has(e.transaccion)
      ||!Array.isArray(e.contexto)||e.contexto.length>500||typeof e.base!=='boolean')V.parar('EVENTO_INVALIDO');
    if(e.base&&BigInt(e.transaccion)<(1n<<128n)||!e.base&&BigInt(e.transaccion)>=(1n<<128n))V.parar('TIPO_DE_TRANSACCION_INVALIDO');
    if(e.base&&(!Array.isArray(e.previos)||e.previos.length>10000||!e.previos.every(V.uuid)))V.parar('PREDECESORES_INVALIDOS');
    if(e.antes)V.validarFila(e.antes,m);if(e.despues)V.validarFila(e.despues,m);
    if(e.operacion==='UPDATE'&&(!e.antes||!e.despues)||e.operacion==='INSERT'&&(e.antes||!e.despues)||e.operacion==='DELETE'&&(!e.antes||e.despues))V.parar('VERSIONES_INVALIDAS');
    for(const r of e.contexto){const rm=c.metas.get(r.modelo);if(!rm)V.parar('CONTEXTO_INVALIDO');V.validarFila(r.fila,rm);if(V.clave(r.fila,rm)!==r.clave)V.parar('CONTEXTO_INVALIDO');
      if(!Array.isArray(r.previos)||r.previos.length>10000||!r.previos.every(V.uuid))V.parar('PREDECESORES_INVALIDOS');}
    ids.add(e.evento_id);
  }
}
async function guardar(c,lote,nonce){
  validarPaquete(c,lote);
  return c.p.$transaction(async tx=>{
    if(nonce){const r=await tx.$queryRawUnsafe(`INSERT INTO ${A.TAB}nonces(nonce) VALUES($1) ON CONFLICT DO NOTHING RETURNING nonce`,'v3:'+nonce);if(!r.length)V.parar('PETICION_REPETIDA');}
    for(const t of lote.transacciones){
      await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}transacciones_entrantes(origen,transaccion,esperados) VALUES($1,$2,$3::bigint) ON CONFLICT DO NOTHING`,lote.origen,t.transaccion,t.esperados);
      const [r]=await tx.$queryRawUnsafe(`SELECT esperados::text AS n FROM ${A.TAB}transacciones_entrantes WHERE origen=$1 AND transaccion=$2`,lote.origen,t.transaccion);if(r.n!==t.esperados)V.parar('MANIFIESTO_CAMBIADO');
    }
    for(const e of lote.eventos){
      await require('./archivos').recibirManifestos(c,tx,e);
      const h=V.sha(V.canon(e));
      await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_entradas(evento_id,origen,transaccion,cuerpo,huella) VALUES($1::uuid,$2,$3,$4::jsonb,$5) ON CONFLICT DO NOTHING`,e.evento_id,e.origen,e.transaccion,V.canon(e),h);
      const [ex]=await tx.$queryRawUnsafe(`SELECT huella FROM ${A.TAB}v3_entradas WHERE evento_id=$1::uuid`,e.evento_id);if(ex.huella!==h)V.parar('EVENTO_CAMBIADO');
      const [viejo]=await tx.$queryRawUnsafe(`SELECT modelo,transaccion FROM ${A.TAB}entrantes WHERE evento_id=$1::uuid`,e.evento_id);
      if(viejo&&(viejo.modelo!==e.modelo||viejo.transaccion!==e.transaccion))V.parar('UUID_LEGADO_INCOMPATIBLE');
      // La vista legada sirve sólo para estado; el aplicador usa las celdas
      // exactas de v3_entradas y nunca estos valores numéricos de presentación.
      await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}entrantes(evento_id,origen,modelo,transaccion,huella,evento)
        VALUES($1::uuid,$2,$3,$4,$5,$6::jsonb) ON CONFLICT DO NOTHING`,e.evento_id,e.origen,e.modelo,e.transaccion,h,V.canon({evento_id:e.evento_id,origen:e.origen,modelo:e.modelo,operacion:e.operacion}));
    }
    return lote.eventos.map(e=>e.evento_id);
  },{timeout:60000});
}
async function acuses(c,ids){
  if(!Array.isArray(ids)||ids.length>20||!ids.every(V.uuid))V.parar('ACUSES_INVALIDOS');
  for(const id of ids)await c.p.$executeRawUnsafe(`INSERT INTO ${A.TAB}confirmaciones(evento_id,destino)
    SELECT evento_id,$1 FROM ${A.TAB}eventos WHERE evento_id=$2::uuid AND origen=$3 ON CONFLICT DO NOTHING`,c.nodo==='principal'?'hospital':'principal',id,c.nodo);
}
async function aceptarAlias(c,lista){
  if(!Array.isArray(lista)||lista.length>200)V.parar('LISTA_DE_MAPAS_INVALIDA');
  const aceptados=[];
  await c.p.$transaction(async tx=>{for(const item of lista){
    const b=item.cuerpo,m=c.metas.get(b?.modelo);
    if(!m||V.sha(V.canon(b))!==item.id||!V.uuid(b.prueba))continue;
    const [prueba]=await tx.$queryRawUnsafe(`SELECT cuerpo FROM ${A.TAB}v3_marcos_enviados WHERE evento_id=$1::uuid`,b.prueba);
    if(!prueba||!prueba.cuerpo.contexto.some(r=>r.modelo===b.modelo&&r.clave===b.local))continue;
    if(!await A.leer(tx,m,b.local))continue;
    const [borrado]=await tx.$queryRawUnsafe(`SELECT EXISTS(SELECT 1 FROM ${A.TAB}eventos WHERE origen=$1
      AND modelo=$2 AND clave=$3::jsonb AND operacion='DELETE' AND orden>$4::bigint) AS existe`,c.nodo,m.modelo,b.local,prueba.cuerpo.orden);
    if(borrado.existe)continue;
    await A.guardarAlias(tx,c.nodo==='principal'?'hospital':'principal',m,b.remota,b.local,'CONFIRMACION_DE_EVENTO',false);
    aceptados.push(item.id);
  }},{timeout:60000});return aceptados;
}
async function confirmarAlias(c,ids){
  if(!Array.isArray(ids)||ids.length>200)V.parar('ACUSES_DE_MAPAS_INVALIDOS');
  for(const id of ids){if(!/^[a-f0-9]{64}$/.test(id))V.parar('ACUSE_DE_MAPA_INVALIDO');
    await c.p.$executeRawUnsafe(`UPDATE ${A.TAB}v3_notificaciones SET confirmada=true WHERE id=$1`,id);}
}
function leerCuerpo(req){return new Promise((resolve,reject)=>{let n=0;const partes=[];req.on('data',d=>{n+=d.length;if(n>MAX){req.destroy();reject(Error('CUERPO_GRANDE'));}else partes.push(d);});req.on('end',()=>resolve(Buffer.concat(partes)));req.on('error',reject);});}
function responder(res,code,obj,headers={}){res.writeHead(code,{'content-type':'application/json','cache-control':'no-store',...headers});res.end(typeof obj==='string'||Buffer.isBuffer(obj)?obj:V.canon(obj));}
function servidor(c){return async(req,res)=>{
  if(req.url==='/salud'){
    try{const[r]=await c.p.$queryRawUnsafe(`SELECT activo,confirmado FROM ${A.TAB}v3_control WHERE id=1`);return responder(res,200,{servicio:'integra-sync-integrado',version:3,aplicacionAutomatica:!!r?.activo&&!!r?.confirmado});}
    catch{return responder(res,503,{servicio:'integra-sync-integrado',version:3,aplicacionAutomatica:false});}
  }
  if(req.url==='/v1/intercambio')return responder(res,409,{codigo:'ACTUALIZAR_INSTALADOR_HOSPITAL'});
  if(req.url!=='/v3/intercambio')return responder(res,404,{});
  if(req.method!=='POST')return responder(res,405,{});
  try{
    const body=await leerCuerpo(req),ts=req.headers['x-integra-tiempo'],nonce=req.headers['x-integra-nonce'];
    if(!legado.verificarFirma(c.key,'hospital-integrado-v3',ts,nonce,body,req.headers['x-integra-firma']))return responder(res,401,{codigo:'AUTENTICACION'});
    const lote=JSON.parse(body),aceptados=await guardar(c,lote,nonce);
    await require('./archivos').recibirBloques(c,lote.bloques||[]);
    await acuses(c,lote.aceptados||[]);await S.importarConfirmacion(c,lote.confirmado);await S.confirmarSemillas(c,lote.semillasAceptadas||[],lote.semillasRechazadas||[]);
    await confirmarAlias(c,lote.aliasAceptados||[]);const aliasAceptados=await aceptarAlias(c,lote.alias||[]);
    const salida=await saliente(c,lote.pedir||[]),bloques=await require('./archivos').bloques(c,lote.solicitudesArchivos||[]);
    const estadoRemoto=await require('./main').estado(c),b=Buffer.from(V.canon({...salida,aceptados,aliasAceptados,bloques,estadoRemoto}));
    if(b.length>MAX)V.parar('RESPUESTA_GRANDE');
    responder(res,200,b,{'x-integra-firma':legado.firma(c.key,'principal-integrado-v3',ts,nonce,b)});
    c.despertar?.();
  }catch(e){console.error(V.canon({intercambio:false,codigo:e.codigo||e.code||'INTERCAMBIO_NO_COMPLETADO'}));if(!res.headersSent&&!res.destroyed)responder(res,400,{codigo:'INTERCAMBIO_NO_COMPLETADO'});}
};}
function solicitar(c,body,ts,nonce){return new Promise((resolve,reject)=>{
  const u=new URL(c.cfg.url.replace('/v1/','/v3/'));if(u.protocol!=='https:'||u.hostname!=='integra.csc.tecnologia.bo')return reject(Error('URL_INVALIDA'));
  const req=https.request(u,{method:'POST',timeout:60000,headers:{'content-type':'application/json','content-length':body.length,
    'x-integra-tiempo':ts,'x-integra-nonce':nonce,'x-integra-firma':legado.firma(c.key,'hospital-integrado-v3',ts,nonce,body)}},res=>{
    let n=0;const p=[];res.on('data',d=>{n+=d.length;if(n>MAX)req.destroy(Error('RESPUESTA_GRANDE'));else p.push(d);});
    res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(p)}));res.on('error',reject);
  });req.on('timeout',()=>req.destroy(new V.Pendiente('TIEMPO_DE_CONEXION_AGOTADO')));req.on('error',reject);req.end(body);
});}
async function intercambiar(c){
  const salida=await saliente(c,c.pedidos||[]);salida.aceptados=c.aceptados||[];salida.semillasAceptadas=c.semillasAceptadas||[];salida.semillasRechazadas=c.semillasRechazadas||[];salida.aliasAceptados=c.aliasAceptados||[];
  salida.bloques=await require('./archivos').bloques(c,c.solicitudesRecibidas||[]);
  const body=Buffer.from(V.canon(salida)),ts=String(Date.now()),nonce=crypto.randomBytes(16).toString('hex');
  if(body.length>MAX)V.parar('PETICION_GRANDE');
  const r=await solicitar(c,body,ts,nonce);
  if(r.status!==200){const e=new V.Pendiente('RECEPTOR_HTTP_NO_DISPONIBLE');e.httpStatus=r.status;throw e;}
  if(!legado.verificarFirma(c.key,'principal-integrado-v3',ts,nonce,r.body,r.headers['x-integra-firma']))V.parar('RESPUESTA_NO_AUTENTICADA');
  const entrada=JSON.parse(r.body),permitidos=new Set(salida.eventos.map(e=>e.evento_id));
  c.estadoRemoto=entrada.estadoRemoto;
  if(!Array.isArray(entrada.aceptados)||entrada.aceptados.some(id=>!permitidos.has(id)))V.parar('ACUSE_NO_CORRESPONDE');
  const aceptados=await guardar(c,entrada);await acuses(c,entrada.aceptados);
  await require('./archivos').recibirBloques(c,entrada.bloques||[]);c.solicitudesRecibidas=entrada.solicitudesArchivos||[];
  c.aceptados=aceptados;c.pedidos=entrada.pedir||[];const semillas=await S.aceptarSemillas(c,entrada.semillas);c.semillasAceptadas=semillas.aceptadas;c.semillasRechazadas=semillas.rechazadas;
  await confirmarAlias(c,entrada.aliasAceptados||[]);c.aliasAceptados=await aceptarAlias(c,entrada.alias||[]);
  return{enviados:entrada.aceptados.length,recibidos:aceptados.length,semillas:c.semillasAceptadas.length+c.semillasRechazadas.length,
    archivos:(entrada.bloques||[]).length+salida.bloques.length};
}
module.exports={marco,saliente,validarPaquete,guardar,acuses,servidor,intercambiar,aceptarAlias,confirmarAlias};
