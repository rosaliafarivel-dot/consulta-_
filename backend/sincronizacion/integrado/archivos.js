'use strict';
const fs=require('node:fs'),path=require('node:path');
const V=require('./valores'),A=require('./almacen');
const MAX=1024*1024*1024,CHUNK=256*1024;
const RUTAS={ArchivoAdjunto:['ruta','uploads'],InstanciaDicom:['rutaArchivo','dicom'],RrhhDocumentoEmpleado:['ruta','uploads']};
function sql(rol){return `
CREATE TABLE IF NOT EXISTS ${A.TAB}v3_archivos(hash text PRIMARY KEY,tamano bigint NOT NULL,completo boolean NOT NULL DEFAULT false,recibido bigint NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS ${A.TAB}v3_rutas(origen text NOT NULL,modelo text NOT NULL,remota text NOT NULL,columna text NOT NULL,ruta_remota text NOT NULL,ruta_local text NOT NULL,hash text NOT NULL,PRIMARY KEY(origen,modelo,remota,columna,ruta_remota));
GRANT SELECT,INSERT,UPDATE ON ${A.TAB}v3_archivos,${A.TAB}v3_rutas TO ${V.q(rol)};
REVOKE ALL ON ${A.TAB}v3_archivos,${A.TAB}v3_rutas FROM PUBLIC;`;} 
function info(a){if(!a||!/^[a-f0-9]{64}$/.test(a.hash)||!Number.isSafeInteger(a.tamano)||a.tamano<0||a.tamano>MAX)V.parar('ARCHIVO_INVALIDO');return a;}
function cache(c,hash,parcial=false){info({hash,tamano:0});const base=fs.realpathSync(c.cache);if(fs.lstatSync(c.cache).isSymbolicLink())V.parar('CACHE_INVALIDA');
  const p=path.join(base,hash+(parcial?'.part':'.bin'));if(fs.existsSync(p)&&fs.lstatSync(p).isSymbolicLink())V.parar('CACHE_INVALIDA');return p;}
