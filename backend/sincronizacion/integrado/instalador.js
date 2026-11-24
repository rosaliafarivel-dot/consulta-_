'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const V=require('./valores'),A=require('./almacen'),M=require('./main');
const esc=s=>'"'+s.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/%/g,'%%')+'"';
function comando(exe,args,opciones={}){
  const r=spawnSync(exe,args,{encoding:'utf8',timeout:180000,maxBuffer:1024*1024,...opciones});
  if(r.error||r.status!==0){const e=new V.Pendiente('COMANDO_NO_COMPLETADO');e.programa=path.basename(exe);e.sqlstate=r.stderr?.match(/(?:ERROR|FATAL):\s+([A-Z0-9]{5})/)?.[1];throw e;}return r.stdout||'';
}
function privado(p,contenido){if(fs.existsSync(p)&&fs.lstatSync(p).isSymbolicLink())V.parar('ENLACE_NO_PERMITIDO');fs.writeFileSync(p,contenido,{mode:0o600});fs.chmodSync(p,0o600);}
function carpeta(p){fs.mkdirSync(p,{recursive:true,mode:0o700});if(fs.realpathSync(p)!==path.resolve(p)||fs.lstatSync(p).isSymbolicLink())V.parar('CARPETA_NO_PRIVADA');fs.chmodSync(p,0o700);}
function unidades(c,release){
  const comun=`User=${os.userInfo().username}\nWorkingDirectory=${esc(c.backend)}\nEnvironment=NODE_ENV=production\nNoNewPrivileges=true\nPrivateTmp=true\nProtectSystem=strict\nProtectHome=read-only\nReadWritePaths=${esc(c.directorio)} ${esc(path.join(c.backend,'uploads'))}\nUMask=0077\n`;
  const ejec=`${esc(process.execPath)} ${esc(path.join(release,'main.js'))}`;
  return c.nodo==='principal'?{'integra-sync-transporte.service':`[Unit]\nDescription=INTEGRA sincronizacion real bidireccional\nAfter=network-online.target postgresql.service\nWants=network-online.target\n[Service]\n${comun}ExecStart=${ejec} servidor principal\nRestart=on-failure\nRestartSec=10\nTimeoutStopSec=100\n[Install]\nWantedBy=multi-user.target\n`}:{
    'integra-sync-intercambio.service':`[Unit]\nDescription=INTEGRA sincronizacion real HTTPS\nAfter=network-online.target postgresql.service\n[Service]\nType=oneshot\n${comun}ExecStart=${ejec} ciclo hospital\nTimeoutStartSec=300\n`,
    'integra-sync-intercambio.timer':'[Unit]\nDescription=INTEGRA sincronizacion cada cinco minutos\n[Timer]\nOnBootSec=45s\nOnUnitActiveSec=5min\nAccuracySec=5s\nUnit=integra-sync-intercambio.service\n[Install]\nWantedBy=timers.target\n'};
}
function sqlSecuencias(c){return `BEGIN;SET LOCAL lock_timeout='3s';
DO $$ DECLARE r record; ultimo bigint; maximo bigint; BEGIN
IF current_database()<>'integra' THEN RAISE EXCEPTION 'Destino incorrecto';END IF;
FOR r IN SELECT t.table_name,c.column_name,pg_get_serial_sequence(format('public.%I',t.table_name),c.column_name) AS sec
FROM information_schema.tables t JOIN information_schema.columns c ON c.table_schema=t.table_schema AND c.table_name=t.table_name
WHERE t.table_schema='public' AND t.table_type='BASE TABLE' AND(c.column_default LIKE 'nextval(%' OR c.is_identity='YES') LOOP
 IF r.sec IS NULL THEN CONTINUE;END IF;
 EXECUTE format('LOCK TABLE public.%I IN SHARE ROW EXCLUSIVE MODE',r.table_name);
 EXECUTE format('SELECT max(%I) FROM public.%I',r.column_name,r.table_name) INTO maximo;
 EXECUTE format('SELECT last_value FROM %s',r.sec) INTO ultimo;
 IF maximo IS NOT NULL AND maximo>ultimo THEN PERFORM setval(r.sec::regclass,maximo,true);END IF;
END LOOP;END $$;COMMIT;`;}
function psql(c,sql){return comando('sudo',['-n','-u','postgres','psql','-h','/var/run/postgresql','-p',c.dbUrl.port||'5432','-X','-qAt','-d','integra','--set','ON_ERROR_STOP=1','--set','VERBOSITY=sqlstate'],{input:sql,timeout:900000});}
function requeridos(c){const rel=c.nodo==='principal'?[
  'integra-union-real-20261120204048_2a5bc1/resumen.json',
  'integra-union-real-20261120204048_2a5bc1/principal-privado.json',
  'integra-union-real-20261120204048_2a5bc1/hospital-privado.json',
  'integra-union-real-20261120204048_2a5bc1/plan-identidades-operativas-v1.json'
]:['integra-conciliacion/plan-identidades-operativas-v1.json','integra-conciliacion/identidades-confirmadas-mercury-v1.json'];
  for(const r of [...rel,'integra-conciliacion/clave-conciliacion.bin']){const p=path.join(c.home,r);fs.accessSync(p,fs.constants.R_OK);if(fs.lstatSync(p).isSymbolicLink())V.parar('ARCHIVO_PRIVADO_ES_ENLACE');}
  const k=fs.readFileSync(path.join(c.home,'integra-conciliacion/clave-conciliacion.bin'));
  if(k.length<32||k.length>1024)V.parar('CLAVE_LEGADA_INVALIDA');
}
async function instalar(nodo,release){
  const c=await M.cargar(nodo);let suspendido=false,unidadesNuevas=false,backupDir;
  const servicio=nodo==='principal'?'integra-sync-transporte.service':'integra-sync-intercambio.service';
  const timer='integra-sync-intercambio.timer',anteriores=new Map();
  try{
    requeridos(c);carpeta(c.directorio);carpeta(c.cache);fs.mkdirSync(path.join(c.backend,'uploads'),{recursive:true});
    const [tam]=await c.p.$queryRawUnsafe('SELECT pg_database_size(current_database())::text AS bytes');
    const disco=fs.statfsSync(c.directorio,{bigint:true});
    if(disco.bavail*disco.bsize<BigInt(tam.bytes)*2n+100n*1024n*1024n)V.parar('ESPACIO_INSUFICIENTE_PARA_RESPALDO');
    comando('sudo',['-n','true']);
    const [servidor]=await c.p.$queryRawUnsafe("SELECT (SELECT oid::text FROM pg_database WHERE datname=current_database())||'|'||pg_postmaster_start_time()::text AS id");
    if(psql(c,"SELECT (SELECT oid::text FROM pg_database WHERE datname=current_database())||'|'||pg_postmaster_start_time()::text;").trim()!==servidor.id)V.parar('POSTGRES_ADMIN_NO_ES_EL_MISMO');
    const unidadesDef=unidades(c,release);
    const sello=new Date().toISOString().replace(/[-:.TZ]/g,'')+'_'+require('node:crypto').randomBytes(3).toString('hex');
    backupDir=path.join(c.directorio,'respaldo-'+sello);carpeta(backupDir);
    for(const nombre of Object.keys(unidadesDef)){
      const p='/etc/systemd/system/'+nombre;
      const antes=fs.readFileSync(p);if(!antes.toString().includes('INTEGRA'))V.parar('UNIDAD_NO_CORRESPONDE_A_INTEGRA');anteriores.set(nombre,antes);
      if(antes)privado(path.join(backupDir,nombre+'.anterior'),antes);
    }
    // Sólo los servicios de sincronización; no toca integra-api ni mercurio-backend.
    if(nodo==='hospital')comando('sudo',['-n','systemctl','stop',timer]);
    comando('sudo',['-n','systemctl','stop',servicio]);suspendido=true;
    const dump=path.join(backupDir,'integra-antes.dump'),fd=fs.openSync(dump,'wx',0o600);
    try{comando('sudo',['-n','-u','postgres','pg_dump','-h','/var/run/postgresql','-p',c.dbUrl.port||'5432','-Fc','--no-owner','--no-acl','-d','integra'],{encoding:null,stdio:['ignore',fd,'pipe'],timeout:900000});}finally{fs.closeSync(fd);}
    if(fs.statSync(dump).size<100)V.parar('RESPALDO_INCOMPLETO');
    // Comprueba que el archivo sea un respaldo PostgreSQL legible, sin restaurarlo.
    comando('pg_restore',['--list',dump],{maxBuffer:16*1024*1024});
    console.log(V.canon({paso:'respaldo_verificado',nodo,directorio:backupDir}));
    const rol=decodeURIComponent(c.dbUrl.username);
    psql(c,require('./transporte-anterior').sqlPreparar(rol,nodo));psql(c,A.sqlInstalar(rol,nodo));psql(c,sqlSecuencias(c));
    await M.inicializar(c);
    await c.p.$executeRawUnsafe(`UPDATE ${A.TAB}v3_control SET activo=true WHERE id=1`);
    psql(c,`UPDATE ${A.TAB}configuracion SET envio_habilitado=true,aplicacion_habilitada=true WHERE id=1;`);
    const unitDir=path.join(backupDir,'unidades');carpeta(unitDir);
    unidadesNuevas=true;
    for(const [nombre,contenido]of Object.entries(unidadesDef)){
      const origen=path.join(unitDir,nombre);privado(origen,contenido);
      comando('sudo',['-n','install','-m','644',origen,'/etc/systemd/system/'+nombre]);
    }
    comando('sudo',['-n','systemctl','daemon-reload']);
    if(nodo==='principal'){
      comando('sudo',['-n','systemctl','enable','--now',servicio]);
      let bien=false;
      for(let i=0;i<20;i++){
        try{const r=await fetch('http://127.0.0.1:31426/salud',{signal:AbortSignal.timeout(3000)});const j=await r.json();if(j.version===3){bien=true;break;}}catch{}
        await new Promise(r=>setTimeout(r,500));
      }if(!bien)V.parar('RECEPTOR_NO_CONFIRMADO');
      const remoto=await fetch('https://integra.csc.tecnologia.bo/integra-sync-real/salud',{signal:AbortSignal.timeout(20000)});
      if(!remoto.ok||(await remoto.json()).version!==3)V.parar('PROXY_HTTPS_NO_CONFIRMADO');
    }else{
      comando('sudo',['-n','systemctl','enable','--now',timer]);
      comando('sudo',['-n','systemctl','start',servicio],{timeout:310000});
    }
    suspendido=false;
    const resultado={instalado:true,nodo,release,respaldo:dump,estado:await M.estado(c),
      siguiente:nodo==='principal'?'Ejecutar el mismo instalador en Mercury. Las diferencias de sucursal permanecen pendientes.':'Consultar el informe en ambos servidores. Los pendientes y conflictos se conservan para revisión.'};
    privado(path.join(c.directorio,'resultado-instalacion.json'),V.canon(resultado));console.log(V.canon(resultado));
  }catch(e){
    if(suspendido){
      try{
        await c.p.$executeRawUnsafe(`UPDATE ${A.TAB}v3_control SET activo=false WHERE id=1`).catch(()=>{});
        psql(c,`UPDATE ${A.TAB}configuracion SET aplicacion_habilitada=false WHERE id=1;`);
        if(unidadesNuevas){
          if(nodo==='hospital')comando('sudo',['-n','systemctl','stop',timer]);
          comando('sudo',['-n','systemctl','stop',servicio]);
          for(const [nombre,antes]of anteriores){
          if(antes)comando('sudo',['-n','install','-m','644',path.join(backupDir,nombre+'.anterior'),'/etc/systemd/system/'+nombre]);
          // No borrar unidades inexistentes antes: se deshabilitan y dejan para diagnóstico.
          else comando('sudo',['-n','systemctl','disable',nombre]);
        }comando('sudo',['-n','systemctl','daemon-reload']);}
        comando('sudo',['-n','systemctl','start',servicio]);if(nodo==='hospital')comando('sudo',['-n','systemctl','start',timer]);
      }catch{console.error(V.canon({codigo:'REVISAR_RESTAURACION_SERVICIO',respaldo:backupDir}));}
    }
    console.error(V.canon({...M.errorSeguro(e),programa:e.programa,sqlstate:e.sqlstate,respaldo:backupDir,
      completado:false,basesReemplazadas:false,requiereRevision:true}));process.exitCode=1;
  }finally{await c.p.$disconnect();}
}
if(require.main===module){const[nodo,...extra]=process.argv.slice(2);if(extra.length||!['hospital','principal'].includes(nodo))throw Error('USO_PRINCIPAL_O_HOSPITAL');instalar(nodo,__dirname).catch(e=>{console.error(V.canon(M.errorSeguro(e)));process.exitCode=1;});}
module.exports={instalar,unidades,sqlSecuencias,requeridos,comando};
