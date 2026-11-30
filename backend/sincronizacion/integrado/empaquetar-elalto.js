'use strict';
// Generate an independent instance of the existing pairwise engine.
// Mercury retains its deployed package and runtime schema.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const origen=__dirname;
const archivoSalida=process.argv[2]||'enlace-elalto.js';
if(!/^enlace-elalto(?:-v[2-9][0-9]*)?\.js$/.test(archivoSalida))throw Error('NOMBRE_PAQUETE_INVALIDO');
const destino=path.resolve(origen,'../../../deploy/sincronizacion',archivoSalida);
const nombres=['actores','almacen','alcance-regional','aplicar','archivos','captura-anterior','esquema-empresa','main','politica','referencias','relaciones-logicas','semillas','transporte-anterior','transporte','valores'];
const sustituir=(s,a,b)=>{if(!s.includes(a))throw Error('CAMBIO_NO_ENCONTRADO: '+a);return s.replace(a,()=>b);};
const archivos={};
for(const n of nombres){
  archivos[n+'.js']=fs.readFileSync(path.join(origen,n+'.js'),'utf8')
    .replaceAll('integra_sync_runtime','integra_sync_elalto')
    .replaceAll("'hospital'","'elalto'")
    .replaceAll("'Mercury'","'Polalto'")
    .replaceAll('hospital-integrado-v3','elalto-integrado-v3')
    .replaceAll('principal-integrado-v3','principal-elalto-v3');
}
// This instance uses the branch staging database until the application is cut over.
let main=archivos['main.js'];
main=sustituir(main,"decodeURIComponent(dbUrl.pathname)!=='/integra'","!(nodo==='elalto'?['/integra','/integra_elalto_preparada']:['/integra']).includes(decodeURIComponent(dbUrl.pathname))");
main=sustituir(main,"hospital:'mercury-systemproductname'","elalto:'polalto-systemproductname'");
main=main.replaceAll('integra-sync-integrado','integra-sync-elalto').replaceAll('integra-transporte-real','integra-sync-elalto');
main=sustituir(main,"p=new PrismaClient()","p=new PrismaClient({datasources:{db:{url:(()=>{if(nodo==='elalto')dbUrl.pathname='/integra_elalto_preparada';return dbUrl.toString();})()}}})");
main=sustituir(main,"(nodo==='principal'?18:16)","(nodo==='principal'?31:32)");
main=sustituir(main,"servidor.listen(31426","servidor.listen(31427").replaceAll('127.0.0.1:31426','127.0.0.1:31427');
main=sustituir(main,"if(!r.enviados&&!r.recibidos&&!r.semillas&&!r.archivos&&!c.aliasAceptados?.length&&!c.aceptados?.length)break;",
"if(!r.enviados&&!r.recibidos&&!r.semillas&&!r.archivos&&!r.fallosPreparados&&!c.aliasAceptados?.length&&!c.aceptados?.length)break;");
const inicio=main.indexOf('async function inicializar(c){'),fin=main.indexOf('function errorSeguro(e){',inicio);
if(inicio<0||fin<0)throw Error('INICIALIZADOR_NO_ENCONTRADO');
main=main.slice(0,inicio)+`async function inicializar(c){
  await S.prepararIdentidades(c);
  if(c.nodo==='principal')await A.publicarBase(c);
  else await c.p.$executeRawUnsafe(\`UPDATE \${A.TAB}v3_control SET publicado=true WHERE id=1\`);
}
`+main.slice(fin);
archivos['main.js']=main;
let almacen=archivos['almacen.js'];
almacen=sustituir(almacen,"current_database()<>'integra'","current_database()<>'${nodo==='elalto'?'integra_elalto_preparada':'integra'}'");
almacen=sustituir(almacen,"const filtro = 'true';","const filtro = hosp;");
archivos['almacen.js']=almacen;
archivos['transporte-anterior.js']=sustituir(archivos['transporte-anterior.js'],"current_database()<>'integra'","current_database()<>'${nodo==='elalto'?'integra_elalto_preparada':'integra'}'");
let transporte=archivos['transporte.js'];
transporte=sustituir(transporte,"archivos:(entrada.bloques||[]).length+salida.bloques.length};",
"archivos:(entrada.bloques||[]).length+salida.bloques.length,fallosPreparados:(entrada.grandes||0)+(salida.grandes||0)};");
transporte=sustituir(transporte,"if(c.nodo==='principal'&&!m.global&&m.columnaSede&&!salidaDeHospital","if(!m.global&&m.columnaSede");
transporte=sustituir(transporte,"if(c.nodo==='elalto')confirmado=JSON.parse(fs.readFileSync(path.join(c.home,'integra-conciliacion/identidades-confirmadas-mercury-v1.json'),'utf8'));","if(c.nodo==='elalto')confirmado=await S.documentoInicial(c);");
transporte=sustituir(transporte,"const ids=new Set(),txs=new Map();",`const ids=new Set(),txs=new Map();
  const sedeRemota=c.nodo==='principal'?'32':'31';
  const validarSede=(m,fila,frame)=>{
    if(fila&&!m.global&&!m.referencia&&m.columnaSede&&
       !R.permiteRemota(frame,sedeRemota,m,fila))
      V.parar('REFERENCIA_FUERA_DE_EL_ALTO');
  };`);
