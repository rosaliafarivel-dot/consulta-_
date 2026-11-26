'use strict';

const os = require('node:os');
const path = require('node:path');
const {createRequire} = require('node:module');
const {spawnSync} = require('node:child_process');
const crypto = require('node:crypto');

const SEDE = 'Policlínico El Alto - Caja de Salud de Caminos y R.A.';
const ESQUEMA = 'integra_sync_elalto';
const EQUIPOS = {principal:'hyperium-hpelitedesk800g2twr',elalto:'polalto-systemproductname'};
const literal = s => "'" + s.replaceAll("'", "''") + "'";
const ident = s => '"' + s.replaceAll('"','""') + '"';

function reemplazar(sql, original, nuevo) {
  if (!sql.includes(original)) throw Error('VERSION_DE_CAPTURA_NO_COMPATIBLE');
  // A replacement string interprets $$ as a single dollar. PostgreSQL uses
  // $$ to delimit PL/pgSQL bodies, so always use a replacement callback.
  return sql.replace(original, () => nuevo);
}

function sqlCaptura(captura, modelos, nodo) {
  let sql = captura.generarSql(nodo === 'principal' ? 'principal' : 'hospital', modelos);
  const hospital = 'Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.';
  if (!sql.includes(hospital) || !sql.includes('integra_sync_captura_v1') ||
      !sql.includes("current_setting('integra.sync_aplicando_remoto',true)='1'")) {
    throw Error('VERSION_DE_CAPTURA_NO_COMPATIBLE');
  }
  sql = sql.replaceAll('integra_sync_runtime', ESQUEMA)
    .replaceAll('integra_sync_captura_v1','integra_sync_elalto_captura_v1')
    .replaceAll('integra_sync_eventos_origen_orden_idx','integra_sync_elalto_eventos_origen_orden_idx')
    .replaceAll(hospital,SEDE);
  if (nodo === 'elalto') sql = sql.replaceAll("'hospital'","'elalto'");
  else {
    const insertar = ' INSERT INTO integra_sync_elalto.eventos(origen,modelo,tabla,operacion';
    sql = reemplazar(sql,insertar,`
 IF hospital IS NOT TRUE THEN
  IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
 END IF;
` + insertar);
  }
  const inicio = "DO $$ BEGIN IF current_database() <> 'integra' THEN RAISE EXCEPTION 'Destino inesperado'; END IF; END $$;";
  sql = reemplazar(sql,inicio,inicio + `
DO $$ BEGIN
  IF (SELECT count(*) FROM public.establecimientos WHERE stb_nombre=${literal(SEDE)}) <> 1 THEN
    RAISE EXCEPTION 'Sede El Alto no identificada de forma univoca';
  END IF;
  IF to_regclass('integra_sync_elalto.configuracion') IS NOT NULL THEN
    IF NOT EXISTS(SELECT 1 FROM integra_sync_elalto.configuracion c
       JOIN public.establecimientos s ON s.stb_id=c.hospital_sede_local
       WHERE c.id=1 AND c.nodo=${literal(nodo)} AND s.stb_nombre=${literal(SEDE)}) THEN
      RAISE EXCEPTION 'Configuracion de El Alto incompatible';
    END IF;
  END IF;
END $$;
`);
  return sql;
}

