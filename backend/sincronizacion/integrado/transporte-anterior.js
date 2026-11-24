/** Transporte del diario real. NO aplica los eventos a tablas de negocio. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const http=require('node:http'),https=require('node:https');const {spawnSync}=require('node:child_process');
const DIR=()=>path.join(os.homedir(),'integra-transporte-real');
const MAX=8*1024*1024,CUPO=4*1024*1024;
const uuid=s=>typeof s==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s);
function canon(v){return JSON.stringify(ordenar(v));}
function ordenar(v){return Array.isArray(v)?v.map(ordenar):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordenar(v[k])])):v;}
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const firma=(key,scope,ts,nonce,body)=>crypto.createHmac('sha256',key).update([scope,ts,nonce,hash(body)].join('\n')).digest('hex');
function verificarFirma(key,scope,ts,nonce,body,mac,ahora=Date.now()){
 if(!/^\d{10,13}$/.test(String(ts))||Math.abs(ahora-Number(ts))>600000||!/^[a-f0-9]{32}$/.test(nonce||'')||!/^[a-f0-9]{64}$/.test(mac||''))return false;
 return crypto.timingSafeEqual(Buffer.from(mac,'hex'),Buffer.from(firma(key,scope,ts,nonce,body),'hex'));
}
function validarLote(lote,origen,modelos){
 if(lote?.version!==1||lote.origen!==origen||!Array.isArray(lote.eventos)||lote.eventos.length>50||!Array.isArray(lote.recibidos)||lote.recibidos.length>200||!lote.recibidos.every(uuid)||!Array.isArray(lote.definiciones)||lote.definiciones.length>50)throw Error('LOTE_INVALIDO');
 const vistos=new Set();
 for(const e of lote.eventos){const m=modelos.get(e.modelo);
  if(!uuid(e.evento_id)||vistos.has(e.evento_id)||e.origen!==origen||!m||m.tabla!==e.tabla||!['INSERT','UPDATE','DELETE'].includes(e.operacion)||!/^[a-f0-9]{64}$/.test(e.huella_modelo||'')||!/^\d+$/.test(e.transaccion||'')||!/^\d+$/.test(e.orden||'')||!e.clave||typeof e.clave!=='object'||Array.isArray(e.clave))throw Error('EVENTO_INVALIDO');
  vistos.add(e.evento_id);
 }
 for(const d of lote.definiciones)if(!/^[a-f0-9]{64}$/.test(d.huella||'')||!modelos.has(d.modelo)||d.definicion?.modelo!==d.modelo||d.definicion.tabla!==modelos.get(d.modelo).tabla)throw Error('DEFINICION_INVALIDA');
 const defs=new Map(lote.definiciones.map(d=>[d.huella,d]));for(const e of lote.eventos)if(defs.get(e.huella_modelo)?.modelo!==e.modelo)throw Error('FALTA_DEFINICION');
 if(!Array.isArray(lote.transacciones)||lote.transacciones.length>50)throw Error('FALTA_MANIFIESTO_TX');
 const manifiestos=new Set();for(const t of lote.transacciones){if(!/^\d+$/.test(t.transaccion||'')||!/^\d{1,18}$/.test(t.esperados||'')||BigInt(t.esperados)<1n||manifiestos.has(t.transaccion))throw Error('MANIFIESTO_INVALIDO');manifiestos.add(t.transaccion);}
 for(const e of lote.eventos)if(!manifiestos.has(e.transaccion))throw Error('TRANSACCION_SIN_MANIFIESTO');
}
function seleccionar(eventos){let bytes=0;const elegidos=[];let grandes=0;
 for(const e of eventos){const n=Buffer.byteLength(canon(e));if(n>CUPO){grandes++;continue;}if(bytes+n>CUPO)break;bytes+=n;elegidos.push(e);}
 return{eventos:elegidos,grandes};
}
function contexto(nodo){
 const esperado=nodo==='principal'?'hyperium-hpelitedesk800g2twr':nodo==='hospital'?'mercury-systemproductname':null;
 if(!esperado||process.platform!=='linux'||os.hostname()!==esperado||process.getuid()===0)throw Error('EQUIPO_O_NODO_INCORRECTO');
 const req=require('node:module').createRequire(path.join(process.cwd(),'package.json'));if(req('./package.json').name!=='integra-backend')throw Error('EJECUTAR_DESDE_BACKEND');
 req('dotenv').config({path:path.join(process.cwd(),'.env')});const u=new URL(process.env.DATABASE_URL);
 if(!['postgres:','postgresql:'].includes(u.protocol)||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||decodeURIComponent(u.pathname)!=='/integra')throw Error('BASE_NO_LOCAL');
 return{req,url:u};
}
const q=s=>'"'+s.replace(/"/g,'""')+'"';
function sqlPreparar(rol,nodo){if(!['principal','hospital'].includes(nodo))throw Error('NODO_INVALIDO');return `BEGIN; SET LOCAL lock_timeout='2s';
DO $$ BEGIN IF current_database()<>'integra' OR NOT EXISTS(SELECT 1 FROM integra_sync_runtime.configuracion WHERE id=1 AND nodo='${nodo}' AND version=1) THEN RAISE EXCEPTION 'Nodo incorrecto'; END IF; END $$;
CREATE TABLE IF NOT EXISTS integra_sync_runtime.entrantes(evento_id uuid PRIMARY KEY,origen text NOT NULL,modelo text NOT NULL,transaccion text NOT NULL,huella text NOT NULL,evento jsonb NOT NULL,recibido_en timestamptz NOT NULL DEFAULT now(),acuse_enviado boolean NOT NULL DEFAULT false,estado text NOT NULL DEFAULT 'PENDIENTE');
CREATE TABLE IF NOT EXISTS integra_sync_runtime.confirmaciones(evento_id uuid NOT NULL REFERENCES integra_sync_runtime.eventos(evento_id),destino text NOT NULL,recibido_en timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(evento_id,destino));
CREATE TABLE IF NOT EXISTS integra_sync_runtime.estructuras_remotas(origen text NOT NULL,huella text NOT NULL,modelo text NOT NULL,definicion jsonb NOT NULL,PRIMARY KEY(origen,huella));
CREATE TABLE IF NOT EXISTS integra_sync_runtime.nonces(nonce text PRIMARY KEY,recibido_en timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS integra_sync_runtime.transacciones_entrantes(origen text NOT NULL,transaccion text NOT NULL,esperados bigint NOT NULL CHECK(esperados>0),PRIMARY KEY(origen,transaccion));
CREATE INDEX IF NOT EXISTS integra_sync_entrantes_estado_idx ON integra_sync_runtime.entrantes(estado,origen,recibido_en);
CREATE INDEX IF NOT EXISTS integra_sync_eventos_tx_idx ON integra_sync_runtime.eventos(origen,transaccion);
GRANT USAGE ON SCHEMA integra_sync_runtime TO ${q(rol)};
GRANT SELECT ON integra_sync_runtime.configuracion,integra_sync_runtime.eventos,integra_sync_runtime.modelos,integra_sync_runtime.versiones_modelos TO ${q(rol)};
GRANT SELECT,INSERT,UPDATE ON integra_sync_runtime.entrantes,integra_sync_runtime.confirmaciones,integra_sync_runtime.estructuras_remotas,integra_sync_runtime.nonces,integra_sync_runtime.transacciones_entrantes TO ${q(rol)};
GRANT UPDATE(envio_habilitado) ON integra_sync_runtime.configuracion TO ${q(rol)};
REVOKE ALL ON ALL TABLES IN SCHEMA integra_sync_runtime FROM PUBLIC;
COMMIT;`;}
function privado(nombre,valor){const p=path.join(DIR(),nombre);if(fs.existsSync(p)&&fs.lstatSync(p).isSymbolicLink())throw Error('ARCHIVO_ENLACE_NO_PERMITIDO');fs.writeFileSync(p,valor,{mode:0o600});fs.chmodSync(p,0o600);}
function configurar(nodo,archivoSecreto){const {url}=contexto(nodo),dir=DIR();
 if(!fs.existsSync(dir))fs.mkdirSync(dir,{mode:0o700});if(fs.realpathSync(dir)!==dir||!fs.lstatSync(dir).isDirectory())throw Error('CARPETA_INVALIDA');
 const cfgPath=path.join(dir,'configuracion.json');let cfg;
 if(fs.existsSync(cfgPath)){cfg=JSON.parse(fs.readFileSync(cfgPath));if(cfg.nodo!==nodo||cfg.version!==1)throw Error('CONFIGURACION_AJENA');}
 else{const secreto=JSON.parse(fs.readFileSync(archivoSecreto||path.join(os.homedir(),'integra-piloto-sync','secretos-piloto.json'))).hospitalNodePassword;
  if(!/^[a-f0-9]{48}$/.test(secreto||''))throw Error('CLAVE_COMPARTIDA_INVALIDA');
  cfg={version:1,nodo,claveHmac:crypto.createHmac('sha256',Buffer.from(secreto,'hex')).update('INTEGRA-TRANSPORTE-REAL-V1').digest('hex'),url:'https://integra.csc.tecnologia.bo/integra-sync-real/v1/intercambio'};
 }
 const r=spawnSync('sudo',['-n','-u','postgres','psql','-h','/var/run/postgresql','-p',url.port||'5432','-d','integra','-X','-qAt','--set','ON_ERROR_STOP=1','--set','VERBOSITY=sqlstate'],{input:sqlPreparar(decodeURIComponent(url.username),nodo),encoding:'utf8',timeout:30000});
 if(r.error||r.status!==0){const estado=r.stderr?.match(/(?:ERROR|FATAL):\s+([A-Z0-9]{5})/)?.[1];throw Error('NO_SE_PREPARARON_PERMISOS_'+(estado||'RENOVAR_SUDO_Y_REVISAR'));}
 privado('configuracion.json',JSON.stringify(cfg,null,2));privado('control.js',fs.readFileSync(__filename));
 const esc=s=>'"'+s.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/%/g,'%%')+'"';
 const comun=`User=${os.userInfo().username}\nWorkingDirectory=${process.cwd()}\nNoNewPrivileges=true\nPrivateTmp=true\nProtectSystem=strict\nProtectHome=read-only\n`;
 if(nodo==='principal')privado('integra-sync-transporte.service',`[Unit]\nDescription=INTEGRA transporte de eventos reales (sin aplicacion)\nAfter=network-online.target\nWants=network-online.target\n[Service]\n${comun}ExecStart=${esc(process.execPath)} ${esc(path.join(dir,'control.js'))} servir principal\nRestart=on-failure\nRestartSec=10\n[Install]\nWantedBy=multi-user.target\n`);
 else{
  privado('integra-sync-intercambio.service',`[Unit]\nDescription=INTEGRA intercambio HTTPS de eventos reales (sin aplicacion)\nAfter=network-online.target\n[Service]\nType=oneshot\n${comun}ExecStart=${esc(process.execPath)} ${esc(path.join(dir,'control.js'))} intercambiar hospital\nTimeoutStartSec=300\n`);
  privado('integra-sync-intercambio.timer','[Unit]\nDescription=INTEGRA intercambio cada cinco minutos\n[Timer]\nOnBootSec=45s\nOnUnitActiveSec=5min\nUnit=integra-sync-intercambio.service\n[Install]\nWantedBy=timers.target\n');
 }
 return{preparado:true,nodo,directorio:dir,huellaClave:hash(Buffer.from(cfg.claveHmac,'hex')),aplicacionAutomatica:false,servicioIniciado:false};
}
async function cargar(nodo){const {req}=contexto(nodo),cfg=JSON.parse(fs.readFileSync(path.join(DIR(),'configuracion.json')));
 if(cfg.nodo!==nodo||cfg.version!==1||!/^[a-f0-9]{64}$/.test(cfg.claveHmac))throw Error('CONFIGURACION_INVALIDA');
 const p=new (req('@prisma/client').PrismaClient)();const modelos=await p.$queryRawUnsafe('SELECT modelo,tabla FROM integra_sync_runtime.modelos');
 const [n]=await p.$queryRawUnsafe('SELECT nodo FROM integra_sync_runtime.configuracion WHERE id=1');if(n.nodo!==nodo){await p.$disconnect();throw Error('NODO_DB_INCORRECTO');}
 return{p,cfg,key:Buffer.from(cfg.claveHmac,'hex'),modelos:new Map(modelos.map(m=>[m.modelo,m]))};
}
async function loteSaliente(c){const local=c.cfg.nodo,destino=local==='principal'?'hospital':'principal';
 const filtro=`e.origen=$1 ${local==='principal'?'AND e.afecta_hospital IS TRUE':''} AND NOT EXISTS(SELECT 1 FROM integra_sync_runtime.confirmaciones f WHERE f.evento_id=e.evento_id AND f.destino=$2)`;
 const rows=await c.p.$queryRawUnsafe(`SELECT (to_jsonb(e)-'orden'-'creado_en')||jsonb_build_object('orden',e.orden::text,'creado_en',to_char(e.creado_en AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"')) AS evento FROM integra_sync_runtime.eventos e WHERE ${filtro} AND octet_length(to_jsonb(e)::text)<${CUPO-65536} ORDER BY e.orden LIMIT 50`,local,destino);
 const s=seleccionar(rows.map(r=>r.evento)),hashes=[...new Set(s.eventos.map(e=>e.huella_modelo))];
 const definiciones=await c.p.$queryRawUnsafe('SELECT huella,modelo,definicion FROM integra_sync_runtime.versiones_modelos WHERE huella IN (SELECT jsonb_array_elements_text($1::jsonb))',JSON.stringify(hashes));
 const recibidos=local==='hospital'?await c.p.$queryRawUnsafe("SELECT evento_id::text AS id FROM integra_sync_runtime.entrantes WHERE origen='principal' AND NOT acuse_enviado ORDER BY recibido_en LIMIT 200"):[];
 const txs=[...new Set(s.eventos.map(e=>e.transaccion))];
 const transacciones=await c.p.$queryRawUnsafe(`SELECT e.transaccion,count(*)::text AS esperados FROM integra_sync_runtime.eventos e WHERE e.origen=$1 ${local==='principal'?'AND e.afecta_hospital IS TRUE':''} AND e.transaccion IN (SELECT jsonb_array_elements_text($2::jsonb)) GROUP BY e.transaccion`,local,JSON.stringify(txs));
 const [g]=await c.p.$queryRawUnsafe(`SELECT count(*)::text AS n FROM integra_sync_runtime.eventos e WHERE ${filtro} AND octet_length(to_jsonb(e)::text)>=${CUPO-65536}`,local,destino);
 return{version:1,origen:local,eventos:s.eventos,definiciones,transacciones,recibidos:recibidos.map(r=>r.id),grandes:Number(g.n)};
}
async function guardar(c,lote,nonce){validarLote(lote,c.cfg.nodo==='principal'?'hospital':'principal',c.modelos);
 return c.p.$transaction(async tx=>{
  if(nonce){const n=await tx.$queryRawUnsafe('INSERT INTO integra_sync_runtime.nonces(nonce) VALUES ($1) ON CONFLICT DO NOTHING RETURNING nonce',nonce);if(!n.length)throw Error('SOLICITUD_REPETIDA');}
  for(const d of lote.definiciones){await tx.$executeRawUnsafe('INSERT INTO integra_sync_runtime.estructuras_remotas VALUES ($1,$2,$3,$4::jsonb) ON CONFLICT DO NOTHING',lote.origen,d.huella,d.modelo,canon(d.definicion));const [ex]=await tx.$queryRawUnsafe('SELECT definicion FROM integra_sync_runtime.estructuras_remotas WHERE origen=$1 AND huella=$2',lote.origen,d.huella);if(canon(ex.definicion)!==canon(d.definicion))throw Error('DEFINICION_CAMBIADA');}
  for(const t of lote.transacciones){await tx.$executeRawUnsafe('INSERT INTO integra_sync_runtime.transacciones_entrantes VALUES ($1,$2,$3::bigint) ON CONFLICT DO NOTHING',lote.origen,t.transaccion,t.esperados);const [ex]=await tx.$queryRawUnsafe('SELECT esperados::text AS n FROM integra_sync_runtime.transacciones_entrantes WHERE origen=$1 AND transaccion=$2',lote.origen,t.transaccion);if(ex.n!==t.esperados)throw Error('MANIFIESTO_TX_CAMBIADO');}
  const aceptados=[];
  for(const e of lote.eventos){const h=hash(canon(e));await tx.$executeRawUnsafe('INSERT INTO integra_sync_runtime.entrantes(evento_id,origen,modelo,transaccion,huella,evento) VALUES ($1::uuid,$2,$3,$4,$5,$6::jsonb) ON CONFLICT DO NOTHING',e.evento_id,e.origen,e.modelo,e.transaccion,h,canon(e));
   const [ex]=await tx.$queryRawUnsafe('SELECT huella FROM integra_sync_runtime.entrantes WHERE evento_id=$1::uuid',e.evento_id);if(ex.huella!==h)throw Error('EVENTO_CON_CONTENIDO_DISTINTO');aceptados.push(e.evento_id);
  }
  for(const id of lote.recibidos)await tx.$executeRawUnsafe(`INSERT INTO integra_sync_runtime.confirmaciones(evento_id,destino) SELECT evento_id,$1 FROM integra_sync_runtime.eventos WHERE evento_id=$2::uuid AND origen=$3 ${c.cfg.nodo==='principal'?'AND afecta_hospital IS TRUE':''} ON CONFLICT DO NOTHING`,lote.origen,id,c.cfg.nodo);
  return aceptados;
 },{timeout:60000});
}
function leerCuerpo(req){return new Promise((resolve,reject)=>{let total=0;const partes=[];req.on('data',d=>{total+=d.length;if(total>MAX){reject(Error('CUERPO_GRANDE'));req.destroy();}else partes.push(d);});req.on('end',()=>resolve(Buffer.concat(partes)));req.on('error',reject);});}
function responder(res,status,body,headers={}){res.writeHead(status,{'content-type':'application/json','cache-control':'no-store',...headers});res.end(body);}
function manejador(c){return async(req,res)=>{
 if(req.method==='GET'&&req.url==='/salud')return responder(res,200,JSON.stringify({servicio:'integra-transporte-real',aplicacionAutomatica:false}));
 if(req.method!=='POST'||req.url!=='/v1/intercambio')return responder(res,404,'{}');
 try{const body=await leerCuerpo(req),ts=req.headers['x-integra-tiempo'],nonce=req.headers['x-integra-nonce'];
  if(!verificarFirma(c.key,'hospital-intercambio',ts,nonce,body,req.headers['x-integra-firma']))return responder(res,401,'{"error":"AUTENTICACION"}');
  const entrante=JSON.parse(body),aceptados=await guardar(c,entrante,nonce),saliente=await loteSaliente(c);
  const respuesta=Buffer.from(canon({...saliente,aceptados}));
  await c.p.$executeRawUnsafe('UPDATE integra_sync_runtime.configuracion SET envio_habilitado=true WHERE id=1');
  responder(res,200,respuesta,{'x-integra-firma':firma(c.key,'principal-respuesta',ts,nonce,respuesta)});
 }catch(e){if(!res.destroyed&&!res.headersSent)responder(res,400,'{"error":"INTERCAMBIO_NO_COMPLETADO"}');console.error(JSON.stringify({intercambio:false,codigo:e.code||'PROTOCOLO'}));}
};}
function solicitar(url,body,headers){return new Promise((resolve,reject)=>{const u=new URL(url);if(u.protocol!=='https:'||u.hostname!=='integra.csc.tecnologia.bo')return reject(Error('URL_NO_PERMITIDA'));
 const r=https.request(u,{method:'POST',headers:{'content-type':'application/json','content-length':body.length,...headers},timeout:60000},res=>{const partes=[];let total=0;res.on('data',d=>{total+=d.length;if(total>MAX){r.destroy(Error('RESPUESTA_GRANDE'));return;}partes.push(d);});res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(partes)}));res.on('error',reject);});
 r.on('timeout',()=>r.destroy(Error('TIMEOUT')));r.on('error',reject);r.end(body);
});}
async function intercambiar(c){const lote=await loteSaliente(c),body=Buffer.from(canon(lote)),ts=String(Date.now()),nonce=crypto.randomBytes(16).toString('hex');
 const r=await solicitar(c.cfg.url,body,{'x-integra-tiempo':ts,'x-integra-nonce':nonce,'x-integra-firma':firma(c.key,'hospital-intercambio',ts,nonce,body)});
 if(r.status!==200||!verificarFirma(c.key,'principal-respuesta',ts,nonce,r.body,r.headers['x-integra-firma']))throw Error('RESPUESTA_NO_AUTENTICADA_HTTP_'+r.status);
 const recibido=JSON.parse(r.body),permitidos=new Set(lote.eventos.map(e=>e.evento_id));
 if(!Array.isArray(recibido.aceptados)||!recibido.aceptados.every(id=>permitidos.has(id)))throw Error('ACUSE_INVALIDO');
 const ids=await guardar(c,{...recibido,recibidos:recibido.aceptados});
 for(const id of lote.recibidos)await c.p.$executeRawUnsafe("UPDATE integra_sync_runtime.entrantes SET acuse_enviado=true WHERE evento_id=$1::uuid AND origen='principal'",id);
 await c.p.$executeRawUnsafe('UPDATE integra_sync_runtime.configuracion SET envio_habilitado=true WHERE id=1');
 return{intercambioHTTPS:true,enviadosConfirmados:recibido.aceptados.length,recibidos:ids.length,eventosGrandesPendientes:lote.grandes,aplicadosEnNegocio:0,aplicacionAutomatica:false};
}
async function main(){const [modo,nodo,opcion,archivo]=process.argv.slice(2);
 if(opcion&&(modo!=='configurar'||opcion!=='--archivo-secreto'||!archivo||process.argv.slice(2).length!==4))throw Error('OPCION_INVALIDA');
 if(modo==='configurar')return console.log(JSON.stringify(configurar(nodo,archivo),null,2));
 if(!['servir','intercambiar'].includes(modo))throw Error('USO: configurar principal|hospital; servir principal; intercambiar hospital');
 const c=await cargar(nodo);
 if(modo==='intercambiar'){if(nodo!=='hospital')throw Error('SOLO_HOSPITAL');try{const inicio=Date.now(),total={intercambioHTTPS:true,enviadosConfirmados:0,recibidos:0,eventosGrandesPendientes:0,aplicadosEnNegocio:0,aplicacionAutomatica:false};for(let i=0;i<100&&Date.now()-inicio<210000;i++){const r=await intercambiar(c);total.enviadosConfirmados+=r.enviadosConfirmados;total.recibidos+=r.recibidos;total.eventosGrandesPendientes=r.eventosGrandesPendientes;if(!r.enviadosConfirmados&&!r.recibidos)break;}console.log(JSON.stringify(total));}finally{await c.p.$disconnect();}return;}
 if(nodo!=='principal')throw Error('SOLO_PRINCIPAL');const servidor=http.createServer(manejador(c));
 servidor.requestTimeout=90000;servidor.headersTimeout=15000;servidor.on('error',()=>{console.error('NO_INICIO_RECEPTOR');process.exitCode=1;c.p.$disconnect();});
 servidor.maxConnections=16;
 servidor.listen(31426,'127.0.0.1',()=>console.log(JSON.stringify({receptorEscuchando:'127.0.0.1:31426',aplicacionAutomatica:false})));
 for(const s of ['SIGTERM','SIGINT'])process.on(s,()=>servidor.close(()=>c.p.$disconnect().finally(()=>process.exit(0))));
}
function describirError(e){const codigo=e.code||(/^[A-Z0-9_]+$/.test(e.message||'')?e.message:'CONFIGURACION_O_PROTOCOLO_INVALIDO');return{completado:false,codigo,...(e.code==='ENOENT'&&typeof e.path==='string'?{archivoFaltante:e.path}:{}),...(e.code==='EACCES'&&typeof e.path==='string'?{archivoSinAcceso:e.path}:{})};}
if(require.main===module)main().catch(e=>{console.error(JSON.stringify(describirError(e)));process.exitCode=1;});
module.exports={canon,firma,verificarFirma,validarLote,seleccionar,sqlPreparar,manejador,describirError};