transporte=sustituir(transporte,"if(e.antes)V.validarFila(e.antes,m);if(e.despues)V.validarFila(e.despues,m);","if(e.antes){V.validarFila(e.antes,m);validarSede(m,e.antes,e);}if(e.despues){V.validarFila(e.despues,m);validarSede(m,e.despues,e);}");
transporte=sustituir(transporte,"V.validarFila(r.fila,rm);if(V.clave","V.validarFila(r.fila,rm);validarSede(rm,r.fila,e);if(V.clave");
// A branch copied from the central server cannot authorize new exclusions of
// missing files based on Mercury's old test-data decision.
transporte=transporte.replaceAll("e.code==='ENOENT'&&await require('./archivos').pruebaSinArchivo(c,f.id)?'EXCLUIDO_PRUEBA_AUTORIZADO':","")
  .replaceAll("e.code==='ENOENT'&&await require('./archivos').pruebaSinArchivo(c,r.id)?'EXCLUIDO_PRUEBA_AUTORIZADO':","");
archivos['transporte.js']=transporte;
let aplicar=archivos['aplicar.js'];
aplicar=sustituir(aplicar,"if (!frame.base && m.modelo === frame.modelo && frame.operacion !== 'INSERT') parar('IDENTIDAD_NO_CONCILIADA');",
`if(c.nodo==='elalto'&&m.global&&!m.referencia&&!coincidencias.size){
      const colision=await A.leer(tx,m,remota);
      if(colision){
        // Empresa has a unique legal identifier. If both the NIT and the
        // company name are different, a reused numeric ID is not an identity.
        // Preserve the old row and allocate a fresh local PK for the incoming one.
        const texto=(row,n)=>{const col=campo(m,n),v=col&&row[col];return v&&!v.sqlNull?JSON.parse(v.json):null;};
        const nit=v=>typeof v==='string'?v.replace(/[\\s.\\-]/g,'').toUpperCase():'';
        const nombre=v=>typeof v==='string'?v.normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').trim().replace(/\\s+/g,' ').toUpperCase():'';
        const n1=nit(texto(fila,'nit')),n2=nit(texto(colision,'nit'));
        const r1=nombre(texto(fila,'razonSocial')),r2=nombre(texto(colision,'razonSocial'));
        const distintas=m.modelo==='Empresa'&&m.claves.length===1&&m.generadas.includes(m.claves[0])
          &&n1&&n2&&n1!==n2&&r1&&r2&&r1!==r2;
        if(!distintas)parar('CATALOGO_COPIADO_REQUIERE_REVISION');
      }
    }
    if (!frame.base && m.modelo === frame.modelo && frame.operacion !== 'INSERT') parar('IDENTIDAD_NO_CONCILIADA');`);
archivos['aplicar.js']=aplicar;
// Keep the HMAC row guard and provide an independent initial identity exchange.
const semillas=archivos['semillas.js'];
const corte=semillas.indexOf('async function importarMapasInstalados');
const reuso=semillas.indexOf('async function aceptarSemillas');
const exportaciones=semillas.indexOf('module.exports=',reuso);
if(corte<0||reuso<0||exportaciones<0)throw Error('SEMILLAS_NO_COMPATIBLES');
archivos['semillas.js']=semillas.slice(0,corte)+fs.readFileSync(path.join(origen,'elalto-identidades.js'),'utf8')+'\n'+
  semillas.slice(reuso,exportaciones)+'\nmodule.exports={guarda,prepararIdentidades,documentoInicial,importarConfirmacion,aceptarSemillas,confirmarSemillas};\n';
archivos['preparacion.js']=fs.readFileSync(path.join(origen,'elalto-preparacion.js'),'utf8');
archivos['activar-aplicacion.js']=fs.readFileSync(path.join(origen,'elalto-activar-aplicacion.js'),'utf8');
const huellas=Object.fromEntries(Object.entries(archivos).map(([n,s])=>[n,crypto.createHash('sha256').update(s).digest('hex')]));
const release=crypto.createHash('sha256').update(JSON.stringify(huellas)).digest('hex');
const bundle=`#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const archivos=${JSON.stringify(archivos)};
const huellas=${JSON.stringify(huellas)};
const release=${JSON.stringify(release)};
async function main(){
 const [nodo,modo,...extra]=process.argv.slice(2);
 const host={principal:'hyperium-hpelitedesk800g2twr',elalto:'polalto-systemproductname'}[nodo];
 if(!host||process.platform!=='linux'||process.getuid()===0||os.hostname()!==host||extra.length)throw Error('EQUIPO_O_ARGUMENTO_INVALIDO');
 const dir=path.join(os.homedir(),'integra-sync-elalto','releases',release);
 fs.mkdirSync(dir,{recursive:true,mode:0o700});if(fs.realpathSync(dir)!==dir)throw Error('DIRECTORIO_NO_PRIVADO');
 for(const [n,s] of Object.entries(archivos)){
   if(crypto.createHash('sha256').update(s).digest('hex')!==huellas[n])throw Error('PAQUETE_MODIFICADO');
   const p=path.join(dir,n);if(fs.existsSync(p)){if(fs.lstatSync(p).isSymbolicLink()||crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')!==huellas[n])throw Error('RELEASE_MODIFICADA');}
   else fs.writeFileSync(p,s,{mode:0o600,flag:'wx'});
 }
 await require(path.join(dir,'preparacion.js')).ejecutar(nodo,modo,dir);
}
main().catch(e=>{console.error(JSON.stringify({completado:false,codigo:e.codigo||e.code||e.message,sqlstate:e.meta?.code,paso:e.paso}));process.exitCode=1;});
`;
fs.writeFileSync(destino,bundle);
console.log(JSON.stringify({destino,release,archivos:Object.keys(archivos).length}));
