'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync,spawn}=require('node:child_process');
const V=require('./valores'),A=require('./almacen'),M=require('./main');
const esc=s=>'"'+s.replace(/\\/g,'\\\\').replace(/"/g,'\\"').replace(/%/g,'%%')+'"';
function rutaDirectorioSystemd(ruta){
  if(!ruta.startsWith('/')||/[\r\n\0]/.test(ruta)||ruta.trim()!==ruta)V.parar('DIRECTORIO_SYSTEMD_INVALIDO');
  return ruta.replace(/%/g,'%%');
}
function comando(exe,args,opciones={}){
  const r=spawnSync(exe,args,{encoding:'utf8',timeout:180000,maxBuffer:1024*1024,...opciones});
  if(r.error||r.status!==0){const e=new V.Pendiente('COMANDO_NO_COMPLETADO');e.programa=path.basename(exe);
    const stderr=r.stderr==null?'':String(r.stderr);e.sqlstate=stderr.match(/(?:ERROR|FATAL):\s+([A-Z0-9]{5})/)?.[1];
    e.salida=r.status;e.senal=r.signal;e.errorProceso=r.error?.code;e.diagnosticoPrivado=stderr;e.salidaEstandar=r.stdout==null?'':String(r.stdout);
    e.accion=args.includes('psql')?'postgres_sql':args.includes('pg_dump')?'respaldo':args.includes('systemctl')?'systemd_'+args[args.indexOf('systemctl')+1]:path.basename(exe);
    if(/password.*required|se necesita.*contrase|contrase.*necesaria|a terminal is required|no tty/i.test(stderr))e.codigo='SUDO_REQUIERE_AUTENTICACION';
    throw e;
  }return r.stdout||'';
}
function mantenerSudo(){
  // Proceso independiente: también renueva mientras el padre espera un comando síncrono.
  // Sólo utiliza la autorización temporal ya concedida por sudo -v.
  const codigo=`const{spawnSync}=require('node:child_process');const timer=setInterval(()=>{const r=spawnSync('sudo',['-n','-v'],{stdio:'ignore',timeout:10000});if(r.error||r.status!==0){clearInterval(timer);process.exit(1);}},30000);process.on('disconnect',()=>{clearInterval(timer);process.exit(0);});`;
  const hijo=spawn(process.execPath,['-e',codigo],{stdio:['ignore','ignore','ignore','ipc']});hijo.on('error',()=>{});
  return()=>{if(hijo.connected)hijo.disconnect();hijo.kill();};
}
async function recuperar(acciones){const errores=[];for(const [paso,accion]of acciones)try{await accion();}catch(e){errores.push({paso,...M.errorSeguro(e),programa:e.programa,accion:e.accion,salida:e.salida,sqlstate:e.sqlstate});}return errores;}
function errorServicio(unidad){
  try{const lineas=comando('sudo',['-n','journalctl','-u',unidad,'-n','20','--no-pager','-o','cat','--since','-5 minutes']).split(/\r?\n/);
    const permitidos=['codigo','tipoError','subpaso','ubicacion','modelo','campo','httpStatus'];
    for(const linea of lineas.reverse()){let j;try{j=JSON.parse(linea);}catch{continue;}if(j.codigo)return Object.fromEntries(permitidos.filter(k=>j[k]!==undefined).map(k=>[k,j[k]]));}
  }catch{}return null;
}
function detenerUnidad(unidad,ejecutar=comando){
  if(!['integra-sync-transporte.service','integra-sync-intercambio.service','integra-sync-intercambio.timer'].includes(unidad))V.parar('UNIDAD_NO_AUTORIZADA');
  const parsear=s=>Object.fromEntries(String(s).trim().split(/\r?\n/).filter(Boolean).map(l=>{const i=l.indexOf('=');return[l.slice(0,i),l.slice(i+1)];}));
  const leer=()=>{
    try{return parsear(ejecutar('sudo',['-n','systemctl','show',unidad,'--property=LoadState,ActiveState,MainPID','--no-pager']));}
    catch(e){const estado=parsear(e.salidaEstandar||'');if([1,4,5].includes(e.salida)&&estado.LoadState==='not-found'&&estado.ActiveState==='inactive'&&(!estado.MainPID||estado.MainPID==='0'))return estado;throw e;}
  };
  const estado=leer();
  if(estado.ActiveState==='inactive'&&(!estado.MainPID||estado.MainPID==='0'))return;
  if(estado.LoadState!=='loaded'){
    const e=new V.Pendiente('UNIDAD_NO_CARGADA_CON_ESTADO_NO_SEGURO');e.unidad=unidad;throw e;
  }
  try{ejecutar('sudo',['-n','systemctl','stop',unidad]);}catch(e){
    // No ignorar un código 5 si aún puede existir un proceso de sincronización.
    const actual=leer();if(e.salida===5&&actual.ActiveState==='inactive'&&actual.LoadState==='not-found'&&(!actual.MainPID||actual.MainPID==='0'))return;
    e.unidad=unidad;throw e;
  }
}
function privado(p,contenido){if(fs.existsSync(p)&&fs.lstatSync(p).isSymbolicLink())V.parar('ENLACE_NO_PERMITIDO');fs.writeFileSync(p,contenido,{mode:0o600});fs.chmodSync(p,0o600);}
function carpeta(p){fs.mkdirSync(p,{recursive:true,mode:0o700});if(fs.realpathSync(p)!==path.resolve(p)||fs.lstatSync(p).isSymbolicLink())V.parar('CARPETA_NO_PRIVADA');fs.chmodSync(p,0o700);}
function unidades(c,release){
  const comun=`User=${os.userInfo().username}\nWorkingDirectory=${rutaDirectorioSystemd(c.backend)}\nEnvironment=NODE_ENV=production\nNoNewPrivileges=true\nPrivateTmp=true\nProtectSystem=strict\nProtectHome=read-only\nReadWritePaths=${esc(c.directorio)} ${esc(path.join(c.backend,'uploads'))}\nUMask=0077\n`;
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
  const c=await M.cargar(nodo,{prepararEsquema:true});let suspendido=false,unidadesNuevas=false,backupDir,detenerSudo=()=>{},paso='comprobar_requisitos',esquemaActualizado=false,runtimePreparado=false;
  const servicio=nodo==='principal'?'integra-sync-transporte.service':'integra-sync-intercambio.service';
  const timer='integra-sync-intercambio.timer',anteriores=new Map();
  try{
    requeridos(c);carpeta(c.directorio);carpeta(c.cache);fs.mkdirSync(path.join(c.backend,'uploads'),{recursive:true});
    const [tam]=await c.p.$queryRawUnsafe('SELECT pg_database_size(current_database())::text AS bytes');
    const disco=fs.statfsSync(c.directorio,{bigint:true});
    if(disco.bavail*disco.bsize<BigInt(tam.bytes)*2n+100n*1024n*1024n)V.parar('ESPACIO_INSUFICIENTE_PARA_RESPALDO');
    comando('sudo',['-n','true']);
    detenerSudo=mantenerSudo();
    const [servidor]=await c.p.$queryRawUnsafe("SELECT (SELECT oid::text FROM pg_database WHERE datname=current_database())||'|'||pg_postmaster_start_time()::text AS id");
    if(psql(c,"SELECT (SELECT oid::text FROM pg_database WHERE datname=current_database())||'|'||pg_postmaster_start_time()::text;").trim()!==servidor.id)V.parar('POSTGRES_ADMIN_NO_ES_EL_MISMO');
    const unidadesDef=unidades(c,release);
    const sello=new Date().toISOString().replace(/[-:.TZ]/g,'')+'_'+require('node:crypto').randomBytes(3).toString('hex');
    backupDir=path.join(c.directorio,'respaldo-'+sello);carpeta(backupDir);
    const unitDir=path.join(backupDir,'unidades');carpeta(unitDir);
    for(const [nombre,contenido]of Object.entries(unidadesDef))privado(path.join(unitDir,nombre),contenido);
    paso='validar_unidades';
    comando('systemd-analyze',['verify',...Object.keys(unidadesDef).map(nombre=>path.join(unitDir,nombre))]);
    for(const nombre of Object.keys(unidadesDef)){
      const p='/etc/systemd/system/'+nombre;
      const antes=fs.readFileSync(p);if(!antes.toString().includes('INTEGRA'))V.parar('UNIDAD_NO_CORRESPONDE_A_INTEGRA');anteriores.set(nombre,antes);
      if(antes)privado(path.join(backupDir,nombre+'.anterior'),antes);
    }
    // Sólo los servicios de sincronización; no toca integra-api ni mercurio-backend.
    paso='recargar_systemd';comando('sudo',['-n','systemctl','daemon-reload']);
    suspendido=true;
    if(nodo==='hospital'){paso='detener_temporizador';detenerUnidad(timer);}
    paso='detener_servicio';detenerUnidad(servicio);
    paso='crear_respaldo';
    const dump=path.join(backupDir,'integra-antes.dump'),fd=fs.openSync(dump,'wx',0o600);
    try{comando('sudo',['-n','-u','postgres','pg_dump','-h','/var/run/postgresql','-p',c.dbUrl.port||'5432','-Fc','--no-owner','--no-acl','-d','integra'],{encoding:null,stdio:['ignore',fd,'pipe'],timeout:900000});}finally{fs.closeSync(fd);}
    if(fs.statSync(dump).size<100)V.parar('RESPALDO_INCOMPLETO');
    // Comprueba que el archivo sea un respaldo PostgreSQL legible, sin restaurarlo.
    comando('pg_restore',['--list',dump],{maxBuffer:16*1024*1024});
    console.log(V.canon({paso:'respaldo_verificado',nodo,directorio:backupDir}));
    if(c.ampliarEmpresa){paso='actualizar_captura_empresa';psql(c,require('./esquema-empresa').sql(c.ampliarEmpresa.empresa,c.ampliarEmpresa.anterior));esquemaActualizado=true;
      console.log(V.canon({paso:'captura_empresa_actualizada',campos:require('./esquema-empresa').nuevos.map(f=>f.campo),eventosAnterioresConservados:true}));}
    const rol=decodeURIComponent(c.dbUrl.username);
    paso='permisos_transporte';psql(c,require('./transporte-anterior').sqlPreparar(rol,nodo));
    paso='tablas_integradas';psql(c,A.sqlInstalar(rol,nodo));runtimePreparado=true;
    paso='alinear_secuencias';psql(c,sqlSecuencias(c));
    paso='preparar_carga_inicial';
    await M.inicializar(c);
    paso='habilitar_aplicacion';
    await c.p.$executeRawUnsafe(`UPDATE ${A.TAB}v3_control SET activo=true WHERE id=1`);
    psql(c,`UPDATE ${A.TAB}configuracion SET envio_habilitado=true,aplicacion_habilitada=true WHERE id=1;`);
    paso='instalar_unidades';
    unidadesNuevas=true;
    for(const nombre of Object.keys(unidadesDef)){
      const origen=path.join(unitDir,nombre);
      comando('sudo',['-n','install','-m','644',origen,'/etc/systemd/system/'+nombre]);
    }
    comando('sudo',['-n','systemctl','daemon-reload']);
    paso='iniciar_servicio';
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
    const falloServicio=e.accion==='systemd_start'?errorServicio(servicio):null;
    if(backupDir&&e.diagnosticoPrivado)privado(path.join(backupDir,'ultimo-error-instalacion.log'),JSON.stringify({paso,accion:e.accion,stderr:e.diagnosticoPrivado},null,2));
    if(suspendido){
        const acciones=[['deshabilitar_aplicador',()=>c.p.$executeRawUnsafe(`UPDATE ${A.TAB}v3_control SET activo=false WHERE id=1`)],
          ['deshabilitar_configuracion',()=>psql(c,`UPDATE ${A.TAB}configuracion SET aplicacion_habilitada=false WHERE id=1;`)]];
        const conservarActual=unidadesNuevas||esquemaActualizado&&runtimePreparado;
        if(conservarActual){
          if(nodo==='hospital')acciones.push(['detener_timer',()=>comando('sudo',['-n','systemctl','stop',timer])]);
          acciones.push(['detener_servicio_nuevo',()=>comando('sudo',['-n','systemctl','stop',servicio])]);
          // Las unidades ya verificadas conservan compatibilidad con el nuevo
          // esquema. El aplicador permanece deshabilitado durante la recuperación.
          for(const nombre of anteriores.keys())acciones.push(['recuperar_version_actual_'+nombre,()=>comando('sudo',['-n','install','-m','644',path.join(backupDir,'unidades',nombre),'/etc/systemd/system/'+nombre])]);
          acciones.push(['recargar_systemd',()=>comando('sudo',['-n','systemctl','daemon-reload'])]);
        }
        acciones.push(['recuperar_servicio',()=>comando('sudo',['-n','systemctl','start',servicio])]);
        if(nodo==='hospital')acciones.push(['recuperar_timer',()=>comando('sudo',['-n','systemctl','start',timer])]);
        const errores=await recuperar(acciones);
        if(errores.length)console.error(V.canon({codigo:'REVISAR_RESTAURACION_SERVICIO',errores,respaldo:backupDir}));
        else if(conservarActual)console.error(V.canon({recuperacion:'transporte_sin_aplicacion_automatica',respaldo:backupDir}));
    }
    console.error(V.canon({...M.errorSeguro(e),revisionInstalador:6,paso,falloServicio,accion:e.accion,unidad:e.unidad,programa:e.programa,sqlstate:e.sqlstate,salida:e.salida,senal:e.senal,errorProceso:e.errorProceso,modelo:e.modelo,campo:e.campo,respaldo:backupDir,
      completado:false,basesReemplazadas:false,requiereRevision:true}));process.exitCode=1;
  }finally{detenerSudo();await c.p.$disconnect();}
}
if(require.main===module){const[nodo,...extra]=process.argv.slice(2);if(extra.length||!['hospital','principal'].includes(nodo))throw Error('USO_PRINCIPAL_O_HOSPITAL');instalar(nodo,__dirname).catch(e=>{console.error(V.canon(M.errorSeguro(e)));process.exitCode=1;});}
async function actualizarMotor(nodo,release){
  const c=await M.cargar(nodo),servicio=nodo==='principal'?'integra-sync-transporte.service':'integra-sync-intercambio.service',timer='integra-sync-intercambio.timer';
  let detenerSudo=()=>{},cambiadas=false,suspendido=false,dir;const anteriores=new Map();
  try{
    const [ctrl]=await c.p.$queryRawUnsafe(`SELECT publicado FROM ${A.TAB}v3_control WHERE id=1`);if(!ctrl?.publicado)V.parar('SE_REQUIERE_INSTALACION_INICIAL');
    comando('sudo',['-n','true']);detenerSudo=mantenerSudo();
    dir=path.join(c.directorio,'actualizacion-'+Date.now()+'-'+require('node:crypto').randomBytes(3).toString('hex'));carpeta(dir);
    const defs=unidades(c,release),nuevas=path.join(dir,'unidades');carpeta(nuevas);
    for(const[nombre,texto]of Object.entries(defs)){
      const antes=fs.readFileSync('/etc/systemd/system/'+nombre);if(!antes.toString().includes('INTEGRA'))V.parar('UNIDAD_NO_CORRESPONDE_A_INTEGRA');
      anteriores.set(nombre,antes);privado(path.join(dir,nombre+'.anterior'),antes);privado(path.join(nuevas,nombre),texto);
    }
    comando('systemd-analyze',['verify',...Object.keys(defs).map(n=>path.join(nuevas,n))]);
    suspendido=true;if(nodo==='hospital')detenerUnidad(timer);detenerUnidad(servicio);
    cambiadas=true;for(const n of Object.keys(defs))comando('sudo',['-n','install','-m','644',path.join(nuevas,n),'/etc/systemd/system/'+n]);
    comando('sudo',['-n','systemctl','daemon-reload']);
    if(nodo==='principal')comando('sudo',['-n','systemctl','enable','--now',servicio]);
    else{comando('sudo',['-n','systemctl','enable','--now',timer]);comando('sudo',['-n','systemctl','start','--no-block',servicio]);}
    suspendido=false;console.log(V.canon({actualizado:true,nodo,soloMotor:true,cargaInicialRepetida:false,configuracionDeAplicacionConservada:true,respaldoUnidades:dir,estado:await M.estado(c)}));
  }catch(e){
    if(suspendido){const acciones=[];
      if(cambiadas){if(nodo==='hospital')acciones.push(['detener_timer_nuevo',()=>comando('sudo',['-n','systemctl','stop',timer])]);
        acciones.push(['detener_motor_nuevo',()=>comando('sudo',['-n','systemctl','stop',servicio])]);
        for(const n of anteriores.keys())acciones.push(['restaurar_'+n,()=>comando('sudo',['-n','install','-m','644',path.join(dir,n+'.anterior'),'/etc/systemd/system/'+n])]);
        acciones.push(['recargar_systemd',()=>comando('sudo',['-n','systemctl','daemon-reload'])]);}
      acciones.push(['recuperar_motor',()=>comando('sudo',['-n','systemctl','start','--no-block',servicio])]);
      if(nodo==='hospital')acciones.push(['recuperar_timer',()=>comando('sudo',['-n','systemctl','start',timer])]);
      const errores=await recuperar(acciones);if(errores.length)console.error(V.canon({codigo:'REVISAR_RECUPERACION_MOTOR',errores}));
    }
    console.error(V.canon({actualizado:false,...M.errorSeguro(e),accion:e.accion,salida:e.salida,respaldoUnidades:dir}));process.exitCode=1;
  }finally{detenerSudo();await c.p.$disconnect();}
}
module.exports={instalar,actualizarMotor,unidades,sqlSecuencias,requeridos,comando,recuperar,detenerUnidad};
