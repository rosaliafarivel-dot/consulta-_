'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
function construir(nombre='instalar-sync-integrado.js'){
  if(!['instalar-sync-integrado.js','instalar-sync-integrado-v2.js','instalar-sync-integrado-v3.js','instalar-sync-integrado-v4.js','instalar-sync-integrado-v5.js','instalar-sync-integrado-v6.js','instalar-sync-integrado-v7.js'].includes(nombre))throw Error('NOMBRE_DE_PAQUETE_INVALIDO');
  const nombres=fs.readdirSync(__dirname).filter(n=>n.endsWith('.js')&&!n.endsWith('.test.js')&&!['empaquetar.js'].includes(n)).sort();
  const archivos=Object.fromEntries(nombres.map(n=>[n,fs.readFileSync(path.join(__dirname,n),'utf8')]));
  const manifiesto=Object.fromEntries(Object.entries(archivos).map(([n,v])=>[n,hash(v)]));
  const release=hash(JSON.stringify(manifiesto));
  const contenido=`#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const archivos=${JSON.stringify(archivos)};
const manifiesto=${JSON.stringify(manifiesto)};
const release=${JSON.stringify(release)};
async function iniciar(){
 const [nodo,modo,...extra]=process.argv.slice(2);
 if(extra.length||modo&&!['--estado','--actualizar-motor','--revisar-archivos'].includes(modo)||!['principal','hospital'].includes(nodo))throw Error('Uso: node instalar-sync-integrado.js principal|hospital [--estado|--actualizar-motor|--revisar-archivos]');
 const host={principal:'hyperium-hpelitedesk800g2twr',hospital:'mercury-systemproductname'}[nodo];
 if(process.platform!=='linux'||os.hostname()!==host||process.getuid()===0)throw Error('Ejecutar con el usuario kdu en el servidor correspondiente; no usar sudo node.');
 const base=path.join(os.homedir(),'integra-sync-integrado','releases'),dir=path.join(base,release);
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 if(fs.realpathSync(dir)!==dir)throw Error('La carpeta de instalación contiene enlaces.');
 for(const [nombre,codigo] of Object.entries(archivos)){
   if(crypto.createHash('sha256').update(codigo).digest('hex')!==manifiesto[nombre])throw Error('El instalador no pasó la verificación de integridad.');
   const destino=path.join(dir,nombre);
   if(fs.existsSync(destino)){
     if(fs.lstatSync(destino).isSymbolicLink()||crypto.createHash('sha256').update(fs.readFileSync(destino)).digest('hex')!==manifiesto[nombre])throw Error('Hay una versión instalada modificada; conservarla para revisión.');
   }else fs.writeFileSync(destino,codigo,{mode:0o600,flag:'wx'});
 }
 if(modo==='--actualizar-motor')await require(path.join(dir,'instalador.js')).actualizarMotor(nodo,dir);
 else if(modo==='--estado'||modo==='--revisar-archivos'){
   const m=require(path.join(dir,'main.js')),c=await m.cargar(nodo);
   try{console.log(JSON.stringify(modo==='--estado'?await m.estado(c):await require(path.join(dir,'archivos.js')).revisarDicom(c),null,2));}finally{await c.p.$disconnect();}
 }else await require(path.join(dir,'instalador.js')).instalar(nodo,dir);
}
iniciar().catch(e=>{console.error(JSON.stringify({completado:false,codigo:e.codigo||e.code||e.message,archivoFaltante:e.code==='ENOENT'?e.path:undefined}));process.exitCode=1;});
`;
  const destino=path.resolve(__dirname,'../../../deploy/sincronizacion',nombre);
  fs.writeFileSync(destino,contenido);
  fs.writeFileSync(destino+'.sha256',hash(contenido)+'  '+nombre+'\n');
  return{destino,release,archivos:nombres.length,sha256:hash(contenido)};
}
if(require.main===module)console.log(JSON.stringify(construir(process.argv[2])));
module.exports={construir};