async function hashArchivo(ruta){const h=require('node:crypto').createHash('sha256');for await(const b of fs.createReadStream(ruta))h.update(b);return h.digest('hex');}
async function registrar(c,tx,ruta,buffer){
  let tmp;
  try{
    tmp=path.join(c.cache,'nuevo-'+require('node:crypto').randomBytes(16).toString('hex'));
    if(buffer)fs.writeFileSync(tmp,buffer,{flag:'wx',mode:0o600});else{fs.copyFileSync(ruta,tmp,fs.constants.COPYFILE_EXCL);fs.chmodSync(tmp,0o600);}
    const tamano=fs.statSync(tmp).size;if(tamano>MAX)V.parar('ARCHIVO_FUERA_DEL_LIMITE');
    const hash=await hashArchivo(tmp),dest=cache(c,hash);
    if(!fs.existsSync(dest))fs.renameSync(tmp,dest);else fs.unlinkSync(tmp);tmp=null;
    await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_archivos(hash,tamano,completo,recibido) VALUES($1,$2::bigint,true,$2::bigint)
      ON CONFLICT(hash) DO UPDATE SET completo=true,recibido=EXCLUDED.tamano`,hash,String(tamano));
    return{hash,tamano};
  }finally{if(tmp&&fs.existsSync(tmp))fs.unlinkSync(tmp);}
}
function raiz(c,familia){if(!['uploads','dicom'].includes(familia))V.parar('FAMILIA_DE_ARCHIVO_INVALIDA');return path.resolve(c.backend,'uploads',familia==='dicom'?'dicom':'');}
function rutaOrigen(c,familia,relativa){
  if(typeof relativa!=='string'||path.isAbsolute(relativa)||path.win32.isAbsolute(relativa)||relativa.includes('\0'))V.parar('RUTA_DE_ARCHIVO_INVALIDA');
  const base=fs.realpathSync(raiz(c,familia)),normal=relativa.replaceAll('\\','/');
  const resolver=r=>{const p=path.resolve(base,r);if(!p.startsWith(base+path.sep))V.parar('RUTA_FUERA_DE_UPLOADS');
    const real=fs.realpathSync(p);if(!real.startsWith(base+path.sep)||!fs.statSync(real).isFile())V.parar('RUTA_FUERA_DE_UPLOADS');return real;};
  try{return resolver(normal);}catch(e){
    // Algunos registros legados incluyen ya la base uploads/dicom. La ruta
    // literal tiene prioridad; sólo probar el sufijo exacto si no existe.
    if(e.code!=='ENOENT'||familia!=='dicom'||!normal.startsWith('uploads/dicom/'))throw e;
    return resolver(normal.slice('uploads/dicom/'.length));
  }
}
async function prepararFila(c,tx,m,fila,operacion){
  const archivos=[];
  for(const f of m.campos.filter(f=>f.tipo==='Bytes'&&!fila[f.columna].sqlNull)){
    if(fila[f.columna].asset)continue;
    const valor=JSON.parse(fila[f.columna].json);if(typeof valor!=='string'||!/^\\x(?:[a-f0-9]{2})*$/i.test(valor))V.parar('BYTES_INVALIDOS');
    if(valor.length<128*1024)continue;
    const asset=await registrar(c,tx,null,Buffer.from(valor.slice(2),'hex'));
    fila[f.columna]={json:'null',sqlNull:false,asset};
  }
  const spec=RUTAS[m.modelo];
  if(spec&&operacion!=='DELETE'){
    const col=m.campos.find(f=>f.campo===spec[0]).columna;
    if(!fila[col].sqlNull){const relativa=JSON.parse(fila[col].json),p=rutaOrigen(c,spec[1],relativa),asset=await registrar(c,tx,p);
      archivos.push({columna:col,familia:spec[1],ruta:relativa,extension:/^\.[a-zA-Z0-9]{1,10}$/.test(path.extname(relativa))?path.extname(relativa).toLowerCase():'.bin',...asset});}
  }
  return archivos;
}
async function recibirManifestos(c,tx,e){
  const todos=[];
  for(const r of e.contexto){for(const v of Object.values(r.fila))if(v.asset)todos.push(v.asset);for(const a of r.archivos||[])todos.push(a);}
  for(const fila of [e.antes,e.despues].filter(Boolean))for(const v of Object.values(fila))if(v.asset)todos.push(v.asset);
  for(const a of [...(e.archivosAntes||[]),...(e.archivosDespues||[])])todos.push(a);
  for(const a of todos){info(a);await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_archivos(hash,tamano) VALUES($1,$2::bigint) ON CONFLICT DO NOTHING`,a.hash,String(a.tamano));
    const [actual]=await tx.$queryRawUnsafe(`SELECT tamano::text AS n FROM ${A.TAB}v3_archivos WHERE hash=$1`,a.hash);if(actual.n!==String(a.tamano))V.parar('TAMANO_DE_ARCHIVO_CAMBIADO');}
}
async function solicitudes(c){return c.p.$queryRawUnsafe(`SELECT hash,recibido::float8 AS desde,tamano::float8 AS tamano FROM ${A.TAB}v3_archivos WHERE NOT completo ORDER BY hash LIMIT 4`);}
async function bloques(c,pedidos){
  if(!Array.isArray(pedidos)||pedidos.length>4)V.parar('PETICIONES_DE_ARCHIVO_INVALIDAS');const salida=[];
  for(const a of pedidos){info(a);if(!Number.isSafeInteger(a.desde)||a.desde<0||a.desde>a.tamano)V.parar('OFFSET_INVALIDO');
    const [r]=await c.p.$queryRawUnsafe(`SELECT tamano::text AS n,completo FROM ${A.TAB}v3_archivos WHERE hash=$1`,a.hash);if(!r?.completo||r.n!==String(a.tamano))continue;
    const b=Buffer.alloc(Math.min(CHUNK,a.tamano-a.desde)),fd=fs.openSync(cache(c,a.hash),'r');let n;
    try{n=fs.readSync(fd,b,0,b.length,a.desde);}finally{fs.closeSync(fd);}salida.push({hash:a.hash,desde:a.desde,tamano:a.tamano,datos:b.subarray(0,n).toString('base64')});}
  return salida;
}
async function recibirBloques(c,lista){
  if(!Array.isArray(lista)||lista.length>4)V.parar('BLOQUES_INVALIDOS');
  for(const a of lista){info(a);if(!Number.isSafeInteger(a.desde)||a.desde<0||typeof a.datos!=='string'||a.datos.length>CHUNK*2||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(a.datos))V.parar('BLOQUE_INVALIDO');
    const b=Buffer.from(a.datos,'base64');if(b.length>CHUNK||a.desde+b.length>a.tamano)V.parar('BLOQUE_FUERA_DE_RANGO');
    await c.p.$transaction(async tx=>{
      const [r]=await tx.$queryRawUnsafe(`SELECT recibido::float8 AS n,tamano::float8 AS tamano,completo FROM ${A.TAB}v3_archivos WHERE hash=$1 FOR UPDATE`,a.hash);
      if(!r||r.tamano!==a.tamano)V.parar('ARCHIVO_NO_SOLICITADO');if(r.completo||a.desde<r.n)return;if(a.desde!==r.n)V.parar('BLOQUE_FUERA_DE_ORDEN');
      const p=cache(c,a.hash,true),fd=fs.openSync(p,fs.existsSync(p)?'r+':'wx',0o600);
      try{fs.writeSync(fd,b,0,b.length,a.desde);}finally{fs.closeSync(fd);}
      const fin=a.desde+b.length;
      if(fin===a.tamano){if(await hashArchivo(p)!==a.hash){fs.unlinkSync(p);await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_archivos SET recibido=0 WHERE hash=$1`,a.hash);return;}
        fs.renameSync(p,cache(c,a.hash));}
      await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_archivos SET recibido=$2::bigint,completo=$3 WHERE hash=$1`,a.hash,String(fin),fin===a.tamano);
    },{timeout:60000});
  }
}
async function disponible(c,tx,a){info(a);let[r]=await tx.$queryRawUnsafe(`SELECT completo FROM ${A.TAB}v3_archivos WHERE hash=$1`,a.hash);
  if(!r?.completo&&fs.existsSync(cache(c,a.hash))&&fs.statSync(cache(c,a.hash)).size===a.tamano&&await hashArchivo(cache(c,a.hash))===a.hash){
    await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_archivos SET completo=true,recibido=tamano WHERE hash=$1`,a.hash);r={completo:true};}
  if(!r?.completo||!fs.existsSync(cache(c,a.hash)))V.parar('ARCHIVO_PENDIENTE_DE_TRANSFERENCIA');return cache(c,a.hash);}
function destinoArchivo(c,a,origen){
  if(!['principal','hospital'].includes(origen)||!/^\.[a-z0-9]{1,10}$/.test(a.extension))V.parar('NOMBRE_DE_ARCHIVO_INVALIDO');
  const base=raiz(c,a.familia);fs.mkdirSync(base,{recursive:true});
  let dir=fs.realpathSync(base);
  for(const nombre of ['replicas','integra-sync',origen]){dir=path.join(dir,nombre);if(fs.existsSync(dir)&&fs.lstatSync(dir).isSymbolicLink())V.parar('RUTA_DE_DESTINO_INVALIDA');fs.mkdirSync(dir,{recursive:true});}
  const destino=path.join(dir,a.hash+a.extension);if(fs.existsSync(destino)&&fs.lstatSync(destino).isSymbolicLink())V.parar('RUTA_DE_DESTINO_INVALIDA');
  if(!fs.existsSync(destino)){fs.copyFileSync(cache(c,a.hash),destino,fs.constants.COPYFILE_EXCL);fs.chmodSync(destino,0o600);}
  return ['replicas','integra-sync',origen,a.hash+a.extension].join('/');
}
async function materializar(c,tx,m,fila,frame,actual,antes=false,contexto=false){
  for(const f of m.campos.filter(f=>f.tipo==='Bytes'&&fila[f.columna].asset)){
    const a=fila[f.columna].asset;let b;
    if(actual&&!actual[f.columna].sqlNull){const contenido=Buffer.from(JSON.parse(actual[f.columna].json).slice(2),'hex');if(V.sha(contenido)===a.hash)b=contenido;}
    if(!b)b=fs.readFileSync(await disponible(c,tx,a));fila[f.columna]={json:JSON.stringify('\\x'+b.toString('hex')),sqlNull:false};
  }
  const spec=RUTAS[m.modelo];if(!spec)return fila;
  const col=m.campos.find(f=>f.campo===spec[0]).columna;if(fila[col].sqlNull)return fila;
  const remota=frame.clave,ruta=JSON.parse(fila[col].json),lista=contexto?frame.archivos||[]:antes?frame.archivosAntes||[]:frame.archivosDespues||[];
  const a=lista.find(a=>a.columna===col&&a.ruta===ruta);
  const [previo]=await tx.$queryRawUnsafe(`SELECT ruta_local,hash FROM ${A.TAB}v3_rutas WHERE origen=$1 AND modelo=$2 AND remota=$3 AND columna=$4 AND ruta_remota=$5`,frame.origen,m.modelo,remota,col,ruta);
  if(antes&&previo){fila[col]=V.celda(previo.ruta_local);return fila;}
  if(!a){if(antes)return fila;V.parar('ARCHIVO_SIN_MANIFIESTO');}
  let destino;
  if(actual&&!actual[col].sqlNull){try{const p=rutaOrigen(c,a.familia,JSON.parse(actual[col].json));if(await hashArchivo(p)===a.hash)destino=JSON.parse(actual[col].json);}catch{}}
  if(!destino){await disponible(c,tx,a);destino=destinoArchivo(c,a,frame.origen);}
  await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_rutas(origen,modelo,remota,columna,ruta_remota,ruta_local,hash)
    VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(origen,modelo,remota,columna,ruta_remota) DO UPDATE SET ruta_local=EXCLUDED.ruta_local,hash=EXCLUDED.hash`,frame.origen,m.modelo,remota,col,ruta,destino,a.hash);
  fila[col]=V.celda(destino);return fila;
}
async function revisarDicom(c){
  return c.p.$transaction(async tx=>{await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    const filas=await tx.$queryRawUnsafe('SELECT ind_ruta_archivo AS ruta FROM public.instancias_dicom');
    const r={soloLectura:true,carpetaEsperada:raiz(c,'dicom'),registros:filas.length,encontrados:0,noDisponibles:0,permisosInsuficientes:0,rutasInseguras:0};
    for(const f of filas)try{rutaOrigen(c,'dicom',f.ruta);r.encontrados++;}catch(e){
      if(e.code==='EACCES'||e.code==='EPERM')r.permisosInsuficientes++;
      else if(e.codigo)r.rutasInseguras++;else r.noDisponibles++;
    }return r;
  },{timeout:30000});
}
async function pruebaSinArchivo(c,id){
  return c.p.$transaction(async tx=>{
    const e=await A.exacto(c,tx,id);
    if(!e?.base||!['ArchivoAdjunto','InstanciaDicom'].includes(e.modelo))return false;
    const [campoRuta,familia]=RUTAS[e.modelo];
    const m=c.metas.get(e.modelo);
    const valor=campo=>JSON.parse(e.despues[m.campos.find(f=>f.campo===campo).columna].json);
    const ruta=valor(campoRuta);
    if(typeof ruta!=='string')return false;
    if(e.modelo==='InstanciaDicom'){
      const indice=/^uploads\/dicom\/estudio-(00[1-9]|010)\/imagen-001\.dcm$/.exec(ruta)?.[1];
      if(!indice||String(valor('tamanioBytes'))!==String(524288+(Number(indice)-1)*40960))return false;
    }else{
      const indice=/^uploads\/archivos\/documento_([1-9]|10)\.pdf$/.exec(ruta)?.[1];
      if(!indice||valor('nombre')!==`documento_${indice}.pdf`||valor('mime')!=='application/pdf'
        ||valor('tamano')!==20480+(Number(indice)-1)*1024)return false;
    }
    try{rutaOrigen(c,familia,ruta);return false;}catch(e){return e.code==='ENOENT';}
  },{isolationLevel:'RepeatableRead',timeout:30000});
}
module.exports={sql,info,cache,hashArchivo,prepararFila,recibirManifestos,solicitudes,bloques,recibirBloques,materializar,registrar,rutaOrigen,revisarDicom,pruebaSinArchivo};
