const{propiedad,parametros,construir,IMAGEN,URL_PRINCIPAL,sqlPrueba}=require('./preparar-piloto-symmetricds');
const entrada=nodo=>({nodo,conexion:'postgresql://usuario_api:CLAVE_API@localhost:5432/integra?schema=public',uid:1000,gid:1000,
 directorio:'/home/kdu/integra-sync-piloto',secretos:{formato:1,tipo:'piloto_symmetricds',hospitalNodePassword:'a'.repeat(48)},passwordDb:'b'.repeat(64),passwordPrincipal:'c'.repeat(48)});
test('separa completamente bases, roles y contraseñas del API',()=>{
 for(const nodo of ['principal','hospital']){
  const r=construir(entrada(nodo)),todo=JSON.stringify(r);
  expect(r.config.base).toBe('integra_revision_sedes_motor_'+nodo);expect(r.config.rol).toBe('integra_sync_piloto_'+nodo);
  expect(todo).not.toContain('CLAVE_API');expect(todo).not.toContain('usuario_api');
  expect(r.bootstrap).toContain('NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS');
  expect(r.bootstrap).not.toContain('DROP');expect(r.tabla).toContain('sede_id=18');
 }
});
test('el transporte expone sólo loopback y únicamente el hospital inicia push y pull',()=>{
 const a=construir(entrada('principal')),b=construir(entrada('hospital'));
 expect(a.servidor).toContain('host.bind.name=127.0.0.1');expect(a.servidor).toContain('jmx.http.enable=false');
 expect(a.engine).toContain('start.push.job=false');expect(a.engine).toContain('start.pull.job=false');
 expect(b.engine).toContain('start.push.job=true');expect(b.engine).toContain('start.pull.job=true');
 expect(a.configuracion).toContain("('principal','hospital','W',0,0,0)");expect(a.configuracion).toContain("('hospital','principal','P',0,0,0)");
 expect(URL_PRINCIPAL.startsWith('https://integra.csc.tecnologia.bo/')).toBe(true);
});
test('registros, cargas, SQL y configuración remota no se aceptan automáticamente',()=>{
 const r=construir(entrada('principal'));
 for(const parametro of ['auto.registration','auto.reload','auto.reload.reverse','initial.load.create.first','initial.load.delete.first','auto.sync.configuration'])expect(r.engine).toContain(parametro+'=false');
 expect(r.configuracion).toContain("'USE_OLD_DATA','MANUAL'");
 expect(r.configuracion).toContain("'public','integra_sync_piloto','piloto'");
 expect(r.engine).toContain('job.push.period.time.ms=300000');expect(r.engine).toContain('job.pull.period.time.ms=300000');
 expect(r.configuracion).not.toMatch(/INSERT INTO (personas|rrhh_empleados|activos_fijos)/);
 expect(IMAGEN).toMatch(/^jumpmind\/symmetricds@sha256:[a-f0-9]{64}$/);
});
test('no comparte la contraseña privada del nodo principal con el hospital',()=>{
 expect(construir(entrada('hospital')).configuracion).not.toContain('c'.repeat(48));
 expect(construir(entrada('hospital')).configuracion).toContain('a'.repeat(48));
 expect(construir(entrada('principal')).configuracion).toContain('c'.repeat(48));
 expect(construir(entrada('hospital')).configuracion).toMatch(/VALUES \('000','[a-f0-9]{48}',0,CURRENT_TIMESTAMP/);
});

test('repara sólo la referencia de seguridad ausente en el piloto hospital sin sobrescribir credenciales',()=>{
 const {sqlRepararRecepcion}=require('./preparar-piloto-symmetricds');
 const c=construir(entrada('hospital')).config,sql=sqlRepararRecepcion(c,'d'.repeat(48));
 expect(sql).toContain("WHERE node_id='018'");
 expect(sql).toContain('current_database() <>');expect(sql).toContain("data_event_action='W'");
 expect(sql).toContain('ON CONFLICT (node_id) DO NOTHING');
 expect(sql).not.toMatch(/UPDATE |DELETE |DROP |TRUNCATE /);
 expect(sql).not.toContain('a'.repeat(48));
 expect(()=>sqlRepararRecepcion({...c,base:'integra'},'d'.repeat(48))).toThrow();
 expect(()=>sqlRepararRecepcion({...c,nodo:'principal'},'d'.repeat(48))).toThrow();
});
test('rechaza nodos, secretos, privilegios o conexiones fuera del diseño',()=>{
 expect(()=>parametros('windows')).toThrow();
 for(const cambio of [{nodo:'desarrollo'},{uid:0},{conexion:'postgresql://u:p@produccion/integra'},{secretos:{}},{passwordDb:'x'}])expect(()=>construir({...entrada('hospital'),...cambio})).toThrow();
});
test('escapa valores de propiedades Java sin transformar credenciales en nuevas líneas',()=>{
 expect(propiedad('a\nb\\c= ñ')).toBe('a\\nb\\\\c\\=\\ \\u00f1');
});
test('las pruebas sólo escriben valores sintéticos y rechazan IDs que no sean UUID',()=>{
 const c=construir(entrada('hospital')).config;
 expect(sqlPrueba(c,'crear-prueba')).toContain('PRUEBA desde hospital');
 expect(sqlPrueba(c,'crear-prueba')).toContain("FROM pg_trigger WHERE tgrelid='public.integra_sync_piloto'");
 expect(()=>sqlPrueba(c,'editar-prueba',"1'; DROP TABLE personas;--")).toThrow();
 expect(sqlPrueba(c,'editar-prueba','b4e5a581-a0ad-4bbb-8029-35c9be381f84')).toContain('PRUEBA editada desde hospital');
 expect(sqlPrueba(c,'ver-pruebas')).toContain('BEGIN TRANSACTION READ ONLY');
});

test('la actualización conserva credenciales, SQL y respaldo original al repetirse',()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const {migrarArchivosMotor,IMAGEN_ANTERIOR,VERSION_MOTOR,dockerArgs}=require('./preparar-piloto-symmetricds');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'integra-piloto-test-'));
 try{
  const c={...construir(entrada('principal')).config,directorio:dir,imagen:IMAGEN_ANTERIOR};
  delete c.versionMotor;
  fs.mkdirSync(path.join(dir,'engines'));
  fs.mkdirSync(path.join(dir,'security'));
  fs.writeFileSync(path.join(dir,'piloto.json'),JSON.stringify(c));
  fs.writeFileSync(path.join(dir,'control.js'),'control anterior');
  fs.writeFileSync(path.join(dir,'symmetric-server.properties'),'cluster.lock.enabled=true\n');
  const engine=path.join(dir,'engines',c.engine+'.properties');
  fs.writeFileSync(engine,'db.password=clave_conservada\nauto.insert.registration.svr.if.not.found=true\n');
  fs.writeFileSync(path.join(dir,'03-configurar-motor.sql'),'SQL conservado');
  const nuevo=migrarArchivosMotor(c,'control nuevo');
  expect(nuevo).toEqual({...c,imagen:IMAGEN,versionMotor:VERSION_MOTOR,revisionControl:2});
  const args=dockerArgs(nuevo),instancia=path.join(dir,'security','instance.uuid');
  const id=fs.readFileSync(instancia,'utf8');
  expect(args).toContain('type=bind,src='+instancia+',dst=/opt/symmetric-ds/conf/instance.uuid');
  expect(args).toContain('--read-only');expect(args).toContain('--user');
  dockerArgs(nuevo);expect(fs.readFileSync(instancia,'utf8')).toBe(id);
  expect(fs.readFileSync(engine,'utf8')).toContain('db.password=clave_conservada');
  expect(fs.readFileSync(engine,'utf8')).toContain('auto.insert.registration.svr.if.not.found=false');
  expect(fs.readFileSync(path.join(dir,'03-configurar-motor.sql'),'utf8')).toBe('SQL conservado');
  migrarArchivosMotor(nuevo,'control nuevo');
  expect(fs.readFileSync(engine,'utf8').match(/auto.insert.registration.svr.if.not.found=/g)).toHaveLength(1);
  const respaldo=JSON.parse(fs.readFileSync(path.join(dir,'respaldo-antes-3.18.4','piloto.json'),'utf8'));
  expect(respaldo).toEqual(c);
  expect(()=>migrarArchivosMotor({...c,imagen:'otra'},'')).toThrow('Imagen de origen no reconocida');
 }finally{
  const destino=path.resolve(dir),raiz=path.resolve(os.tmpdir())+path.sep;
  if(!destino.startsWith(raiz)||!path.basename(destino).startsWith('integra-piloto-test-'))throw new Error('Ruta temporal inesperada');
  fs.rmSync(destino,{recursive:true});
 }
});