async function main() {
  const [nodo,modo,...extra] = process.argv.slice(2);
  if (extra.length || !Object.hasOwn(EQUIPOS,nodo) || !['--instalar','--estado'].includes(modo))
    throw Error('USO: principal|elalto --instalar|--estado');
  if (process.platform!=='linux' || process.getuid()===0 || os.hostname()!==EQUIPOS[nodo])
    throw Error('EQUIPO_INCORRECTO');
  const backend=process.cwd(),req=createRequire(path.join(backend,'package.json'));
  if (req('./package.json').name!=='integra-backend') throw Error('EJECUTAR_DESDE_BACKEND');
  req('dotenv').config({path:path.join(backend,'.env')});
  const url=new URL(process.env.DATABASE_URL);
  if (!['postgres:','postgresql:'].includes(url.protocol) ||
      !['127.0.0.1','localhost','[::1]'].includes(url.hostname) ||
      decodeURIComponent(url.pathname)!=='/integra' || (url.port && url.port!=='5432') ||
      (url.searchParams.has('schema') && url.searchParams.get('schema')!=='public') ||
      (url.searchParams.has('host') && url.searchParams.get('host')!=='/var/run/postgresql')) {
    throw Error('BASE_LOCAL_INVALIDA');
  }
  const captura=req('./sincronizacion/integrado/captura-anterior.js');
  const modelos=captura.metadatos(req('@prisma/client').Prisma.dmmf.datamodel.models,
    req('./config/catalogos-globales-sede.json').modelos);
  const huellaModelos=crypto.createHash('sha256').update(JSON.stringify(modelos.map(m=>[m.modelo,m.huella]).sort())).digest('hex');
  const ejecutar=(sql,paso)=>{
    const r=spawnSync('sudo',['-n','-u','postgres','psql','-h','/var/run/postgresql','-p','5432','-d','integra',
      '-X','-qAt','--set','ON_ERROR_STOP=1','--set','VERBOSITY=sqlstate'],
      {input:sql,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024});
    if (r.error || r.status!==0) {
      const codigo=r.stderr?.match(/(?:ERROR|FATAL):\s+([A-Z0-9]{5})/)?.[1];
      const error=Error(codigo?'POSTGRES_'+codigo:'OPERACION_NO_COMPLETADA_REVISAR_SUDO');
      error.paso=paso;
      throw error;
    }
    return r.stdout.trim();
  };
  if(modo==='--instalar') ejecutar(sqlCaptura(captura,modelos,nodo),'instalar_captura');
  const conteos=modelos.filter(m=>m.columnaSede&&!m.global).map(m=>`
SELECT ${literal(m.modelo)} AS modelo,
 count(*) FILTER (WHERE ${ident(m.columnaSede)}=(SELECT hospital_sede_local FROM ${ESQUEMA}.configuracion WHERE id=1)) AS elalto,
 count(*) FILTER (WHERE ${ident(m.columnaSede)} IS NULL) AS sin_sede,
 count(*) FILTER (WHERE ${ident(m.columnaSede)}<>(SELECT hospital_sede_local FROM ${ESQUEMA}.configuracion WHERE id=1)) AS otras
FROM public.${ident(m.tabla)}`).join(' UNION ALL ');
  const resumen=ejecutar(`
BEGIN READ ONLY;
SET LOCAL statement_timeout='120s';
WITH conteos AS (${conteos})
SELECT jsonb_build_object(
 'nodo',c.nodo,'sedeElAltoLocal',c.hospital_sede_local,
 'modelosConCaptura',(SELECT count(*) FROM ${ESQUEMA}.modelos),
 'eventosGuardados',(SELECT count(*) FROM ${ESQUEMA}.eventos),
 'envioHabilitado',c.envio_habilitado,'aplicacionHabilitada',c.aplicacion_habilitada,
 'diarioMercuryPresente',to_regclass('integra_sync_runtime.eventos') IS NOT NULL,
 'registrosPorSede',(SELECT jsonb_build_object('elalto',sum(elalto),'sinSede',sum(sin_sede),'otras',sum(otras)) FROM conteos),
 'modelosSinSede',(SELECT COALESCE(jsonb_object_agg(modelo,sin_sede),'{}'::jsonb) FROM conteos WHERE sin_sede>0)
)
FROM ${ESQUEMA}.configuracion c WHERE c.id=1 AND c.nodo=${literal(nodo)}
 AND c.hospital_sede_local=(SELECT stb_id FROM public.establecimientos WHERE stb_nombre=${literal(SEDE)});
ROLLBACK;
`,'verificar_captura');
  if(!resumen) throw Error('CAPTURA_NO_CONFIRMADA');
  console.log(JSON.stringify({...JSON.parse(resumen),huellaModelos,sincronizacionActiva:false}));
}

if(require.main===module) main().catch(e=>{
  console.error(JSON.stringify({completado:false,codigo:e.message,paso:e.paso}));
  process.exitCode=1;
});
module.exports={sqlCaptura};
