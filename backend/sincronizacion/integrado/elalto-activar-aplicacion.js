'use strict';
const fs=require('node:fs'),path=require('node:path');
const V=require('./valores'),M=require('./main');

// The operator confirmed all 59 pre-existing accounts are to remain active.
// This routine provisions only the new local database. The application has
// to be stopped before the local .env is switched.
function pendientesConocidos(estado){
  if(!estado?.servicioConfigurado||!estado.cambiosAutomaticos||!estado.cargaInicialPublicada||!estado.identidadesConfirmadas||
    estado.archivos?.pendientes!=='0'||estado.semillas?.pendientes!=='0'||estado.semillas?.rechazadas!=='0'||
    !Array.isArray(estado.entradas)||estado.entradas.some(e=>!['APLICADO','CUBIERTO_POR_BASE'].includes(e.estado))||
    !Array.isArray(estado.fallosDeSalida))return null;
  const limites=new Map([['ActivoAsignacion',299],['Reserva',1]]);
  let total=0;
  for(const f of estado.fallosDeSalida){
    if(f.codigo!=='REFERENCIA_FUERA_DEL_HOSPITAL'||!limites.has(f.modelo)||
       !/^\d+$/.test(f.cantidad))return null;
    const n=Number(f.cantidad);
    if(!Number.isSafeInteger(n)||n<1||n>limites.get(f.modelo))return null;
    limites.set(f.modelo,limites.get(f.modelo)-n);total+=n;
  }
  // All *remaining* undelivered rows must be among the previously reviewed
  // blockers. A new message, another conflict or an unverified identity
  // still prevents switching the local application.
  if(total===0||String(total)!==estado.salientesPendientes)return null;
  return {total,porModelo:estado.fallosDeSalida};
}
async function activar(c,release,cmd,dir,aceptarPendientes=false){
  const timer='integra-sync-elalto-intercambio.timer';
  const servicio='integra-sync-elalto-intercambio.service';
  const unit=fs.readFileSync('/etc/systemd/system/'+servicio,'utf8');
  if(!unit.includes(path.join(release,'main.js')))V.parar('ACTUALIZAR_MOTOR_ANTES_DE_ACTIVAR');
  const envFile=path.join(c.backend,'.env');
  if(fs.lstatSync(envFile).isSymbolicLink())V.parar('ENV_NO_REGULAR');
  const anterior=fs.readFileSync(envFile,'utf8'),env=c.req('dotenv').parse(anterior);
  const u=new URL(env.DATABASE_URL);
  if(!['postgresql:','postgres:'].includes(u.protocol)||!['localhost','127.0.0.1','[::1]'].includes(u.hostname)||
     !['/integra','/integra_elalto_preparada'].includes(u.pathname)||u.username!=='integra'||(u.port&&u.port!=='5432')||
     (u.searchParams.has('schema')&&u.searchParams.get('schema')!=='public')||
     (u.searchParams.has('host')&&u.searchParams.get('host')!=='/var/run/postgresql'))V.parar('BASE_LOCAL_NO_AUTORIZADA');
  const puerto=Number(env.PORT||3011);
  if(!Number.isInteger(puerto)||puerto<1||puerto>65535)V.parar('PUERTO_INVALIDO');
  if(cmd('ss',['-H','-ltn','sport = :'+puerto]).trim())V.parar('DETENER_BACKEND_ANTES_DE_CAMBIAR_BASE');

  const consultar=(base,sql)=>cmd('sudo',['-n','-u','postgres','psql','-h','/var/run/postgresql','-p','5432',
    '-d',base,'-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=sqlstate'],{input:sql}).trim();
  const leer=(base,sql)=>JSON.parse(consultar(base,'BEGIN READ ONLY;\n'+sql+'\nROLLBACK;'));
  const origen='integra',destino='integra_elalto_preparada';
  const sqlUsuarios=`SELECT COALESCE(jsonb_agg(jsonb_build_object('id',srs_id,'cuenta',srs_usuario,'rol',srs_rol_id)
      ORDER BY srs_id),'[]'::jsonb) FROM public.usuarios WHERE srs_estado='activo';`;
  const sqlOrigen=`SELECT COALESCE(jsonb_agg(jsonb_build_object('usuario',a.ual_usuario_id,'almacen',a.ual_almacen_id,'nombre',w.alm_nombre)),'[]'::jsonb)
    FROM public.iin_usuario_almacenes a LEFT JOIN public.iin_almacenes w ON w.alm_id=a.ual_almacen_id;`;
  const copia=consultar(origen,`SELECT count(*) FROM integra_sync_elalto.eventos
    WHERE modelo NOT IN ('EventoTrazabilidad','EventoAuditoria');`);
  if(copia!=='0')V.parar('BASE_ORIGINAL_TIENE_CAMBIOS_OPERATIVOS');
  cmd('sudo',['-n','true']);
  cmd('sudo',['-n','systemctl','stop',timer]);
  try{
    cmd('sudo',['-n','systemctl','stop',servicio]);
    const avance=await M.ciclo(c);
    const estado=await M.estado(c);
    const pendientes=aceptarPendientes?pendientesConocidos(avance.principal):null;
    if(!estado.sincronizacionCompleta||(!avance.principal?.sincronizacionCompleta&&!pendientes)){
      console.log(V.canon({activada:false,codigo:'CARGA_INICIAL_PENDIENTE',estado,principal:avance.principal}));
      process.exitCode=1;return;
    }
    const usuarios=leer(origen,sqlUsuarios),usuariosCopia=leer(destino,sqlUsuarios);
    if(usuarios.length!==59||V.canon(usuarios)!==V.canon(usuariosCopia))
      V.parar('CUENTAS_ACTIVAS_CAMBIARON');
    const original=leer(origen,sqlOrigen);
    const archivados=leer(destino,`SELECT COALESCE(jsonb_agg(jsonb_build_object('usuario',ual_usuario_id,'almacen',ual_almacen_id)),'[]'::jsonb)
      FROM integra_elalto_preparacion.iin_usuario_almacenes;`);
    const almacenes=leer(destino,`SELECT COALESCE(jsonb_agg(jsonb_build_object('id',alm_id,'nombre',alm_nombre)),'[]'::jsonb)
      FROM public.iin_almacenes WHERE sede_establecimiento_id=32 AND alm_activo;`);
    const ids=usuarios.map(x=>x.id);
    if(ids.some(id=>!Number.isSafeInteger(id)||id<=0))V.parar('ID_USUARIO_INVALIDO');
    const accesos=[];
    for(const a of archivados){
      const anterior=original.find(x=>x.usuario===a.usuario&&x.almacen===a.almacen);
      const nuevos=almacenes.filter(x=>anterior?.nombre&&x.nombre===anterior.nombre);
      if(ids.includes(a.usuario)&&nuevos.length===1&&Number.isSafeInteger(nuevos[0].id)&&nuevos[0].id>0)
        accesos.push([a.usuario,nuevos[0].id]);
    }
    const tablas=[...new Set(c.Prisma.dmmf.datamodel.models.map(m=>m.dbName||m.name))];
    const tablasSQL=tablas.map(t=>'public.'+V.q(t)).join(', ');
    const permitidas=tablas.map(t=>"'"+t.replaceAll("'","''")+"'").join(',');
    consultar(destino,`
BEGIN;
SET LOCAL lock_timeout='5s';
DO $guard$
BEGIN
 IF current_database()<>'integra_elalto_preparada' OR NOT EXISTS(
  SELECT 1 FROM integra_sync_elalto.configuracion WHERE id=1 AND nodo='elalto' AND hospital_sede_local=32
 ) THEN RAISE EXCEPTION 'Base no autorizada'; END IF;
END
$guard$;
LOCK TABLE public.usuarios,public.establecimientos,public.iin_usuario_almacenes IN SHARE ROW EXCLUSIVE MODE;
DO $usuarios$
BEGIN
 IF (SELECT count(*) FROM public.usuarios WHERE srs_estado='activo')<>59 OR EXISTS(
  SELECT 1 FROM public.usuarios WHERE srs_estado='activo' AND srs_id NOT IN (${ids.join(',')})
 ) THEN RAISE EXCEPTION 'Cuentas activas cambiaron'; END IF;
END
$usuarios$;
CREATE TABLE IF NOT EXISTS integra_elalto_preparacion.usuarios_sede_original(
  usuario_id integer PRIMARY KEY,sede_anterior integer);
INSERT INTO integra_elalto_preparacion.usuarios_sede_original
 SELECT srs_id,srs_establecimiento_id FROM public.usuarios WHERE srs_id IN (${ids.join(',')})
 ON CONFLICT DO NOTHING;
UPDATE public.usuarios SET srs_establecimiento_id=32 WHERE srs_id IN (${ids.join(',')}) AND srs_estado='activo';
UPDATE public.establecimientos SET stb_estado='inactivo' WHERE stb_id<>32 AND stb_estado='activo';
UPDATE public.establecimientos SET stb_estado='activo' WHERE stb_id=32;
${accesos.length?`INSERT INTO public.iin_usuario_almacenes(sede_establecimiento_id,ual_usuario_id,ual_almacen_id)
 VALUES ${accesos.map(([usuario,almacen])=>`(32,${usuario},${almacen})`).join(',')}
 ON CONFLICT(ual_usuario_id,ual_almacen_id) DO NOTHING;`:''}
UPDATE integra_elalto_preparacion.estado SET accesos_revisados=true WHERE id=1;
ALTER TABLE integra_elalto_preparacion.estado ADD COLUMN IF NOT EXISTS pendientes_aceptados jsonb;
UPDATE integra_elalto_preparacion.estado SET pendientes_aceptados='${V.canon(pendientes).replaceAll("'","''")}'::jsonb WHERE id=1;
GRANT USAGE ON SCHEMA public TO integra;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE ${tablasSQL} TO integra;
DO $secuencias$
DECLARE r record; s text;
BEGIN
 FOR r IN SELECT c.relname AS tabla,a.attname AS columna FROM pg_class c
 JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_attribute a ON a.attrelid=c.oid
 WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relname IN(${permitidas})
 AND a.attnum>0 AND NOT a.attisdropped AND (a.attidentity<>'' OR a.atthasdef)
 LOOP
  s:=pg_get_serial_sequence(format('public.%I',r.tabla),r.columna);
  IF s IS NOT NULL THEN EXECUTE format('GRANT USAGE,SELECT ON SEQUENCE %s TO integra',s); END IF;
 END LOOP;
END
$secuencias$;
COMMIT;
`);
    u.pathname='/integra_elalto_preparada';
    const cambios={DATABASE_URL:u.toString(),INTEGRA_PERFIL_SERVIDOR:'sucursal',
      SERVIDOR_PRINCIPAL_HABILITADO:'0',IIN_ALMACEN_ESTRICTO:'1'};
    let actualizado=anterior;
    for(const [k,v] of Object.entries(cambios)){
      const re=new RegExp('^\\s*(?:export\\s+)?'+k+'\\s*=.*$','gm');
      actualizado=actualizado.replace(re,'');
      actualizado+='\n'+k+'='+JSON.stringify(v)+'\n';
    }
    const respaldo=fs.mkdtempSync(path.join(dir(),'activacion-'));
    fs.writeFileSync(path.join(respaldo,'env-anterior'),anterior,{mode:0o600,flag:'wx'});
    const nuevo=envFile+'.elalto-'+Date.now();
    fs.writeFileSync(nuevo,actualizado,{mode:0o600,flag:'wx'});
    fs.renameSync(nuevo,envFile);
    console.log(V.canon({activada:true,baseAplicacion:'integra_elalto_preparada',usuariosConservados:usuarios.length,
      permisosRestaurados:accesos.length,permisosArchivados:archivados.length-accesos.length,
      permisosEstrictos:true,respaldoEnv:respaldo,requiereIniciarBackend:true,
      sincronizacionCompleta:!pendientes,pendientesConservados:pendientes}));
  }finally{cmd('sudo',['-n','systemctl','start',timer]);}
}
module.exports={activar,pendientesConocidos};
