'use strict';
const fs = require('node:fs'), path = require('node:path');
const V = require('./valores'), A = require('./almacen');
function guarda(m, fila, key, js = false) {
  const omitidos = new Set([...m.claves,...m.tecnicos,m.columnaSede,
    ...m.relaciones.filter(r=>r.destino==='Establecimiento').flatMap(r=>r.desde)]);
  const valores = {};
  for (const f of m.campos) {
    if(omitidos.has(f.columna))continue;
    let v = js ? fila[f.campo] : fila[f.columna]?.sqlNull ? null : JSON.parse(fila[f.columna].json);
    if(v==null)valores[f.columna]=null;
    else if(f.lista){
      const R=require('./referencias'),items=js?v:R.parsear(fila[f.columna].json);
      if(!Array.isArray(items))V.parar('LISTA_INVALIDA');
      valores[f.columna]=items.map(x=>['Int','BigInt','Decimal','Float'].includes(f.tipo)?V.decimal(js?String(x):x.texto):x);
    }
    else if(['Int','BigInt','Decimal','Float'].includes(f.tipo)){
      try{valores[f.columna]=V.decimal(js?String(v):fila[f.columna].json);}catch(e){e.modelo=m.modelo;e.campo=f.campo;throw e;}
    }
    else if(f.tipo==='DateTime'){
      try{valores[f.columna]=V.fechaCanon(v);}catch(e){e.modelo=m.modelo;e.campo=f.campo;throw e;}
    }
    else if(f.tipo==='Bytes') {
      const b=js&&v.type==='Buffer'?Buffer.from(v.data):js&&typeof v==='object'?Buffer.from(Object.values(v)):Buffer.from(String(v).replace(/^\\x/,''),'hex');
      valores[f.columna]=V.sha(b);
    }else valores[f.columna]=v;
  }
  return V.mac(key,{modelo:m.modelo,valores});
}
function pkJs(m,row){return '{'+m.claves.slice().sort().map(col=>{const f=m.campos.find(f=>f.columna===col);const v=row[f.campo];return JSON.stringify(col)+':'+(['Int','BigInt'].includes(f.tipo)?String(v):JSON.stringify(v));}).join(',')+'}';}
async function importarMapasInstalados(c){
  const [importado]=await c.p.$queryRawUnsafe(`SELECT EXISTS(SELECT 1 FROM ${A.TAB}v3_migraciones WHERE id='mapas-legados-importados') AS hay`);if(importado.hay)return;
  const [existe]=await c.p.$queryRawUnsafe("SELECT to_regclass('integra_sync_runtime.identidades_operativas_v1') IS NOT NULL AS existe");
  const mapas=existe.existe?await c.p.$queryRawUnsafe(`SELECT origen,modelo,clave_origen::text AS remota,clave_local::text AS local FROM ${A.TAB}identidades_operativas_v1`):[];
  await c.p.$transaction(async tx=>{
    for(const r of mapas){const m=c.metas.get(r.modelo);if(!m)continue;
      const compactar=s=>V.canon(JSON.parse(s));
      await A.guardarAlias(tx,r.origen,m,compactar(r.remota),compactar(r.local),'CONFIRMADO',false);
    }
  },{timeout:90000});
  if(c.nodo==='principal'){
    const [legado]=await c.p.$queryRawUnsafe("SELECT to_regclass('integra_sync_runtime.trazabilidad_aplicada_v1') IS NOT NULL AS existe");
    if(legado.existe){
      const rows=await c.p.$queryRawUnsafe(`SELECT a.id_origen,a.id_local,e.evento FROM ${A.TAB}trazabilidad_aplicada_v1 a JOIN ${A.TAB}entrantes e ON e.evento_id=a.evento_id`);
      const m=c.metas.get('EventoTrazabilidad');
      await c.p.$transaction(async tx=>{for(const r of rows){
        const remota='{"trz_id":'+r.id_origen+'}',local='{"trz_id":'+r.id_local+'}';
        await A.guardarAlias(tx,'hospital',m,remota,local,'APLICADO_V2',false);
        const js=Object.fromEntries(m.campos.map(f=>[f.campo,r.evento.despues[f.columna]]));
        const cuerpo={modelo:m.modelo,remota,local,guardaHospital:guarda(m,js,c.key,true)};
        await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_semillas(id,cuerpo) VALUES($1,$2::jsonb) ON CONFLICT DO NOTHING`,V.sha(V.canon(cuerpo)),V.canon(cuerpo));
      }},{timeout:90000});
    }
  }
  await c.p.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_migraciones(id,datos) VALUES('mapas-legados-importados','{}') ON CONFLICT DO NOTHING`);
}
async function importarConfirmacion(c,doc){
  if(c.nodo!=='principal'||!doc)return;
  const hash=V.sha(V.canon(doc));if(c.confirmacionImportada===hash)return;
  const [instalado]=await c.p.$queryRawUnsafe(`SELECT datos->>'hash' AS hash FROM ${A.TAB}v3_migraciones WHERE id='confirmacion-core-instalada'`);
  if(instalado){if(instalado.hash!==hash)V.parar('CONFIRMACION_CAMBIADA');c.confirmacionImportada=hash;return;}
  const home=c.home;
  const original=JSON.parse(fs.readFileSync(path.join(home,'integra-union-real-20261120204048_2a5bc1/plan-identidades-operativas-v1.json'),'utf8'));
  const k=fs.readFileSync(path.join(home,'integra-conciliacion/clave-conciliacion.bin'));
  const previo=require('./identidades-anteriores');
  await c.p.$transaction(async tx=>{
    const datos={Persona:await tx.persona.findMany(),PersonalEmpleado:await tx.personalEmpleado.findMany(),ContratoPersonal:await tx.contratoPersonal.findMany()};
    const mapas=previo.comprobar(original,doc,datos,'principal',k);
    for(const r of mapas)await A.guardarAlias(tx,r.origen,c.metas.get(r.modelo),V.canon(r.claveOrigen),V.canon(r.claveLocal),'CONFIRMADO',false);
    const m=c.metas.get('Establecimiento');
    await A.guardarAlias(tx,'hospital',m,'{"stb_id":16}','{"stb_id":18}','CONFIRMADO',false);
    await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_control SET confirmado=true WHERE id=1`);
    await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_migraciones(id,datos) VALUES('confirmacion-core-instalada',$1::jsonb)`,V.canon({hash}));
  },{timeout:90000});
  c.confirmacionImportada=hash;
}
async function prepararSemillas(c){
  if(c.nodo!=='principal')return;
  const [preparado]=await c.p.$queryRawUnsafe(`SELECT EXISTS(SELECT 1 FROM ${A.TAB}v3_migraciones WHERE id='semillas-preparadas') AS hay`);if(preparado.hay)return;
  const dir=path.join(c.home,'integra-union-real-20261120204048_2a5bc1');
  const leer=n=>JSON.parse(fs.readFileSync(path.join(dir,n),'utf8'));
  const r=leer('resumen.json'),p=leer('principal-privado.json'),h=leer('hospital-privado.json');
  if(!/^integra_revision_sedes_real_p_\d{14}_[a-f0-9]{6}$/.test(r.basePrincipal))V.parar('COPIA_DE_SEMILLAS_INVALIDA');
  const u=new URL(c.dbUrl);u.pathname='/'+r.basePrincipal;
  const copia=new c.PrismaClient({datasources:{db:{url:u.toString()}}});
  let mapas;try{mapas=await copia.$transaction(async tx=>{await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');return tx.$queryRawUnsafe('SELECT modelo,original,destino FROM integra_sync_preparacion.identidades');});}finally{await copia.$disconnect();}
  const porMap=new Map(mapas.map(x=>[x.modelo+':'+V.canon(x.original),x.destino]));
  await c.p.$transaction(async tx=>{
    for(const m of c.metas.values()){
      if(m.referencia||require('./politica').locales.has(m.modelo)||['Persona','PersonalEmpleado','ContratoPersonal'].includes(m.modelo))continue;
      if(!Array.isArray(p[m.modelo])||!Array.isArray(h[m.modelo]))V.parar('INSTANTANEA_INCOMPLETA');
      const idx=new Map(p[m.modelo].map(row=>[pkJs(m,row),row]));
      for(const row of h[m.modelo]){
        const original=m.jsPk.map(k=>row[k]),dest=porMap.get(m.modelo+':'+V.canon(original));if(!dest)continue;
        const d=Object.fromEntries(m.jsPk.map((n,i)=>[n,dest[i]])),local=pkJs(m,d),antes=idx.get(local);if(!antes)continue;
        // No emparejar un episodio de pacientes distintos por su folio.
        let correcto=true;
        for(const rel of m.relaciones){
          if(['Establecimiento','Usuario','FarmadocSucursal'].includes(rel.destino))continue;
          const dm=c.metas.get(rel.destino);if(!dm){correcto=false;break;}
          const vals=rel.desde.map(col=>row[m.campos.find(f=>f.columna===col).campo]);if(vals.some(v=>v==null))continue;
          const nuevo=porMap.get(rel.destino+':'+V.canon(vals));
          if(!nuevo||rel.desde.some((col,i)=>V.canon(antes[m.campos.find(f=>f.columna===col).campo])!==V.canon(nuevo[i]))){correcto=false;break;}
        }
        if(!correcto)continue;
        const actual=await A.leer(tx,m,local);
        const semilla={modelo:m.modelo,remota:pkJs(m,row),local,guardaHospital:guarda(m,row,c.key,true),
          raizModificada:!actual||guarda(m,actual,c.key)!==guarda(m,antes,c.key,true)};
        await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_semillas(id,cuerpo) VALUES($1,$2::jsonb) ON CONFLICT DO NOTHING`,V.sha(V.canon(semilla)),V.canon(semilla));
      }
    }
    await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_migraciones(id,datos) VALUES('semillas-preparadas','{}') ON CONFLICT DO NOTHING`);
  },{isolationLevel:'RepeatableRead',timeout:900000});
}
async function aceptarSemillas(c,semillas){
  const aceptadas=[],rechazadas=[];
  if(c.nodo!=='hospital'||!Array.isArray(semillas)||semillas.length>300)return{aceptadas,rechazadas};
  await c.p.$transaction(async tx=>{
    for(const s of semillas){const m=c.metas.get(s.cuerpo?.modelo);if(!m||m.referencia||V.sha(V.canon(s.cuerpo))!==s.id)continue;
      const actual=await A.leer(tx,m,s.cuerpo.remota);
      // La identidad de la fila de la copia fue conciliada antes de publicar
      // semillas. Por decisión institucional, Hyperium es la versión vigente
      // para estas identidades compartidas, aunque Mercury la haya editado.
      if(!actual){
        await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_semillas(id,cuerpo,confirmada,rechazada) VALUES($1,$2::jsonb,true,true) ON CONFLICT DO NOTHING`,s.id,V.canon(s.cuerpo));
        rechazadas.push(s.id);continue;
      }
      await A.guardarAlias(tx,'principal',m,s.cuerpo.local,s.cuerpo.remota,'SEMILLA',false);
      await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_semillas(id,cuerpo,confirmada,rechazada) VALUES($1,$2::jsonb,true,false)
        ON CONFLICT(id) DO UPDATE SET cuerpo=EXCLUDED.cuerpo,confirmada=true,rechazada=false`,s.id,V.canon(s.cuerpo));
      aceptadas.push(s.id);
    }
  },{timeout:90000});return{aceptadas,rechazadas};
}
async function confirmarSemillas(c,ids,rechazadas=[]){
  if(c.nodo!=='principal'||!Array.isArray(ids)||ids.length>300)return;
  await c.p.$transaction(async tx=>{
    for(const id of ids){if(!/^[a-f0-9]{64}$/.test(id))continue;
      const [s]=await tx.$queryRawUnsafe(`SELECT cuerpo FROM ${A.TAB}v3_semillas WHERE id=$1`,id);if(!s)continue;
      await A.guardarAlias(tx,'hospital',c.metas.get(s.cuerpo.modelo),s.cuerpo.remota,s.cuerpo.local,'SEMILLA',false);
      await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_semillas SET confirmada=true,rechazada=false WHERE id=$1`,id);
    }
    if(!Array.isArray(rechazadas)||rechazadas.length>300)V.parar('RECHAZOS_DE_SEMILLAS_INVALIDOS');
    for(const id of rechazadas)if(/^[a-f0-9]{64}$/.test(id))await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_semillas SET confirmada=true,rechazada=true WHERE id=$1`,id);
  },{timeout:90000});
}
module.exports={guarda,pkJs,importarMapasInstalados,importarConfirmacion,prepararSemillas,aceptarSemillas,confirmarSemillas};
