'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {createRequire}=require('node:module');
const V=require('./valores'),A=require('./almacen'),S=require('./semillas'),T=require('./transporte'),P=require('./aplicar');
async function cargar(nodo,opciones={}){
  const backend=process.cwd(),req=createRequire(path.join(backend,'package.json'));
  if(req('./package.json').name!=='integra-backend')V.parar('EJECUTAR_DESDE_BACKEND');
  req('dotenv').config({path:path.join(backend,'.env')});
  const dbUrl=new URL(process.env.DATABASE_URL);
  if(!['postgres:','postgresql:'].includes(dbUrl.protocol)||!['localhost','127.0.0.1','[::1]'].includes(dbUrl.hostname)
    ||decodeURIComponent(dbUrl.pathname)!=='/integra')V.parar('BASE_NO_LOCAL');
  const equipo={principal:'hyperium-hpelitedesk800g2twr',hospital:'mercury-systemproductname'}[nodo];
  if(!equipo||process.platform!=='linux'||os.hostname()!==equipo||process.getuid()===0)V.parar('EQUIPO_O_USUARIO_INVALIDO');
  const home=os.homedir(),directorio=path.join(home,'integra-sync-integrado'),cache=path.join(directorio,'cache');
  const cfg=JSON.parse(fs.readFileSync(path.join(home,'integra-transporte-real/configuracion.json'),'utf8'));
  if(cfg.nodo!==nodo||cfg.version!==1||!/^[a-f0-9]{64}$/.test(cfg.claveHmac))V.parar('CONFIGURACION_DE_TRANSPORTE_INVALIDA');
  const {PrismaClient,Prisma}=req('@prisma/client'),p=new PrismaClient();
  try{
    const [config]=await p.$queryRawUnsafe('SELECT nodo,hospital_sede_local FROM integra_sync_runtime.configuracion WHERE id=1');
    if(config.nodo!==nodo||config.hospital_sede_local!==(nodo==='principal'?18:16))V.parar('CONFIGURACION_LOCAL_DISTINTA');
    const metas=V.especificaciones(Prisma,req('./config/catalogos-globales-sede.json').modelos),E=require('./esquema-empresa');
    const bases=require('./captura-anterior').metadatos(Prisma.dmmf.datamodel.models,req('./config/catalogos-globales-sede.json').modelos);
    const empresa=E.objetivo(bases.find(m=>m.modelo==='Empresa'));
    metas.set('Empresa',{...metas.get('Empresa'),...empresa,campos:empresa.campos.map(f=>({...f,lista:false}))});
    const registros=await p.$queryRawUnsafe('SELECT modelo,tabla,huella,definicion FROM integra_sync_runtime.modelos');
    if(registros.length!==[...metas.values()].filter(m=>!m.referencia).length)V.parar('MODELOS_DE_CAPTURA_INCOMPATIBLES');
    let ampliarEmpresa=null;
    for(const r of registros)if(metas.get(r.modelo)?.huella!==r.huella){
      if(opciones.prepararEsquema&&r.modelo==='Empresa'&&E.compatible(empresa,{...r.definicion,huella:r.huella}))ampliarEmpresa={empresa,anterior:{...r.definicion,huella:r.huella}};
      else V.parar('ESQUEMA_DE_CAPTURA_REQUIERE_REVISION');
    }
    return{nodo,backend,home,directorio,cache,cfg,key:Buffer.from(cfg.claveHmac,'hex'),p,PrismaClient,Prisma,req,dbUrl,
      hospital:config.hospital_sede_local,metas,ampliarEmpresa,modelos:new Map(registros.map(r=>[r.modelo,r])),reglas:require('./referencias').reglas(metas),...opciones};
  }catch(e){await p.$disconnect();throw e;}
}
async function estado(c){
  return c.p.$transaction(async tx=>{
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    const [ctrl]=await tx.$queryRawUnsafe(`SELECT publicado,activo,migrado,confirmado FROM ${A.TAB}v3_control WHERE id=1`);
    const [out]=await tx.$queryRawUnsafe(`SELECT count(*)::text AS pendientes FROM ${A.TAB}eventos e WHERE e.origen=$1
      AND e.modelo NOT IN('HL7Mensaje','ConsentimientoAcceso','IinUsuarioAlmacen') ${c.nodo==='principal'?'AND e.afecta_hospital IS TRUE':''}
      AND NOT EXISTS(SELECT 1 FROM ${A.TAB}confirmaciones a WHERE a.evento_id=e.evento_id AND a.destino=$2)
      AND NOT EXISTS(SELECT 1 FROM ${A.TAB}v3_fallos_salida f WHERE f.evento_id=e.evento_id AND f.codigo='EXCLUIDO_PRUEBA_AUTORIZADO')`,c.nodo,c.nodo==='principal'?'hospital':'principal');
    const entradas=await tx.$queryRawUnsafe(`SELECT estado,codigo,count(*)::text AS cantidad FROM ${A.TAB}v3_entradas GROUP BY estado,codigo ORDER BY estado,codigo`);
    const [pend]=await tx.$queryRawUnsafe(`SELECT count(*) FILTER(WHERE NOT confirmada)::text AS pendientes,
      count(*) FILTER(WHERE rechazada)::text AS rechazadas FROM ${A.TAB}v3_semillas`);
    const [files]=await tx.$queryRawUnsafe(`SELECT count(*) FILTER(WHERE NOT completo)::text AS pendientes FROM ${A.TAB}v3_archivos`);
    const fallos=await tx.$queryRawUnsafe(`SELECT f.codigo,e.modelo,count(*)::text AS cantidad FROM ${A.TAB}v3_fallos_salida f JOIN ${A.TAB}eventos e ON e.evento_id=f.evento_id WHERE f.codigo<>'EXCLUIDO_PRUEBA_AUTORIZADO' GROUP BY f.codigo,e.modelo`);
    const exclusiones=await tx.$queryRawUnsafe(`SELECT e.modelo,count(*)::text AS cantidad FROM ${A.TAB}v3_fallos_salida f JOIN ${A.TAB}eventos e ON e.evento_id=f.evento_id WHERE f.codigo='EXCLUIDO_PRUEBA_AUTORIZADO' GROUP BY e.modelo ORDER BY e.modelo`);
    const [aliases]=await tx.$queryRawUnsafe(`SELECT count(*)::text AS cantidad FROM ${A.TAB}v3_alias`);
    const pendientes=entradas.filter(r=>!['APLICADO','CUBIERTO_POR_BASE'].includes(r.estado)).reduce((s,r)=>s+BigInt(r.cantidad),0n);
    return{version:3,nodo:c.nodo,servicioConfigurado:!!ctrl.activo,cargaInicialPublicada:!!ctrl.publicado,
      cambiosAutomaticos:!!ctrl.activo,identidadesConfirmadas:!!ctrl.confirmado,intervaloSegundos:300,salientesPendientes:out.pendientes,entradas,semillas:pend,archivos:files,
      fallosDeSalida:fallos,archivosDePruebaExcluidos:exclusiones,mapasInstalados:aliases.cantidad,conflictosDeSedeSeConservan:true,
      sincronizacionCompleta:!!ctrl.activo&&!!ctrl.confirmado&&!!ctrl.publicado&&out.pendientes==='0'&&pendientes===0n&&pend.pendientes==='0'&&pend.rechazadas==='0'&&files.pendientes==='0'&&fallos.length===0};
  },{isolationLevel:'RepeatableRead',timeout:30000});
}
async function inicializar(c){
  const pasos=[['importar_mapas',()=>S.importarMapasInstalados(c)],['regularizar_datos',()=>require('./migraciones').preparar(c)],
    ...(c.nodo==='principal'?[['conciliar_semillas',()=>S.prepararSemillas(c)]]:[]),['publicar_base',()=>A.publicarBase(c)]];
  for(const[subpaso,trabajo]of pasos)try{await trabajo();}catch(e){e.subpaso=subpaso;throw e;}
}
function errorSeguro(e){
  const ubicacion=String(e.stack||'').split('\n').map(l=>l.match(/[/\\](main|semillas|almacen|migraciones|valores|instalador)\.js:(\d+):\d+/)).find(Boolean);
  return{codigo:e.codigo||e.code||'OPERACION_NO_COMPLETADA',subpaso:e.subpaso,httpStatus:e.httpStatus,
    tipoError:e.name,ubicacion:ubicacion?ubicacion[1]+'.js:'+ubicacion[2]:undefined,
    ...(e.code==='ENOENT'&&typeof e.path==='string'?{archivoFaltante:e.path}:{})};
}
function redPendiente(e){return ['ECONNREFUSED','ECONNRESET','ENOTFOUND','EAI_AGAIN','ETIMEDOUT','ENETUNREACH','EHOSTUNREACH','TIEMPO_DE_CONEXION_AGOTADO'].includes(e.codigo||e.code)
  ||e.codigo==='RECEPTOR_HTTP_NO_DISPONIBLE'&&[404,502,503,504].includes(e.httpStatus);}
