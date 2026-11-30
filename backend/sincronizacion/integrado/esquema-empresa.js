'use strict';
const V=require('./valores');
const nuevos=[['celularOficial','mpr_celular_oficial'],['correoOficial','mpr_correo_oficial'],['empleadoContacto','mpr_empleado_contacto'],['regionalPatronal','mpr_regional_patronal']].map(([campo,columna])=>({campo,columna,tipo:'String',requerido:false}));
const columnas=new Set(nuevos.map(f=>f.columna));
const opcionales=[{campo:'numeroPatronal',columna:'mpr_numero_patronal',tipo:'String',requerido:false},...nuevos];
function info(m){return{modelo:m.modelo,tabla:m.tabla,claves:m.claves,columnaSede:m.columnaSede,global:m.global,
  campos:m.campos.map(({campo,columna,tipo,requerido})=>({campo,columna,tipo,requerido})),relaciones:m.relaciones.map(({destino,desde,hacia})=>({destino,desde,hacia}))};}
function firmar(m){const x=info(m);return{...x,huella:V.sha(JSON.stringify(x))};}
function objetivo(m){
  const x=info(m),base=x.campos.filter(f=>!columnas.has(f.columna)),indice=base.findIndex(f=>f.campo==='numeroPatronal');
  if(indice<0)V.parar('CLIENTE_EMPRESAS_SIN_NUMERO_PATRONAL');
  for(const f of x.campos.filter(f=>columnas.has(f.columna)))if(!nuevos.some(n=>V.canon(n)===V.canon(f)))V.parar('CAMPO_EMPRESA_NO_COMPATIBLE');
  x.campos=[...base.slice(0,indice+1),...nuevos,...base.slice(indice+1)];return firmar(x);
}
function versiones(m){const x=objetivo(m),resultados=new Map(),admitidas=new Set(opcionales.map(f=>f.columna));for(let mascara=0;mascara<32;mascara++){
  const permitidas=new Set(opcionales.filter((_,i)=>mascara&(1<<i)).map(f=>f.columna));
  const v=firmar({...x,campos:x.campos.filter(f=>!admitidas.has(f.columna)||permitidas.has(f.columna))});resultados.set(v.huella,v);
}return resultados;}
function compatible(m,anterior){const v=versiones(m).get(anterior.huella);return!!v&&V.canon(info(v))===V.canon(info(anterior));}
function fila(m,row){if(!row)return row;const copia={...row};for(const f of opcionales)if(m.campos.some(c=>c.columna===f.columna)&&!Object.hasOwn(copia,f.columna))copia[f.columna]=V.celda(null);return copia;}
function adaptar(c,e){
  const em=c.metas.get('Empresa');if(!em)return e;
  let r=e;
  if(e.modelo==='Empresa'&&e.huella_modelo!==em.huella){
    if(!versiones(em).has(e.huella_modelo))V.parar('ESTRUCTURA_EMPRESA_NO_COMPATIBLE');
    r={...e,huella_origen:e.huella_origen||e.huella_modelo,huella_modelo:em.huella,antes:fila(em,e.antes),despues:fila(em,e.despues)};
  }
  if(e.contexto?.some(x=>x.modelo==='Empresa'))r={...r,contexto:e.contexto.map(x=>x.modelo==='Empresa'?{...x,fila:fila(em,x.fila)}:x)};
  return r;
}
function sql(empresa,anterior,base='integra'){
  if(!compatible(empresa,anterior))V.parar('AMPLIACION_EMPRESA_NO_AUTORIZADA');
  if(base!=='integra'&&!/^integra_revision_sedes_[a-z0-9_]+$/.test(base))V.parar('BASE_NO_AUTORIZADA');
  const lit=s=>"'"+s.replace(/'/g,"''")+"'";
  return `BEGIN;SET LOCAL lock_timeout='3s';
DO $$ BEGIN IF current_database()<>${lit(base)} THEN RAISE EXCEPTION 'Destino incorrecto';END IF;END $$;
LOCK TABLE public.empresas IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.empresas'::regclass AND attname='mpr_numero_patronal' AND atttypid='text'::regtype AND NOT attisdropped AND NOT attnotnull) THEN RAISE EXCEPTION 'Aplicar la migracion oficial de numero patronal antes de continuar';END IF;END $$;
${nuevos.map(f=>`ALTER TABLE public.empresas ADD COLUMN IF NOT EXISTS ${V.q(f.columna)} text;`).join('\n')}
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid='public.empresas'::regclass AND attname IN(${nuevos.map(f=>lit(f.columna)).join(',')}) AND (atttypid<>'text'::regtype OR attnotnull OR attisdropped)) THEN RAISE EXCEPTION 'Columna de empresa incompatible';END IF;
IF NOT EXISTS(SELECT 1 FROM integra_sync_runtime.modelos WHERE modelo='Empresa' AND huella IN(${lit(anterior.huella)},${lit(empresa.huella)})) THEN RAISE EXCEPTION 'Captura modificada concurrentemente';END IF;END $$;
INSERT INTO integra_sync_runtime.versiones_modelos(huella,modelo,definicion)
SELECT huella,modelo,definicion FROM integra_sync_runtime.modelos WHERE modelo='Empresa' ON CONFLICT DO NOTHING;
INSERT INTO integra_sync_runtime.versiones_modelos(huella,modelo,definicion) VALUES(${lit(empresa.huella)},'Empresa',${lit(JSON.stringify(empresa))}::jsonb) ON CONFLICT DO NOTHING;
UPDATE integra_sync_runtime.modelos SET huella=${lit(empresa.huella)},definicion=${lit(JSON.stringify(empresa))}::jsonb WHERE modelo='Empresa';
COMMIT;`;
}
module.exports={nuevos,opcionales,columnas,info,firmar,objetivo,versiones,compatible,fila,adaptar,sql};
