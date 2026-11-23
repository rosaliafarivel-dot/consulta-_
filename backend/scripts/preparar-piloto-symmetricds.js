/** Piloto aislado: no conecta a la base de la aplicación ni crea objetos allí. */
const fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto');
const{spawnSync}=require('child_process');
const{createRequire}=require('module');
// Imagen oficial Community observada en Docker Hub. Fijada por digest, no latest.
const IMAGEN_ANTERIOR='jumpmind/symmetricds@sha256:f84ed9a6f9d485c61190acc8bc34289862c1332bf1ce55bf2272457791abb9bb';
const IMAGEN='jumpmind/symmetricds@sha256:b2fa8c0cf8e3acad0dab55e0a3c6b9d5e92ad92b0a9aa9d43071b10b00eb154d';
const VERSION_MOTOR='3.18.4';
const URL_PRINCIPAL='https://integra.csc.tecnologia.bo/integra-sync-piloto/sync/integra-principal-piloto';
const PUERTO=31425;
const literal=s=>"'"+String(s).replace(/'/g,"''")+"'";
const identificador=s=>'"'+String(s).replace(/"/g,'""')+'"';
function propiedad(v){return String(v).split('').map(c=>{
 if(c==='\\')return'\\\\';if(c==='\n')return'\\n';if(c==='\r')return'\\r';if(c==='\t')return'\\t';
 if(' :=#!'.includes(c))return'\\'+c;const n=c.charCodeAt(0);return n<32||n>126?'\\u'+n.toString(16).padStart(4,'0'):c;
}).join('');}
function parametros(nodo){
 if(!['principal','hospital'].includes(nodo))throw new Error('Nodo inválido.');
 return{nodo,base:'integra_revision_sedes_motor_'+nodo,rol:'integra_sync_piloto_'+nodo,
  engine:'integra-'+nodo+'-piloto',id:nodo==='principal'?'000':'018',externalId:nodo==='principal'?'000':'18'};
}
function construir({nodo,conexion,uid,gid,directorio,secretos,passwordDb,passwordPrincipal}){
 const p=parametros(nodo),url=new URL(conexion);
 if(!['postgresql:','postgres:'].includes(url.protocol)||!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw new Error('El piloto requiere PostgreSQL local.');
 if(!Number.isSafeInteger(uid)||uid<=0||!Number.isSafeInteger(gid)||gid<0)throw new Error('Preparar como usuario Linux normal, no root.');
 if(!directorio.startsWith('/')||/[,\r\n\0]/.test(directorio))throw new Error('Directorio Linux inválido.');
 if(secretos?.formato!==1||secretos.tipo!=='piloto_symmetricds'||!/^[a-f0-9]{48}$/.test(secretos.hospitalNodePassword||''))throw new Error('Secreto de nodos inválido.');
 if(!/^[a-f0-9]{64}$/.test(passwordDb)||!/^[a-f0-9]{48}$/.test(passwordPrincipal))throw new Error('Contraseñas piloto inválidas.');
 const puerto=Number(url.port||5432);if(!Number.isInteger(puerto)||puerto<1||puerto>65535)throw new Error('Puerto PostgreSQL inválido.');
 const properties={
  'engine.name':p.engine,'group.id':p.nodo,'external.id':p.externalId,
  'sync.url':nodo==='principal'?URL_PRINCIPAL:'http://127.0.0.1:'+PUERTO+'/sync/'+p.engine,
  'registration.url':nodo==='principal'?'':URL_PRINCIPAL,
  'db.driver':'org.postgresql.Driver','db.url':'jdbc:postgresql://127.0.0.1:'+puerto+'/'+p.base,
  'db.user':p.rol,'db.password':passwordDb,'db.pool.initial.size':1,'db.pool.max.active':8,
  'auto.registration':'false','auto.reload':'false','auto.reload.reverse':'false',
  'auto.insert.registration.svr.if.not.found':'false',
  'initial.load.create.first':'false','initial.load.delete.first':'false',
  'auto.sync.configuration':'false','auto.sync.config.at.startup':'false',
  'auto.sync.triggers':'true','auto.sync.triggers.at.startup':'true',
  'start.push.job':nodo==='hospital'?'true':'false','start.pull.job':nodo==='hospital'?'true':'false',
  'job.push.period.time.ms':300000,'job.pull.period.time.ms':300000,
  'job.push.cron':'','job.pull.cron':'',
  'http.connect.timeout.ms':10000,'http.timeout.ms':60000,'http.concurrent.workers.max':1,
  'https.verified.server.names':'','trigger.capture.ddl.changes':'false',
  'postgres.trigger.capture.truncate.event':'false',
 };
 const engine=Object.entries(properties).map(([k,v])=>k+'='+propiedad(v)).join('\n')+'\n';
 const servidor='host.bind.name=127.0.0.1\nhttp.enable=true\nhttp.port='+PUERTO+'\nhttps.enable=false\njmx.http.enable=false\nrest.api.enable=false\nserver.access.log.enabled=false\nhttps.allow.self.signed.certs=false\ncluster.lock.enabled=false\n';
 const bootstrap=`-- Sólo crea el rol y base vacíos del piloto. Nunca restaura ni altera INTEGRA.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_database WHERE datname=${literal(p.base)}) OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname=${literal(p.rol)}) THEN
  RAISE EXCEPTION 'Ya existe la base o el rol piloto: detener y revisar, no sobrescribir';
 END IF;
END $$;
CREATE ROLE ${identificador(p.rol)} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS CONNECTION LIMIT 8 PASSWORD ${literal(passwordDb)};
CREATE DATABASE ${identificador(p.base)} OWNER ${identificador(p.rol)} TEMPLATE template0;
REVOKE ALL ON DATABASE ${identificador(p.base)} FROM PUBLIC;
`;
 const tabla=`BEGIN;
DO $$ BEGIN IF current_database() <> ${literal(p.base)} THEN RAISE EXCEPTION 'Destino distinto del piloto'; END IF; END $$;
SET LOCAL ROLE ${identificador(p.rol)};
CREATE TABLE public.integra_sync_piloto (
 id uuid PRIMARY KEY, sede_id integer NOT NULL CHECK(sede_id=18),
 valor varchar(120) NOT NULL CHECK(valor LIKE 'PRUEBA %'), version integer NOT NULL CHECK(version>0),
 modificado_por varchar(12) NOT NULL CHECK(modificado_por IN ('principal','hospital')),
 modificado_en timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);
COMMENT ON TABLE public.integra_sync_piloto IS 'Sólo prueba sintética de transporte; no datos personales';
COMMIT;
`;
 const nodeRows=`INSERT INTO sym_node(node_id,node_group_id,external_id,sync_enabled,sync_url)
VALUES ('000','principal','000',1,${literal(URL_PRINCIPAL)}),
 ('018','hospital','18',1,'http://127.0.0.1:${PUERTO}/sync/integra-hospital-piloto');`;
 const security=(id,password)=>`INSERT INTO sym_node_security(node_id,node_password,registration_enabled,registration_time,initial_load_enabled,initial_load_time,initial_load_end_time)
VALUES (${literal(id)},${literal(password)},0,CURRENT_TIMESTAMP,0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);`;
 const configuracion=`BEGIN;
DO $$ BEGIN
 IF current_database() <> ${literal(p.base)} THEN RAISE EXCEPTION 'Destino distinto del piloto'; END IF;
 IF EXISTS(SELECT 1 FROM sym_node_identity) THEN RAISE EXCEPTION 'El nodo ya tiene identidad: no repetir la inicialización'; END IF;
END $$;
SET LOCAL ROLE ${identificador(p.rol)};
INSERT INTO sym_node_group(node_group_id,description) VALUES ('principal','Piloto Hyperium'),('hospital','Piloto Mercury');
INSERT INTO sym_node_group_link(source_node_group_id,target_node_group_id,data_event_action,sync_config_enabled,sync_sql_enabled,is_reversible)
VALUES ('principal','hospital','W',0,0,0),('hospital','principal','P',0,0,0);
${nodeRows}
${security('000',nodo==='principal'?passwordPrincipal:crypto.createHash('sha256').update('referencia-local-principal:'+passwordDb).digest('hex').slice(0,48))}
${security('018',secretos.hospitalNodePassword)}
INSERT INTO sym_node_identity(node_id) VALUES (${literal(p.id)});
INSERT INTO sym_channel(channel_id,processing_order,max_batch_size,enabled)
 VALUES ('piloto',10,100,1);
INSERT INTO sym_trigger(trigger_id,source_schema_name,source_table_name,channel_id,sync_on_insert,sync_on_update,sync_on_delete,sync_on_incoming_batch,use_capture_old_data,last_update_time,create_time)
 VALUES ('integra-piloto','public','integra_sync_piloto','piloto',1,1,1,0,1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO sym_router(router_id,source_node_group_id,target_node_group_id,router_type,create_time,last_update_time)
 VALUES ('principal-hospital','principal','hospital','default',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
 ('hospital-principal','hospital','principal','default',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO sym_trigger_router(trigger_id,router_id,initial_load_order,create_time,last_update_time)
 VALUES ('integra-piloto','principal-hospital',100,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
 ('integra-piloto','hospital-principal',100,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO sym_conflict(conflict_id,source_node_group_id,target_node_group_id,target_channel_id,target_schema_name,target_table_name,detect_type,resolve_type,ping_back,create_time,last_update_time)
 VALUES ('principal-hospital','principal','hospital','piloto','public','integra_sync_piloto','USE_OLD_DATA','MANUAL','SINGLE_ROW',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
 ('hospital-principal','hospital','principal','piloto','public','integra_sync_piloto','USE_OLD_DATA','MANUAL','SINGLE_ROW',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
COMMIT;
`;
 const proxyApache=`# Incluir dentro del VirtualHost HTTPS existente y antes de un ProxyPass / genérico.
# Requiere mod_proxy y mod_proxy_http. No cambia certificados.
ProxyPass "/integra-sync-piloto/sync/integra-principal-piloto" "http://127.0.0.1:${PUERTO}/sync/integra-principal-piloto" connectiontimeout=5 timeout=90
ProxyPassReverse "/integra-sync-piloto/sync/integra-principal-piloto" "http://127.0.0.1:${PUERTO}/sync/integra-principal-piloto"
<Location "/integra-sync-piloto/sync/integra-principal-piloto">
 LimitRequestBody 1048576
</Location>
# Excluir esta ruta del CustomLog combinado existente: agregar
# env=!integra_sync_piloto a su directiva, conservando sus demás opciones.
# Este fragmento por sí solo NO modifica la directiva CustomLog existente.
SetEnvIf Request_URI "^/integra-sync-piloto/" integra_sync_piloto=1
# Log opcional sin consultas ni tokens (%U, nunca %r ni %q):
# CustomLog "logs/integra-sync-piloto.log" "%h %t %U %>s %b" env=integra_sync_piloto
`;
 const proxyNginx=`# Incluir dentro del server HTTPS existente de integra.csc.tecnologia.bo.
location ^~ /integra-sync-piloto/sync/integra-principal-piloto {
 proxy_pass http://127.0.0.1:${PUERTO}/sync/integra-principal-piloto;
 proxy_set_header Host $host;
 proxy_set_header X-Forwarded-Proto https;
 proxy_connect_timeout 5s;
 proxy_read_timeout 90s;
 client_max_body_size 1m;
 access_log off;
}
`;
 const config={formato:1,tipo:'piloto_symmetricds',...p,pgPort:puerto,dbPassword:passwordDb,uid,gid,directorio,imagen:IMAGEN,versionMotor:VERSION_MOTOR,puerto:PUERTO,
  huellasSql:Object.fromEntries(Object.entries({bootstrap,tabla,configuracion}).map(([k,v])=>[k,crypto.createHash('sha256').update(v).digest('hex')]))};
 return{config,engine,servidor,bootstrap,tabla,configuracion,proxyApache,proxyNginx};
}
function ejecutar(cmd,args,opciones={}){const r=spawnSync(cmd,args,{encoding:'utf8',windowsHide:true,...opciones});return r;}
function resultadoVersion(cmd,args){const r=ejecutar(cmd,args,{timeout:10000});return r.status===0?(r.stdout||r.stderr).trim().split(/\r?\n/)[0]:'no_disponible';}
function contextoBackend(){
 const backend=process.cwd(),pkg=JSON.parse(fs.readFileSync(path.join(backend,'package.json'),'utf8'));
 if(pkg.name!=='integra-backend')throw new Error('Ejecutar desde backend de INTEGRA.');
 createRequire(path.join(backend,'package.json'))('dotenv').config({path:path.join(backend,'.env')});
 return{backend,url:new URL(process.env.DATABASE_URL)};
}
function preflight(nodo){
 parametros(nodo);const{backend,url}=contextoBackend();
 const r=ejecutar('curl',['--silent','--show-error','--head','--output','/dev/null','--write-out','%{http_code}','--max-time','12','--proto','=https','https://integra.csc.tecnologia.bo/'],{timeout:15000});
 const daemon=ejecutar('sudo',['-n','docker','info','--format','{{.ServerVersion}}'],{timeout:10000});
 return{soloLectura:true,nodo,equipo:os.hostname(),plataforma:process.platform,arquitectura:os.arch(),backend,
  postgresLocal:['localhost','127.0.0.1','[::1]'].includes(url.hostname),puertoPostgres:Number(url.port||5432),
  herramientas:{docker:resultadoVersion('docker',['--version']),psql:resultadoVersion('psql',['--version']),curl:resultadoVersion('curl',['--version'])},
  dockerDaemon:daemon.status===0?daemon.stdout.trim():'no_comprobado',
  httpsPrincipal:{codigo:r.status===0?r.stdout.trim():'no_comprobado'},
  programasWeb:['/opt/lampp/bin/httpd','/opt/lampp/bin/apachectl','/usr/sbin/apache2','/usr/sbin/nginx'].filter(p=>fs.existsSync(p)),
  pasoSiguiente:'Revisar requisitos; todavía no se crearon bases ni se inició un motor.'};
}
function destinoPrivado(destino){
 const home=fs.realpathSync(os.homedir()),r=path.resolve(destino);
 if(!r.startsWith(home+path.sep)||r.includes('/htdocs/'))throw new Error('El piloto debe estar en una carpeta privada dentro de HOME y fuera de htdocs.');
 if(fs.existsSync(r)&&fs.realpathSync(r)!==r)throw new Error('El directorio piloto no puede ser un enlace simbólico.');
 const padre=path.dirname(r);if(fs.existsSync(padre)&&fs.realpathSync(padre)!==padre)throw new Error('El directorio padre no puede ser un enlace simbólico.');
 return r;
}
function guardarPreparacion(nodo,archivoSecreto,destino){
 if(process.platform!=='linux')throw new Error('El piloto institucional sólo se prepara en Linux.');
 if(os.arch()!=='x64')throw new Error('Esta imagen piloto fue fijada para Linux amd64. Revisar la arquitectura.');
 const{url}=contextoBackend(),r=destinoPrivado(destino);
 if(fs.existsSync(r))throw new Error('El destino ya existe; no se reemplazan configuraciones ni contraseñas.');
 const material=construir({nodo,conexion:url.toString(),uid:process.getuid(),gid:process.getgid(),directorio:r,
  secretos:JSON.parse(fs.readFileSync(archivoSecreto,'utf8')),passwordDb:crypto.randomBytes(32).toString('hex'),passwordPrincipal:crypto.randomBytes(24).toString('hex')});
 fs.mkdirSync(r,{mode:0o700});
 for(const d of ['engines','logs','staging','tmp','security'])fs.mkdirSync(path.join(r,d),{mode:0o700});
 const escribir=(nombre,contenido)=>fs.writeFileSync(path.join(r,nombre),contenido,{flag:'wx',mode:0o600});
 escribir('piloto.json',JSON.stringify(material.config,null,2)+'\n');escribir('engines/'+material.config.engine+'.properties',material.engine);
 escribir('symmetric-server.properties',material.servidor);escribir('01-crear-base.sql',material.bootstrap);
 escribir('02-tabla-sintetica.sql',material.tabla);escribir('03-configurar-motor.sql',material.configuracion);
 escribir('proxy-apache.conf.example',material.proxyApache);escribir('proxy-nginx.conf.example',material.proxyNginx);
 escribir('control.js',fs.readFileSync(__filename));
 return{preparado:true,nodo,basePiloto:material.config.base,directorio:r,requiereDocker:true,motorIniciado:false,baseOriginalModificada:false};
}
function leerConfiguracion(directorio){
 if(process.platform!=='linux')throw new Error('El control institucional sólo se permite en Linux.');
 const r=destinoPrivado(directorio),c=JSON.parse(fs.readFileSync(path.join(r,'piloto.json'),'utf8')),p=parametros(c.nodo);
 if(c.tipo!=='piloto_symmetricds'||c.formato!==1||c.base!==p.base||c.rol!==p.rol||c.engine!==p.engine||![IMAGEN,IMAGEN_ANTERIOR].includes(c.imagen)||c.directorio!==r||c.uid!==process.getuid()||c.puerto!==PUERTO||!Number.isInteger(c.pgPort)||c.pgPort<1||c.pgPort>65535||!/^[a-f0-9]{64}$/.test(c.dbPassword))throw new Error('Configuración piloto inválida.');
 return c;
}
function psqlAdmin(c,archivo,base='postgres'){
 if(!['postgres',c.base].includes(base))throw new Error('Destino SQL no permitido.');
 const nombres={'01-crear-base.sql':'bootstrap','02-tabla-sintetica.sql':'tabla','03-configurar-motor.sql':'configuracion'};
 const contenido=fs.readFileSync(path.join(c.directorio,archivo),'utf8');
 if(!nombres[archivo]||crypto.createHash('sha256').update(contenido).digest('hex')!==c.huellasSql?.[nombres[archivo]])throw new Error('El SQL fue modificado; revisar el piloto antes de ejecutar.');
 const r=ejecutar('sudo',['-n','-u','postgres','psql','-X','-h','/var/run/postgresql','-p',String(c.pgPort),'-d',base,'--set','ON_ERROR_STOP=1','--set','VERBOSITY=sqlstate'],
  {input:contenido,timeout:60000});
 if(r.status!==0){const state=r.stderr?.match(/(?:ERROR|FATAL):\s+([0-9A-Z]{5})/)?.[1];throw new Error('No se completó '+archivo+(state?' (SQLSTATE '+state+')':'')+'. Detenerse; no borrar ni repetir sobre la base original.');}
}
function asegurarArchivoInstancia(c){
 const archivo=path.join(c.directorio,'security','instance.uuid');
 if(!fs.existsSync(archivo))fs.writeFileSync(archivo,'integra-'+crypto.randomUUID()+'\n',{flag:'wx',mode:0o600});
 const st=fs.lstatSync(archivo);
 if(!st.isFile()||st.isSymbolicLink()||!/^integra-[a-f0-9-]{36}\n?$/.test(fs.readFileSync(archivo,'utf8')))throw new Error('Archivo de instancia piloto inválido; no se reemplazó.');
 return archivo;
}
function dockerArgs(c){
 const instancia=asegurarArchivoInstancia(c);
 return['--network','host','--user',c.uid+':'+c.gid,'--cap-drop','ALL','--security-opt','no-new-privileges:true','--read-only','--pids-limit','256','--memory','1g',
  '--env','JAVA_TOOL_OPTIONS=-Xms128m -Xmx512m -XX:MaxMetaspaceSize=256m -Dhost.bind.name=127.0.0.1 -Dhttp.port=31425 -Dhttp.enable=true -Dhttps.enable=false -Djmx.http.enable=false -Drest.api.enable=false -Dserver.access.log.enabled=false -Dcluster.lock.enabled=false',
  '--mount','type=bind,src='+c.directorio+'/engines,dst=/opt/symmetric-ds/engines',
  '--mount','type=bind,src='+c.directorio+'/symmetric-server.properties,dst=/opt/symmetric-ds/conf/symmetric-server.properties,readonly',
  '--mount','type=bind,src='+instancia+',dst=/opt/symmetric-ds/conf/instance.uuid',
  ...['logs','staging','tmp','security'].flatMap(d=>['--mount','type=bind,src='+c.directorio+'/'+d+',dst=/opt/symmetric-ds/'+d]),
  '--tmpfs','/tmp:rw,nosuid,size=64m,uid='+c.uid+',gid='+c.gid];
}
function docker(c,args){
 const r=ejecutar('sudo',['-n','docker',...args],{timeout:600000});
 if(r.status!==0){
  const detalle=[r.error?.code||'',r.stdout||'',r.stderr||''].join('\n').replaceAll(c.dbPassword,'<secreto>').replace(/[a-f0-9]{48,64}/gi,'<huella_o_secreto>');
  fs.writeFileSync(path.join(c.directorio,'ultimo-error-piloto.log'),detalle,{mode:0o600});
  throw new Error('La operación Docker no terminó. Revisar ultimo-error-piloto.log en la carpeta privada del piloto; los secretos conocidos se ocultaron.');
 }
 return r;
}
function comprobarContenedor(c,nombre){
 const r=docker(c,['inspect','--format','{{index .Config.Labels "integra.piloto"}}|{{index .Config.Labels "integra.piloto.nodo"}}|{{index .Config.Labels "integra.piloto.base"}}',nombre]);
 if(r.stdout.trim()!=='1|'+c.nodo+'|'+c.base)throw new Error('El contenedor no pertenece a este piloto; no se operó sobre él.');
}
function sqlPrueba(c,modo,id){
 let sql=(modo==='ver-pruebas'?'BEGIN TRANSACTION READ ONLY;':'BEGIN;')+'\nDO $$ BEGIN IF current_database() <> '+literal(c.base)+" THEN RAISE EXCEPTION 'Destino distinto del piloto'; END IF; END $$;\nSET LOCAL ROLE "+identificador(c.rol)+';\n';
 if(modo==='crear-prueba'||modo==='editar-prueba'){
  sql+="DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.integra_sync_piloto'::regclass AND NOT tgisinternal AND tgenabled <> 'D') THEN RAISE EXCEPTION 'El motor todavía no captura la tabla piloto'; END IF; END $$;\n";
  if(modo==='crear-prueba')sql+='INSERT INTO integra_sync_piloto(id,sede_id,valor,version,modificado_por) VALUES ('+literal(crypto.randomUUID())+",18,"+literal('PRUEBA desde '+c.nodo)+',1,'+literal(c.nodo)+');\n';
  else{
   if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id||''))throw new Error('Indicar el UUID de una prueba existente.');
   sql+='UPDATE integra_sync_piloto SET valor='+literal('PRUEBA editada desde '+c.nodo)+',version=version+1,modificado_por='+literal(c.nodo)+',modificado_en=CURRENT_TIMESTAMP WHERE id='+literal(id)+'::uuid;\n';
  }
 }
 sql+="SELECT jsonb_build_object('base',current_database(),'capturados',(SELECT count(*) FROM sym_data),'entrantesEnError',(SELECT count(*) FROM sym_incoming_batch WHERE status='ER'),'salientesEnError',(SELECT count(*) FROM sym_outgoing_batch WHERE status='ER'),'pruebas',COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.id) FROM integra_sync_piloto t),'[]'::jsonb));\nCOMMIT;\n";
 return sql;
}
function consultarPiloto(c,sql){
 const r=ejecutar('sudo',['-n','-u','postgres','psql','-X','-q','-A','-t','-h','/var/run/postgresql','-p',String(c.pgPort),'-d',c.base,'--set','ON_ERROR_STOP=1','--set','VERBOSITY=sqlstate'],{input:sql,timeout:60000});
 if(r.status!==0)throw new Error('La prueba no se completó; revisar captura, UUID y permisos del piloto.');
 return JSON.parse(r.stdout.trim());
}
function sqlRepararRecepcion(c,passwordLocal){
 const p=parametros('hospital');
 if(c.nodo!=='hospital'||c.base!==p.base||c.rol!==p.rol||!/^[a-f0-9]{48}$/.test(passwordLocal||''))throw new Error('La reparación sólo se permite en el piloto hospital.');
 return `BEGIN;
DO $$ BEGIN
 IF current_database() <> ${literal(p.base)} THEN RAISE EXCEPTION 'Destino distinto del piloto hospital'; END IF;
 IF (SELECT count(*) FROM sym_node_identity) <> 1 OR NOT EXISTS(SELECT 1 FROM sym_node_identity WHERE node_id='018') THEN RAISE EXCEPTION 'Identidad hospital no verificada'; END IF;
 IF NOT EXISTS(SELECT 1 FROM sym_node WHERE node_id='000' AND node_group_id='principal' AND sync_enabled=1) OR NOT EXISTS(SELECT 1 FROM sym_node WHERE node_id='018' AND node_group_id='hospital' AND sync_enabled=1) THEN RAISE EXCEPTION 'Nodos piloto no verificados'; END IF;
 IF NOT EXISTS(SELECT 1 FROM sym_node_security WHERE node_id='018' AND registration_enabled=0) THEN RAISE EXCEPTION 'Seguridad hospital no verificada'; END IF;
 IF NOT EXISTS(SELECT 1 FROM sym_node_group_link WHERE source_node_group_id='principal' AND target_node_group_id='hospital' AND data_event_action='W') THEN RAISE EXCEPTION 'Enlace de recepcion no verificado'; END IF;
 IF EXISTS(SELECT 1 FROM sym_node_security WHERE node_id='000' AND registration_enabled<>0) THEN RAISE EXCEPTION 'Seguridad principal existente requiere revision'; END IF;
END $$;
SET LOCAL ROLE ${identificador(p.rol)};
WITH agregado AS (
 INSERT INTO sym_node_security(node_id,node_password,registration_enabled,registration_time,initial_load_enabled,initial_load_time,initial_load_end_time)
 VALUES ('000',${literal(passwordLocal)},0,CURRENT_TIMESTAMP,0,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
 ON CONFLICT (node_id) DO NOTHING RETURNING node_id
)
SELECT jsonb_build_object('base',current_database(),'filaPrincipalCreada',EXISTS(SELECT 1 FROM agregado),'credencialHospitalConservada',true,'requiereReiniciarSoloPilotoHospital',true);
COMMIT;
`;
}
function establecerPropiedad(texto,clave,valor){
 const lineas=texto.split(/\r?\n/).filter(l=>{const i=l.search(/[=:]/);return i<0||l.slice(0,i).trim()!==clave;});
 return lineas.join('\n').replace(/\n*$/,'')+'\n'+clave+'='+propiedad(valor)+'\n';
}
function escribirAtomico(archivo,contenido){
 const temporal=archivo+'.nuevo-'+crypto.randomBytes(6).toString('hex');
 fs.writeFileSync(temporal,contenido,{flag:'wx',mode:0o600});
 fs.renameSync(temporal,archivo);
}
function migrarArchivosMotor(c,codigo){
 if(![IMAGEN_ANTERIOR,IMAGEN].includes(c.imagen))throw new Error('Imagen de origen no reconocida.');
 const r=c.directorio,respaldo=path.join(r,'respaldo-antes-3.18.4');
 if(!fs.existsSync(respaldo))fs.mkdirSync(respaldo,{mode:0o700});
 if(!fs.lstatSync(respaldo).isDirectory()||fs.lstatSync(respaldo).isSymbolicLink())throw new Error('Ruta de respaldo inválida.');
 const engine='engines/'+c.engine+'.properties';
 for(const nombre of ['piloto.json','control.js','symmetric-server.properties',engine]){
  const origen=path.join(r,nombre),destino=path.join(respaldo,nombre.replaceAll('/','__'));
  if(fs.lstatSync(origen).isSymbolicLink())throw new Error('No actualizar archivos que sean enlaces simbólicos.');
  if(!fs.existsSync(destino))fs.writeFileSync(destino,fs.readFileSync(origen),{flag:'wx',mode:0o600});
 }
 const propiedades=establecerPropiedad(fs.readFileSync(path.join(r,engine),'utf8'),'auto.insert.registration.svr.if.not.found','false');
 const servidor=establecerPropiedad(fs.readFileSync(path.join(r,'symmetric-server.properties'),'utf8'),'cluster.lock.enabled','false');
 escribirAtomico(path.join(r,engine),propiedades);
 escribirAtomico(path.join(r,'symmetric-server.properties'),servidor);
 escribirAtomico(path.join(r,'control.js'),codigo);
 const nuevo={...c,imagen:IMAGEN,versionMotor:VERSION_MOTOR,revisionControl:2};
 // El JSON es el marcador final: sólo se cambia tras respaldar y escribir todo.
 escribirAtomico(path.join(r,'piloto.json'),JSON.stringify(nuevo,null,2)+'\n');
 return nuevo;
}
function actualizarMotor(c){
 if(c.imagen===IMAGEN&&c.revisionControl===2)return{versionMotor:VERSION_MOTOR,revisionControl:2,yaActualizado:true,basePiloto:c.base,credencialesConservadas:true};
 const existentes=docker(c,['ps','-a','--filter','name=^/integra-sync-piloto$','--format','{{.ID}}']);
 if(existentes.stdout.trim())throw new Error('Existe un contenedor piloto. Detener y revisar su actualización antes de cambiar la imagen; no se eliminó nada.');
 if(c.imagen!==IMAGEN)docker(c,['pull',IMAGEN]);
 const nuevo=migrarArchivosMotor(c,fs.readFileSync(__filename));
 return{versionMotor:VERSION_MOTOR,revisionControl:2,basePiloto:nuevo.base,configuracionActualizada:true,credencialesConservadas:true,
  basesRecreadas:false,motorIniciado:false,pasoSiguiente:'Ejecutar crear-metadata, sin repetir preparar ni crear-db.'};
}
function controlar(modo,directorio,id){
 const c=leerConfiguracion(directorio),nombre='integra-sync-piloto';
 if(modo==='actualizar-motor')return actualizarMotor(c);
 if(modo==='reparar-recepcion')return consultarPiloto(c,sqlRepararRecepcion(c,crypto.randomBytes(24).toString('hex')));
 if(c.imagen!==IMAGEN&&!['detener','estado'].includes(modo))throw new Error('El piloto usa 3.18.1; ejecutar actualizar-motor con el kit corregido antes de continuar.');
 if(modo==='crear-db'){psqlAdmin(c,'01-crear-base.sql');psqlAdmin(c,'02-tabla-sintetica.sql',c.base);return{basePilotoCreada:c.base,tablaSintetica:true};}
 if(modo==='crear-metadata'){
  docker(c,['pull',c.imagen]);
  docker(c,['run','--rm',...dockerArgs(c),'--entrypoint','/opt/symmetric-ds/bin/symadmin',c.imagen,'--engine',c.engine,'create-sym-tables']);
  psqlAdmin(c,'03-configurar-motor.sql',c.base);
  return{metadataConfigurada:true,basePiloto:c.base,tablasAplicacionIncluidas:0};
 }
 if(modo==='iniciar'){
  docker(c,['run','-d','--name',nombre,'--label','integra.piloto=1','--label','integra.piloto.nodo='+c.nodo,'--label','integra.piloto.base='+c.base,'--restart','unless-stopped',...dockerArgs(c),'--entrypoint','/opt/symmetric-ds/bin/sym',c.imagen,'--container']);
  return{contenedorCreado:nombre,basePiloto:c.base,escucha:'127.0.0.1:'+PUERTO,requiereVerificarArranque:true};
 }
 if(modo==='detener'){comprobarContenedor(c,nombre);docker(c,['stop',nombre]);return{contenedorDetenido:nombre};}
 if(modo==='reanudar'){comprobarContenedor(c,nombre);docker(c,['start',nombre]);return{contenedorReanudado:nombre};}
 if(modo==='estado'){
  comprobarContenedor(c,nombre);
  const r=docker(c,['inspect','--format','{{.State.Status}}',nombre]);
  return{contenedor:nombre,estado:r.stdout.trim(),basePiloto:c.base,intervaloMilisegundos:300000};
 }
 if(['crear-prueba','editar-prueba','ver-pruebas'].includes(modo))return consultarPiloto(c,sqlPrueba(c,modo,id));
 throw new Error('Modo de control inválido.');
}
function main(args=process.argv.slice(2)){
 const[modo,a,b,c]=args;
 if(modo==='preflight')return console.log(JSON.stringify(preflight(a),null,2));
 if(modo==='preparar'&&a&&b&&c)return console.log(JSON.stringify(guardarPreparacion(a,b,c),null,2));
 if(['reparar-recepcion','actualizar-motor','crear-db','crear-metadata','iniciar','detener','reanudar','estado','crear-prueba','editar-prueba','ver-pruebas'].includes(modo)&&a)return console.log(JSON.stringify(controlar(modo,a,b),null,2));
 throw new Error('Uso: preflight principal|hospital; preparar principal|hospital secretos.json carpeta_nueva; actualizar-motor|crear-db|crear-metadata|iniciar|detener|reanudar|estado|crear-prueba|ver-pruebas carpeta_piloto; editar-prueba carpeta_piloto uuid');
}
if(require.main===module){try{main();}catch(e){console.error(e.code?'No se completó el paso ('+e.code+').':e.message);process.exitCode=1;}}
module.exports={propiedad,parametros,construir,IMAGEN,IMAGEN_ANTERIOR,VERSION_MOTOR,URL_PRINCIPAL,sqlPrueba,establecerPropiedad,migrarArchivosMotor,dockerArgs,sqlRepararRecepcion};
