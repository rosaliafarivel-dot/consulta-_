'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {createRequire}=require('node:module'),{spawnSync}=require('node:child_process');
const M=require('./main'),A=require('./almacen'),L=require('./transporte-anterior'),V=require('./valores');
function cmd(exe,args,opts={}){
  const r=spawnSync(exe,args,{encoding:'utf8',timeout:900000,maxBuffer:1024*1024,...opts});
  if(r.error||r.status!==0){const e=new Error('COMANDO_NO_COMPLETADO_'+exe);e.paso=args[0];e.meta={code:r.stderr?.match(/(?:ERROR|FATAL):\s+([A-Z0-9]{5})/)?.[1]};throw e;}
  return r.stdout;
}
const quote=s=>'"'+s.replaceAll('\\','\\\\').replaceAll('"','\\"').replaceAll('%','%%')+'"';
const dir=()=>path.join(os.homedir(),'integra-sync-elalto');
const cfgPath=()=>path.join(dir(),'configuracion.json');
function privada(p,v){if(fs.existsSync(p))throw Error('ARCHIVO_YA_EXISTE');fs.writeFileSync(p,v,{flag:'wx',mode:0o600});}
function configuracion(nodo){
  const p=cfgPath();
  let cfg;
  if(fs.existsSync(p))cfg=JSON.parse(fs.readFileSync(p,'utf8'));
  else{
    if(nodo==='principal'){
      const key=crypto.randomBytes(32).toString('hex');
      cfg={version:1,nodo,claveHmac:key,url:'https://integra.csc.tecnologia.bo/integra-sync-elalto/v3/intercambio'};
      const destino=path.join(dir(),'configuracion-polalto.json');
      privada(destino,JSON.stringify({...cfg,nodo:'elalto'}));
    }else{
      const p=path.join(os.homedir(),'configuracion-polalto.json');
      if(fs.lstatSync(p).isSymbolicLink())throw Error('CONFIGURACION_NO_PRIVADA');
      cfg=JSON.parse(fs.readFileSync(p,'utf8'));
    }
    if(cfg.nodo!==nodo||cfg.version!==1||!/^[a-f0-9]{64}$/.test(cfg.claveHmac)||cfg.url!=='https://integra.csc.tecnologia.bo/integra-sync-elalto/v3/intercambio')throw Error('CONFIGURACION_INVALIDA');
    privada(cfgPath(),JSON.stringify(cfg));
  }
  return cfg;
}
async function preparar(nodo,release){
  const backend=process.cwd(),req=createRequire(path.join(backend,'package.json'));
  if(req('./package.json').name!=='integra-backend')throw Error('EJECUTAR_DESDE_BACKEND');
  req('dotenv').config({path:path.join(backend,'.env')});
  const u=new URL(process.env.DATABASE_URL);
  if(!['postgresql:','postgres:'].includes(u.protocol)||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||
    decodeURIComponent(u.pathname)!=='/integra'||(u.port&&u.port!=='5432')||
    (u.searchParams.has('host')&&u.searchParams.get('host')!=='/var/run/postgresql')||
    (u.searchParams.has('schema')&&u.searchParams.get('schema')!=='public'))throw Error('DESTINO_NO_LOCAL');
  const base=nodo==='principal'?'integra':'integra_elalto_preparada';
  const rol=decodeURIComponent(u.username);
  const psql=sql=>cmd('sudo',['-n','-u','postgres','psql','-h','/var/run/postgresql','-p','5432','-d',base,'-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate'],{input:sql});
  const estado=JSON.parse(psql(`SELECT jsonb_build_object('nodo',nodo,'sede',hospital_sede_local,
    'evento',(SELECT count(*) FROM integra_sync_elalto.eventos)) FROM integra_sync_elalto.configuracion WHERE id=1;`));
  if(estado.nodo!==nodo||estado.sede!==(nodo==='principal'?31:32))throw Error('SEDE_LOCAL_DISTINTA');
  if(nodo==='elalto'){
    const esperado=psql("SELECT EXISTS(SELECT 1 FROM integra_elalto_preparacion.estado WHERE id=1);").trim();
    if(esperado!=='t')throw Error('BASE_PREPARADA_NO_VERIFICADA');
  }
  fs.mkdirSync(path.join(dir(),'cache'),{recursive:true,mode:0o700});
  fs.chmodSync(dir(),0o700);
  configuracion(nodo);
  psql(L.sqlPreparar(rol,nodo));psql(A.sqlInstalar(rol,nodo));
  const c=await M.cargar(nodo);
  try{
    await M.inicializar(c);
    await c.p.$executeRawUnsafe(`UPDATE ${A.TAB}v3_control SET activo=true WHERE id=1`);
    psql("UPDATE integra_sync_elalto.configuracion SET envio_habilitado=true,aplicacion_habilitada=true WHERE id=1;");
    const usuario=os.userInfo().username;
    if(!/^[a-z_][a-z0-9_-]*$/.test(usuario)||/[\r\n]/.test(backend))throw Error('DIRECTORIO_O_USUARIO_INVALIDO');
    fs.mkdirSync(path.join(backend,'uploads'),{recursive:true});
    const comun=`User=${usuario}\nWorkingDirectory=${backend.replaceAll('%','%%')}\nNoNewPrivileges=true\nPrivateTmp=true\nProtectSystem=strict\nProtectHome=read-only\nReadWritePaths=${quote(dir())} ${quote(path.join(backend,'uploads'))}\nUMask=0077\n`;
    const exec=`${quote(process.execPath)} ${quote(path.join(release,'main.js'))}`;
    const unidades=nodo==='principal'?{
      'integra-sync-elalto-receptor.service':`[Unit]\nDescription=INTEGRA enlace El Alto\nAfter=network-online.target postgresql.service\n[Service]\n${comun}ExecStart=${exec} servidor principal\nRestart=on-failure\nRestartSec=10\n[Install]\nWantedBy=multi-user.target\n`
    }:{
      'integra-sync-elalto-intercambio.service':`[Unit]\nDescription=INTEGRA El Alto intercambio\nAfter=network-online.target postgresql.service\n[Service]\nType=oneshot\n${comun}ExecStart=${exec} ciclo elalto\nTimeoutStartSec=300\n`,
      'integra-sync-elalto-intercambio.timer':`[Unit]\nDescription=INTEGRA El Alto cada cinco minutos\n[Timer]\nOnBootSec=45s\nOnUnitActiveSec=5min\nAccuracySec=5s\nUnit=integra-sync-elalto-intercambio.service\n[Install]\nWantedBy=timers.target\n`
    };
    const carpeta=fs.mkdtempSync(path.join(dir(),'unidades-'));
    for(const [n,v] of Object.entries(unidades))privada(path.join(carpeta,n),v);
    cmd('systemd-analyze',['verify',...Object.keys(unidades).map(n=>path.join(carpeta,n))]);
    for(const n of Object.keys(unidades))cmd('sudo',['-n','install','-m','644',path.join(carpeta,n),'/etc/systemd/system/'+n]);
    cmd('sudo',['-n','systemctl','daemon-reload']);
    const unidad=nodo==='principal'?'integra-sync-elalto-receptor.service':'integra-sync-elalto-intercambio.timer';
    cmd('sudo',['-n','systemctl','enable','--now',unidad]);
    console.log(V.canon({preparado:true,nodo,base,unidad,estado:await M.estado(c),
      ...(nodo==='principal'?{archivoPrivadoParaPolalto:path.join(dir(),'configuracion-polalto.json'),puertoLocal:31427}:{baseAplicacionAunOriginal:true})}));
  }finally{await c.p.$disconnect();}
}
async function ejecutar(nodo,modo,release){
  if(modo==='--preparar')return preparar(nodo,release);
  const c=await M.cargar(nodo);
  try{
    if(modo==='--estado')console.log(V.canon(await M.estado(c)));
    else if(modo==='--intercambiar'&&nodo==='elalto')console.log(V.canon({...await M.ciclo(c),estado:await M.estado(c)}));
    else if(['--activar-aplicacion','--activar-con-pendientes'].includes(modo)&&nodo==='elalto'){
      await require('./activar-aplicacion').activar(c,release,cmd,dir,modo==='--activar-con-pendientes');
    }
    else if(modo==='--actualizar'){
      const principal=nodo==='principal';
      const servicio=principal?'integra-sync-elalto-receptor.service':'integra-sync-elalto-intercambio.service';
      const timer='integra-sync-elalto-intercambio.timer',modoServicio=principal?'servidor principal':'ciclo elalto';
      const archivo='/etc/systemd/system/'+servicio;
      const anterior=fs.readFileSync(archivo,'utf8');
      const lineas=anterior.split('\n').filter(l=>l.startsWith('ExecStart='));
      if(lineas.length!==1||!lineas[0].includes(dir()+'/releases/')||!lineas[0].endsWith(' '+modoServicio))
        throw Error('UNIDAD_NO_RECONOCIDA');
      const carpeta=fs.mkdtempSync(path.join(dir(),'actualizacion-'));
      const previo=path.join(carpeta,servicio+'.anterior'),nuevo=path.join(carpeta,servicio);
      privada(previo,anterior);
      privada(nuevo,anterior.replace(lineas[0],()=>`ExecStart=${quote(process.execPath)} ${quote(path.join(release,'main.js'))} ${modoServicio}`));
      cmd('systemd-analyze',['verify',nuevo]);
      cmd('sudo',['-n','true']);
      let detenido=false,cambiado=false;
      try{
        if(!principal)cmd('sudo',['-n','systemctl','stop',timer]);
        detenido=true;
        cmd('sudo',['-n','systemctl','stop',servicio]);
        cmd('sudo',['-n','install','-m','644',nuevo,archivo]);cambiado=true;
        cmd('sudo',['-n','systemctl','daemon-reload']);
        cmd('sudo',['-n','systemctl','enable','--now',principal?servicio:timer]);
        detenido=false;
        console.log(V.canon({actualizado:true,nodo,colaConservada:true,estado:await M.estado(c)}));
      }catch(e){
        if(detenido){
          if(cambiado){cmd('sudo',['-n','install','-m','644',previo,archivo]);cmd('sudo',['-n','systemctl','daemon-reload']);}
          cmd('sudo',['-n','systemctl','start',principal?servicio:timer]);
        }
        throw e;
      }
    }
    else throw Error('USO_INVALIDO');
  }finally{await c.p.$disconnect();}
}
module.exports={ejecutar};
