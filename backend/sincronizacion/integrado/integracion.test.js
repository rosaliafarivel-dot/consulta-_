'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const V=require('./valores'),A=require('./almacen'),T=require('./transporte'),P=require('./aplicar');
const habilitado=process.env.INTEGRA_SYNC_INTEGRATION==='1';
(habilitado?describe:describe.skip)('replicación en dos bases nuevas y aisladas',()=>{
  const creadas=new Set(),clientes=[],dirs=[];let root,hospital,u,bin,Prisma,PrismaClient;
  const run=(exe,args,input)=>{const r=spawnSync(path.join(bin,exe+(process.platform==='win32'?'.exe':'')),args,{env:{...process.env,PGPASSWORD:decodeURIComponent(u.password),PGHOST:u.hostname,PGPORT:u.port||'5432',PGUSER:decodeURIComponent(u.username)},input,encoding:'utf8',timeout:120000,maxBuffer:1024*1024});if(r.error||r.status!==0)throw Error('FIXTURE_PG:'+exe+':'+(r.stderr?.match(/(?:ERROR|FATAL):[^\n]*/)?.[0]||r.error?.code||r.status));return r.stdout;};
  const sql=(db,s)=>run('psql',['-X','-qAt','-d',db,'-v','ON_ERROR_STOP=1'],s);
  beforeAll(async()=>{
    require('dotenv').config();u=new URL(process.env.DATABASE_URL);
    if(!['localhost','127.0.0.1','[::1]'].includes(u.hostname))throw Error('SOLO_LOCAL');
    bin=process.env.INTEGRA_PG_BIN||(process.platform==='win32'?'C:/Program Files/PostgreSQL/18/bin':'/usr/bin');
    ({Prisma,PrismaClient}=require('@prisma/client'));
    const nonce=crypto.randomBytes(5).toString('hex'),key=crypto.randomBytes(32);
    for(const nodo of ['principal','hospital']){
      const db='integra_revision_sedes_it_'+nonce+'_'+nodo;
      run('createdb',['-T','integra_revision_sedes_sync_20261119',db]);creadas.add(db);
      // Exclusivamente bases creadas por esta ejecución; nunca integra ni una copia preexistente.
      sql(db,`DO $$ BEGIN IF current_database()<>'${db}' THEN RAISE EXCEPTION 'DESTINO'; END IF; END $$;
        DROP SCHEMA IF EXISTS integra_sync_runtime CASCADE;
        DO $$ DECLARE lista text; BEGIN SELECT string_agg(format('public.%I',tablename),',') INTO lista FROM pg_tables WHERE schemaname='public' AND tablename<>'_prisma_migrations'; EXECUTE 'TRUNCATE TABLE '||lista||' CASCADE'; END $$;`);
      const url=new URL(u);url.pathname='/'+db;const p=new PrismaClient({datasources:{db:{url:url.toString()}}});clientes.push(p);
      const metas=V.especificaciones(Prisma,require('../../config/catalogos-globales-sede.json').modelos);
      const E=require('./esquema-empresa'),em=metas.get('Empresa'),campos=E.info(em).campos.filter(f=>!E.columnas.has(f.columna));
      if(!campos.some(f=>f.campo==='numeroPatronal'))campos.splice(campos.findIndex(f=>f.campo==='nit')+1,0,{campo:'numeroPatronal',columna:'mpr_numero_patronal',tipo:'String',requerido:false});
      const empresaObjetivo=E.objetivo(E.firmar({...E.info(em),campos}));
      const empresaAnterior=E.firmar({...E.info(em),campos:nodo==='hospital'?campos.filter(f=>f.campo!=='numeroPatronal'):campos});Object.assign(em,empresaAnterior);
      if(nodo==='principal')sql(db,'ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS mpr_numero_patronal text');
      const base=fs.mkdtempSync(path.join(os.tmpdir(),'integra-sync-it-'));dirs.push(base);
      const c={nodo,p,Prisma,PrismaClient,metas,key,hospital:nodo==='principal'?18:16,home:base,backend:base,cache:path.join(base,'cache'),reglas:require('./referencias').reglas(metas),req:require};fs.mkdirSync(c.cache);fs.mkdirSync(path.join(base,'uploads'));
      fs.mkdirSync(path.join(base,'integra-conciliacion'));fs.mkdirSync(path.join(base,'integra-union-real-20261120204048_2a5bc1'));
      const anterior=require('./identidades-anteriores'),cuerpo={formato:1,etapa:'REQUIERE_VERIFICACION_EN_MERCURY',huellaClave:V.sha(key),identidades:[]};
      const plan={cuerpo,firma:anterior.firmar(key,cuerpo)};
      const confirmadoCuerpo={formato:1,etapa:'VERIFICADO_EN_MERCURY',huellaClave:V.sha(key),huellaPlanOriginal:V.sha(V.canon(plan)),identidades:[]};
      fs.writeFileSync(path.join(base,'integra-conciliacion/clave-conciliacion.bin'),key);
      for(const dir of ['integra-conciliacion','integra-union-real-20261120204048_2a5bc1'])fs.writeFileSync(path.join(base,dir,'plan-identidades-operativas-v1.json'),V.canon(plan));
      fs.writeFileSync(path.join(base,'integra-conciliacion/identidades-confirmadas-mercury-v1.json'),V.canon({cuerpo:confirmadoCuerpo,firma:anterior.firmar(key,confirmadoCuerpo)}));
      await p.establecimiento.create({data:{id:c.hospital,nombre:'Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.',tipo:'hospital',departamento:'La Paz',ciudad:'La Paz',direccion:'SINTETICO',telefono:'0',nivel:'2',enteGestor:'Caja de Salud de Caminos y R.A.'}});
      // Secuencias adelantadas únicamente en el fixture nuevo.
      sql(db,"SELECT setval(pg_get_serial_sequence('establecimientos','stb_id'),100,true)");
      const captura=require('./captura-anterior').generarSql(nodo,[...metas.values()].filter(m=>!m.referencia),db);
      sql(db,captura);if(nodo==='hospital')sql(db,'UPDATE integra_sync_runtime.configuracion SET hospital_sede_local=16');
      for(const script of [require('./transporte-anterior').sqlPreparar(decodeURIComponent(u.username),nodo),A.sqlInstalar(decodeURIComponent(u.username),nodo)])sql(db,script.replace("current_database()<>'integra'",`current_database()<>'${db}'`));
      if(nodo==='hospital')await p.$executeRawUnsafe("INSERT INTO public.empresas(mpr_razon_social,mpr_nit,mpr_tipo_empleador,mpr_direccion,mpr_telefono,mpr_sector,mpr_estado,mpr_fecha_afiliacion) VALUES('EMPRESA SINTETICA','NIT-SINTETICO','PRIVADO','TEST','0','TEST','alta','2026-01-01'::date)");
      // Simula la migración oficial antes de actualizar la captura antigua.
      sql(db,'ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS mpr_numero_patronal text');
      const empresaNueva=empresaObjetivo;sql(db,E.sql(empresaNueva,empresaAnterior,db));
      Object.assign(em,empresaNueva);em.campos=em.campos.map(f=>({...f,lista:false}));
      sql(db,'UPDATE integra_sync_runtime.v3_control SET activo=true,migrado=true,confirmado=true');
      c.modelos=new Map([...metas.values()].filter(m=>!m.referencia).map(m=>[m.modelo,{tabla:m.tabla}]));
      if(nodo==='principal')root=c;else hospital=c;
    }
    await A.guardarAlias(root.p,'hospital',root.metas.get('Establecimiento'),'{"stb_id":16}','{"stb_id":18}','CONFIRMADO',false);
    await A.guardarAlias(hospital.p,'principal',hospital.metas.get('Establecimiento'),'{"stb_id":18}','{"stb_id":16}','CONFIRMADO',false);
  },180000);
  afterAll(async()=>{
    for(const p of clientes)await p.$disconnect();
    for(const db of creadas)run('dropdb',[db]);
    for(const d of dirs){const resolved=path.resolve(d);if(path.dirname(resolved)!==path.resolve(os.tmpdir())||!path.basename(resolved).startsWith('integra-sync-it-'))throw Error('LIMPIEZA_INVALIDA');fs.rmSync(resolved,{recursive:true});}
  },120000);
  const persona=(c,doc)=>({establecimientoId:c.hospital,tipoDocumento:'CI',numeroDocumento:doc,nombres:'SINTETICO '+doc,primerApellido:'PRUEBA',fechaNacimiento:new Date('2000-01-01Z'),sexo:'M'});
  async function pasar(desde,hasta){const b=await T.saliente(desde);await T.guardar(hasta,b);await T.acuses(desde,b.eventos.map(e=>e.evento_id));return b;}
  async function mapas(desde,hasta){const ns=await desde.p.$queryRawUnsafe('SELECT id,cuerpo FROM integra_sync_runtime.v3_notificaciones WHERE NOT confirmada');
    // Las notificaciones son comprobadas con la prueba del marco emitido por el receptor.
    const recibidas=await T.aceptarAlias(hasta,ns);await T.confirmarAlias(desde,recibidas);
  }
  test('la regularización sólo asigna registros sin sede; auditoría conserva NULL',async()=>{
    const i=await root.p.indicadorAsuss.create({data:{nombre:'SINTETICO',valor:1,meta:2,unidad:'n',tendencia:'igual',categoria:'TEST',descripcion:'TEST',cumple:false}});
    const e=await root.p.eventoTrazabilidad.create({data:{fecha:new Date('2026-01-01Z'),hora:'10:00',usuario:'TEST',tipo:'TEST',accion:'TEST',modulo:'TEST',detalle:'SINTETICO',ip:'127.0.0.1'}});
    await root.p.$executeRawUnsafe('UPDATE integra_sync_runtime.v3_control SET migrado=false');
    const r=await require('./migraciones').preparar(root);expect(r.sedesRegularizadas).toBe(1);
    const local=await root.p.indicadorAsuss.findUnique({where:{id:i.id}});expect(local.sedeId).not.toBeNull();expect(local.sedeId).not.toBe(18);
    expect((await root.p.eventoTrazabilidad.findUnique({where:{id:e.id}})).sedeId).toBeNull();
  },60000);
  test('IDs coincidentes no fusionan personas distintas; alta llega sin bucle',async()=>{
    const rp=await root.p.persona.create({data:persona(root,'ROOT-FIXTURE')});
    const hp=await hospital.p.persona.create({data:persona(hospital,'HOSPITAL-FIXTURE')});expect(rp.id).toBe(hp.id);
    await A.publicarBase(root);await A.publicarBase(hospital);
    for(let i=0;i<4;i++){await pasar(hospital,root);await P.aplicarPendientes(root,5000);await mapas(root,hospital);await pasar(root,hospital);await P.aplicarPendientes(hospital,5000);await mapas(hospital,root);}
    expect(await root.p.persona.count()).toBe(2);expect(await hospital.p.persona.count()).toBe(2);
    const local=await root.p.persona.findFirst({where:{numeroDocumento:'HOSPITAL-FIXTURE'}});expect(local.id).not.toBe(hp.id);expect(local.establecimientoId).toBe(18);
    const [s]=await root.p.$queryRawUnsafe("SELECT count(*)::int AS n FROM integra_sync_runtime.eventos WHERE origen='principal' AND operacion='INSERT' AND despues->>'per_numero_documento'='HOSPITAL-FIXTURE'");expect(s.n).toBe(0);
    expect(await root.p.empresa.count()).toBe(1);
    const [versiones]=await hospital.p.$queryRawUnsafe("SELECT count(DISTINCT huella_modelo)::int AS n FROM integra_sync_runtime.eventos WHERE modelo='Empresa'");expect(versiones.n).toBe(2);
  },60000);
  test('modificaciones bidireccionales y reintentos no duplican ni pierden campos',async()=>{
    const h=await hospital.p.persona.findFirst({where:{numeroDocumento:'HOSPITAL-FIXTURE'}}),r=await root.p.persona.findFirst({where:{numeroDocumento:'HOSPITAL-FIXTURE'}});
    await hospital.p.persona.update({where:{id:h.id},data:{telefono:'111'}});
    const paquete=await pasar(hospital,root);await T.guardar(root,paquete);await P.aplicarPendientes(root,5000);
    expect((await root.p.persona.findUnique({where:{id:r.id}})).telefono).toBe('111');
    await root.p.persona.update({where:{id:r.id},data:{direccion:'ACTUALIZADO PRINCIPAL'}});
    await pasar(root,hospital);await P.aplicarPendientes(hospital,5000);
    expect((await hospital.p.persona.findUnique({where:{id:h.id}})).direccion).toBe('ACTUALIZADO PRINCIPAL');
    expect(await root.p.persona.count()).toBe(2);
  },60000);
  test('los campos nuevos de empresa se actualizan en ambos sentidos tras ampliar la captura',async()=>{
    await hospital.p.$executeRawUnsafe("UPDATE public.empresas SET mpr_correo_oficial='hospital@fixture.invalid',mpr_empleado_contacto='CONTACTO SINTETICO' WHERE mpr_nit='NIT-SINTETICO'");
    await pasar(hospital,root);await P.aplicarPendientes(root,5000);
    const[r]=await root.p.$queryRawUnsafe("SELECT mpr_correo_oficial AS correo,mpr_empleado_contacto AS contacto FROM public.empresas WHERE mpr_nit='NIT-SINTETICO'");
    expect(r).toEqual({correo:'hospital@fixture.invalid',contacto:'CONTACTO SINTETICO'});
    await root.p.$executeRawUnsafe("UPDATE public.empresas SET mpr_celular_oficial='70000000',mpr_regional_patronal='TEST' WHERE mpr_nit='NIT-SINTETICO'");
    await pasar(root,hospital);await P.aplicarPendientes(hospital,5000);
    const[h]=await hospital.p.$queryRawUnsafe("SELECT mpr_celular_oficial AS celular,mpr_regional_patronal AS regional,mpr_correo_oficial AS correo FROM public.empresas WHERE mpr_nit='NIT-SINTETICO'");
    expect(h).toEqual({celular:'70000000',regional:'TEST',correo:'hospital@fixture.invalid'});
  },60000);
  test('ediciones concurrentes del mismo campo conservan las dos versiones',async()=>{
    const h=await hospital.p.persona.findFirst({where:{numeroDocumento:'HOSPITAL-FIXTURE'}}),r=await root.p.persona.findFirst({where:{numeroDocumento:'HOSPITAL-FIXTURE'}});
    await hospital.p.persona.update({where:{id:h.id},data:{telefono:'222'}});await root.p.persona.update({where:{id:r.id},data:{telefono:'333'}});
    await pasar(hospital,root);await P.aplicarPendientes(root,5000);
    expect((await root.p.persona.findUnique({where:{id:r.id}})).telefono).toBe('333');
    const [n]=await root.p.$queryRawUnsafe("SELECT count(*)::int AS n FROM integra_sync_runtime.v3_conflictos WHERE codigo='CONFLICTO_DE_EDICION' AND version_local IS NOT NULL");expect(n.n).toBeGreaterThan(0);
  },60000);
  test('diferencias de sucursal no cambian la ubicación y bloquean dependencias ambiguas',async()=>{
    const sede=await root.p.establecimiento.create({data:{nombre:'Regional Tarija - Caja de Salud de Caminos y R.A.',tipo:'regional',departamento:'Tarija',ciudad:'Tarija',direccion:'SINTETICO',telefono:'0',nivel:'1',enteGestor:'Caja de Salud de Caminos y R.A.'}});
    const r=await root.p.persona.create({data:{...persona(root,'SEDE-DIFERENTE'),establecimientoId:sede.id}});
    await hospital.p.persona.create({data:persona(hospital,'SEDE-DIFERENTE')});
    await pasar(hospital,root);await P.aplicarPendientes(root,5000);
    expect((await root.p.persona.findUnique({where:{id:r.id}})).establecimientoId).toBe(sede.id);
    const [n]=await root.p.$queryRawUnsafe("SELECT count(*)::int AS n FROM integra_sync_runtime.v3_entradas WHERE codigo='CLAVE_UNICA_EN_OTRA_SEDE'");expect(n.n).toBeGreaterThan(0);
  },60000);
  test('una transacción incompleta no se aplica parcialmente',async()=>{
    await hospital.p.$transaction(async tx=>{
      await tx.persona.create({data:persona(hospital,'TRANSACCION-A')});await tx.persona.create({data:persona(hospital,'TRANSACCION-B')});
    });
    const b=await T.saliente(hospital);const es=b.eventos.filter(e=>e.despues?.per_numero_documento?.json.includes('TRANSACCION-'));
    expect(es.length).toBe(2);const solo={...b,eventos:[es[0]],transacciones:b.transacciones.filter(t=>t.transaccion===es[0].transaccion)};
    await T.guardar(root,solo);await P.aplicarPendientes(root,5000);
    expect(await root.p.persona.count({where:{numeroDocumento:{startsWith:'TRANSACCION-'}}})).toBe(0);
    await T.guardar(root,{...solo,eventos:[es[1]]});await T.acuses(hospital,es.map(e=>e.evento_id));await P.aplicarPendientes(root,5000);
    expect(await root.p.persona.count({where:{numeroDocumento:{startsWith:'TRANSACCION-'}}})).toBe(2);
  },60000);
  test('adjuntos se transfieren por bloques y conservan su vínculo traducido',async()=>{
    await root.p.persona.create({data:persona(root,'OTRA-ARCHIVO')});
    const F=require('./archivos'),p=await hospital.p.persona.create({data:persona(hospital,'ARCHIVO-PERSONA')});
    const contenido=crypto.randomBytes(700000);fs.writeFileSync(path.join(hospital.backend,'uploads/fixture.pdf'),contenido);
    const adj=await hospital.p.archivoAdjunto.create({data:{sedeId:16,entidadTipo:'persona',entidadId:p.id,nombre:'fixture.pdf',ruta:'fixture.pdf',mime:'application/pdf',tamano:contenido.length}});
    await pasar(hospital,root);await P.aplicarPendientes(root,5000);
    expect(await root.p.archivoAdjunto.count()).toBe(0);
    for(let i=0;i<4;i++){const pedidos=await F.solicitudes(root);const bloques=await F.bloques(hospital,pedidos);await F.recibirBloques(root,bloques);await F.recibirBloques(root,bloques);}
    await P.aplicarPendientes(root,5000);const nuevo=await root.p.archivoAdjunto.findFirst({where:{nombre:'fixture.pdf'}});
    expect(nuevo).not.toBeNull();expect(nuevo.entidadId).toBe((await root.p.persona.findFirst({where:{numeroDocumento:'ARCHIVO-PERSONA'}})).id);expect(nuevo.sedeId).toBe(18);
    expect(fs.readFileSync(path.join(root.backend,'uploads',nuevo.ruta))).toEqual(contenido);
    const original=await A.leer(hospital.p,hospital.metas.get('ArchivoAdjunto'),'{"adj_id":'+adj.id+'}');original.adj_ruta=V.celda('../fuera');
    await expect(F.prepararFila(hospital,hospital.p,hospital.metas.get('ArchivoAdjunto'),original,'INSERT')).rejects.toMatchObject({codigo:'RUTA_FUERA_DE_UPLOADS'});
  },60000);
  test('autor clínico importado no obtiene cuenta habilitada ni permisos',async()=>{
    const rol=await hospital.p.rol.create({data:{nombre:'TEST INACTIVO',codigo:'FIXTURE',estado:'inactivo'}});
    const user=await hospital.p.usuario.create({data:{usuario:'autor-fixture',email:'autor@fixture.invalid',nombre:'AUTOR',apellido:'EXTERNO',rolId:rol.id,estado:'inactivo',passwordHash:'sin-acceso'}});
    const p=await hospital.p.persona.findFirst({where:{numeroDocumento:'ARCHIVO-PERSONA'}});
    await hospital.p.notaEnfermeria.create({data:{sedeId:16,personaId:p.id,usuarioId:user.id,contenido:'NOTA SINTETICA'}});
    await pasar(hospital,root);await P.aplicarPendientes(root,5000);
    const nota=await root.p.notaEnfermeria.findFirst({where:{contenido:'NOTA SINTETICA'}});expect(nota).not.toBeNull();
    const actor=await root.p.usuario.findUnique({where:{id:nota.usuarioId},include:{rol:true}});expect(actor.estado).toBe('inactivo');expect(actor.rol.estado).toBe('inactivo');
    expect(await root.p.moduloRol.count({where:{rolId:actor.rolId}})).toBe(0);expect(await root.p.menuRol.count({where:{rolId:actor.rolId}})).toBe(0);
  },60000);
  test('un conflicto revierte todas las filas de su transacción',async()=>{
    const hA=await hospital.p.persona.findFirst({where:{numeroDocumento:'TRANSACCION-A'}}),hB=await hospital.p.persona.findFirst({where:{numeroDocumento:'TRANSACCION-B'}});
    const rA=await root.p.persona.findFirst({where:{numeroDocumento:'TRANSACCION-A'}}),rB=await root.p.persona.findFirst({where:{numeroDocumento:'TRANSACCION-B'}});
    await root.p.persona.update({where:{id:rB.id},data:{telefono:'LOCAL'}});
    await hospital.p.$transaction([hospital.p.persona.update({where:{id:hA.id},data:{telefono:'REMOTO-A'}}),hospital.p.persona.update({where:{id:hB.id},data:{telefono:'REMOTO-B'}})]);
    await pasar(hospital,root);await P.aplicarPendientes(root,5000);
    expect((await root.p.persona.findUnique({where:{id:rA.id}})).telefono).toBeNull();expect((await root.p.persona.findUnique({where:{id:rB.id}})).telefono).toBe('LOCAL');
  },60000);
  test('borrar en el hospital no elimina dependencias creadas en principal',async()=>{
    const h=await hospital.p.persona.create({data:persona(hospital,'BORRADO-CON-HIJO')});await pasar(hospital,root);await P.aplicarPendientes(root,5000);
    const r=await root.p.persona.findFirst({where:{numeroDocumento:'BORRADO-CON-HIJO'}});expect(r).not.toBeNull();
    await root.p.notaEnfermeria.create({data:{sedeId:18,personaId:r.id,contenido:'CONSERVAR HIJO LOCAL'}});
    await hospital.p.persona.delete({where:{id:h.id}});await pasar(hospital,root);await P.aplicarPendientes(root,5000);
    expect(await root.p.persona.findUnique({where:{id:r.id}})).not.toBeNull();expect(await root.p.notaEnfermeria.count({where:{personaId:r.id}})).toBe(1);
    const [n]=await root.p.$queryRawUnsafe("SELECT count(*)::int AS n FROM integra_sync_runtime.v3_entradas WHERE codigo='BORRADO_TIENE_DEPENDENCIAS'");expect(n.n).toBeGreaterThan(0);
  },60000);
  test('el receptor HTTP exige firma y rechaza reutilizar la misma petición',async()=>{
    const legado=require('./transporte-anterior'),srv=require('node:http').createServer(T.servidor(root));await new Promise(r=>srv.listen(0,'127.0.0.1',r));
    try{
      const url='http://127.0.0.1:'+srv.address().port+'/v3/intercambio',salida=await T.saliente(hospital),body=V.canon(salida);
      expect((await fetch(url,{method:'POST',body})).status).toBe(401);
      const ts=String(Date.now()),nonce=crypto.randomBytes(16).toString('hex'),headers={'content-type':'application/json','x-integra-tiempo':ts,'x-integra-nonce':nonce,'x-integra-firma':legado.firma(hospital.key,'hospital-integrado-v3',ts,nonce,Buffer.from(body))};
      const r=await fetch(url,{method:'POST',body,headers}),raw=Buffer.from(await r.text());expect(r.status).toBe(200);
      expect(legado.verificarFirma(hospital.key,'principal-integrado-v3',ts,nonce,raw,r.headers.get('x-integra-firma'))).toBe(true);
      expect((await fetch(url,{method:'POST',body,headers})).status).toBe(400);
    }finally{await new Promise(r=>srv.close(r));}
  },60000);
  test('un archivo faltante no bloquea otras altas y se reintenta al restaurarlo',async()=>{
    const personaLocal=await hospital.p.persona.findFirst({where:{numeroDocumento:'ARCHIVO-PERSONA'}});
    const a=await hospital.p.archivoAdjunto.create({data:{sedeId:16,entidadTipo:'persona',entidadId:personaLocal.id,nombre:'restaurable.pdf',ruta:'restaurable.pdf',mime:'application/pdf',tamano:2}});
    await hospital.p.persona.create({data:persona(hospital,'INDEPENDIENTE-ARCHIVO')});
    const primero=await T.saliente(hospital);
    expect(primero.eventos.some(e=>e.despues?.per_numero_documento?.json.includes('INDEPENDIENTE-ARCHIVO'))).toBe(true);
    const [fallo]=await hospital.p.$queryRawUnsafe("SELECT count(*)::int AS n FROM integra_sync_runtime.v3_fallos_salida WHERE codigo='ARCHIVO_LOCAL_NO_DISPONIBLE'");expect(fallo.n).toBe(1);
    fs.writeFileSync(path.join(hospital.backend,'uploads/restaurable.pdf'),'OK');hospital.ultimaRevisionArchivos=0;
    const segundo=await T.saliente(hospital);expect(segundo.eventos.some(e=>e.modelo==='ArchivoAdjunto'&&e.clave==='{\"adj_id\":'+a.id+'}')).toBe(true);
    const [restante]=await hospital.p.$queryRawUnsafe('SELECT count(*)::int AS n FROM integra_sync_runtime.v3_fallos_salida');expect(restante.n).toBe(0);
  },60000);
  test('reintenta cierres antes bloqueados por referencias JSON y conserva la copia',async()=>{
    const actor=await hospital.p.usuario.findFirst({where:{usuario:'autor-fixture'}});
    const detalle={filas:[{id:7,pacienteId:123456,tipoCama:'Internación'},{id:8,camaUtiId:8,tipoCama:'UTI'}],totalPacientes:1,cierres:[]};
    const cierre=await hospital.p.cierreCensoEnfermeria.create({data:{sedeId:16,fecha:new Date('2026-01-02Z'),usuarioId:actor.id,detalle}});
    const [ev]=await hospital.p.$queryRawUnsafe("SELECT evento_id::text AS id FROM integra_sync_runtime.eventos WHERE modelo='CierreCensoEnfermeria' AND clave=$1::jsonb",JSON.stringify({cce_id:cierre.id}));
    await hospital.p.$executeRawUnsafe("INSERT INTO integra_sync_runtime.v3_fallos_salida(evento_id,codigo) VALUES($1::uuid,'REFERENCIA_JSON_AMBIGUA')",ev.id);
    hospital.ultimaRevisionArchivos=0;await pasar(hospital,root);await P.aplicarPendientes(root,5000);
    const recibido=await root.p.cierreCensoEnfermeria.findFirst({where:{fecha:new Date('2026-01-02Z')}});expect(recibido).not.toBeNull();expect(recibido.detalle).toEqual(detalle);
    const[f]=await hospital.p.$queryRawUnsafe('SELECT count(*)::int AS n FROM integra_sync_runtime.v3_fallos_salida WHERE evento_id=$1::uuid',ev.id);expect(f.n).toBe(0);
  },60000);
});