async function ciclo(c,maxMs=210000){
  const inicio=Date.now(),resumen={enviados:0,recibidos:0,aplicados:0,conflictos:0,bloques:0};
  for(let i=0;i<3000&&Date.now()-inicio<maxMs;i++){
    const r=await T.intercambiar(c),a=await P.aplicarPendientes(c,1000);
    resumen.enviados+=r.enviados;resumen.recibidos+=r.recibidos;resumen.aplicados+=a.aplicados;resumen.conflictos+=a.conflictos;resumen.bloques+=r.archivos;
    if(!r.enviados&&!r.recibidos&&!r.semillas&&!r.archivos&&!c.aliasAceptados?.length&&!c.aceptados?.length)break;
  }
  return{...resumen,principal:c.estadoRemoto||null};
}
async function finalizar(c){
  const guardarResultado=(obj,nombre)=>{const destino=path.join(c.directorio,nombre),tmp=destino+'.'+require('node:crypto').randomUUID();fs.writeFileSync(tmp,V.canon(obj),{mode:0o600,flag:'wx'});fs.renameSync(tmp,destino);};
  if(c.nodo==='principal')await c.p.$transaction(async tx=>{
    const [hecho]=await tx.$queryRawUnsafe(`SELECT EXISTS(SELECT 1 FROM ${A.TAB}v3_migraciones WHERE id='politica-hyperium-v1') AS hecho`);
    if(!hecho.hecho){
      await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_semillas SET confirmada=false,rechazada=false WHERE rechazada`);
      await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_migraciones(id,datos) VALUES('politica-hyperium-v1',$1::jsonb)`,V.canon({politica:'conservar-version-hyperium',aprobadoPor:'usuario',aplicadaEn:new Date().toISOString()}));
    }
  },{timeout:30000});
  if(c.nodo==='principal'){
    const aplicacion=await P.aplicarPendientes(c,15000);
    const resultado={nodo:c.nodo,politica:'conservar-version-hyperium',politicaPreparada:true,aplicacion,estado:await estado(c),siguiente:'Ejecutar --finalizar en Mercury para intercambiar y drenar la cola.'};guardarResultado(resultado,'resultado-final-principal.json');console.log(V.canon(resultado));return;
  }
  const inicio=Date.now(),limite=3*60*60*1000;
  let ciclos=0,progreso=0,ultimo,firmaAnterior,ciclosSinAvance=0;
  const informar=resultado=>{
    guardarResultado(resultado,'resultado-final-hospital.json');
    console.log(V.canon(resultado));
  };
  console.log(V.canon({nodo:c.nodo,paso:'intercambiando_con_hyperium'}));
  while(Date.now()-inicio<limite){
    let r;
    try{r=await ciclo(c,30000);}catch(e){
      if(!redPendiente(e))throw e;
      informar({nodo:c.nodo,completado:false,intercambioPendiente:true,...errorSeguro(e),estado:await estado(c),estadoPrincipal:c.estadoRemoto??null});return;
    }
    ciclos++;progreso+=r.enviados+r.recibidos+r.aplicados+r.bloques;
    ultimo=await estado(c);
    const resultado={nodo:c.nodo,ciclos,progreso,estado:ultimo,estadoPrincipal:r.principal};
    if(ultimo.sincronizacionCompleta&&r.principal?.sincronizacionCompleta){informar({...resultado,completado:true});return;}
    const firma=V.canon([ultimo,r.principal]);
    ciclosSinAvance=firma===firmaAnterior&&!r.bloques?ciclosSinAvance+1:0;
    firmaAnterior=firma;
    if(ciclosSinAvance>=6){informar({...resultado,completado:false,requiereRevision:true,codigo:'PENDIENTES_SIN_AVANCE'});return;}
    if(ciclosSinAvance===0||ciclosSinAvance===3)console.log(V.canon({paso:'intercambio',ciclos,progreso,
      enviosMercury:ultimo.salientesPendientes,enviosHyperium:r.principal?.salientesPendientes}));
    if(ciclosSinAvance)await new Promise(resolve=>setTimeout(resolve,5000));
  }
  informar({nodo:c.nodo,completado:false,ciclos,progreso,estado:ultimo,estadoPrincipal:c.estadoRemoto??null,
    requiereRevision:true,codigo:'TIEMPO_MAXIMO_DE_DRENAJE'});
}
async function finalizarNodo(nodo){const c=await cargar(nodo);try{await finalizar(c);}finally{await c.p.$disconnect();}}
async function main(){
  const[modo,nodo,...extra]=process.argv.slice(2);if(extra.length||!['servidor','ciclo','estado','inicializar','finalizar'].includes(modo))V.parar('USO_INVALIDO');
  const c=await cargar(nodo);
  if(modo==='finalizar'){try{await finalizar(c);}finally{await c.p.$disconnect();}return;}
  if(modo==='estado'){try{console.log(V.canon(await estado(c)));}finally{await c.p.$disconnect();}return;}
  if(modo==='inicializar'){try{await inicializar(c);console.log(V.canon(await estado(c)));}finally{await c.p.$disconnect();}return;}
  if(modo==='ciclo'){
    if(nodo!=='hospital')V.parar('CICLO_SOLO_EN_HOSPITAL');
    try{const r=await ciclo(c);console.log(V.canon({...r,estado:await estado(c)}));}
    catch(e){if(!redPendiente(e))throw e;console.log(V.canon({intercambioPendiente:true,...errorSeguro(e),reintentoAutomaticoSegundos:300,estado:await estado(c)}));}
    finally{await c.p.$disconnect();}return;
  }
  if(nodo!=='principal')V.parar('SERVIDOR_SOLO_EN_PRINCIPAL');
  let trabajando=false,pendiente=false;
  const ejecutar=async()=>{if(trabajando){pendiente=true;return;}trabajando=true;
    try{await P.aplicarPendientes(c,4000);}catch(e){console.error(V.canon(errorSeguro(e)));}
    finally{trabajando=false;if(pendiente){pendiente=false;setImmediate(ejecutar);}}};
  c.despertar=()=>{setImmediate(ejecutar);};
  const servidor=http.createServer(T.servidor(c));servidor.requestTimeout=90000;servidor.headersTimeout=15000;servidor.maxConnections=16;
  servidor.on('error',async()=>{console.error(V.canon({codigo:'NO_INICIO_RECEPTOR'}));await c.p.$disconnect();process.exitCode=1;});
  const timer=setInterval(ejecutar,30000);
  servidor.listen(31426,'127.0.0.1',()=>{console.log(V.canon({servicio:'integra-sync-integrado',version:3,escucha:'127.0.0.1:31426'}));ejecutar();});
  for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{clearInterval(timer);servidor.close(()=>c.p.$disconnect().finally(()=>process.exit(0)));});
}
if(require.main===module)main().catch(e=>{console.error(V.canon(errorSeguro(e)));process.exitCode=1;});
module.exports={cargar,estado,inicializar,ciclo,finalizar,finalizarNodo,errorSeguro,redPendiente};
