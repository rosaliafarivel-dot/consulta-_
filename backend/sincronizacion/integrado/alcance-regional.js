'use strict';
// Affiliation is shared only within La Paz. The owning establishment remains
// part of every row and is translated by the normal establishment alias.
const modelos=new Set(['Persona','PadronLegado','FotoPersona','Afiliacion','RelacionFamiliar',
  'Baja','ValidacionIdentidad','AuditoriaAfiliacion','DocumentoRespaldo','LoteDesvinculacion','DetalleLoteDesvinculacion']);
const nombres=new Set([
  'Oficina Nacional - Caja de Salud de Caminos y R.A.',
  'Regional La Paz / Sopocachi - Caja de Salud de Caminos y R.A.',
  'Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.',
  'Oficina Regional La Paz - Caja de Salud de Caminos y R.A.',
  'Policlínico El Alto - Caja de Salud de Caminos y R.A.'
]);
function regional(m,fila){
  if(!modelos.has(m.modelo)||!m.columnaSede)return false;
  if(m.modelo==='DocumentoRespaldo'){
    const col=m.campos.find(f=>f.campo==='certificadoIncapacidadId')?.columna;
    if(!col||!fila?.[col]?.sqlNull)return false;
  }
  return true;
}
function sede(fila,m){
  const v=fila?.[m.columnaSede];
  return v&&!v.sqlNull&&/^\d+$/.test(v.json)?v.json:null;
}
async function idsLocales(tx){
  const filas=await tx.$queryRawUnsafe('SELECT stb_id,stb_nombre FROM public.establecimientos');
  return new Set(filas.filter(r=>nombres.has(r.stb_nombre)).map(r=>String(r.stb_id)));
}
function permite(ids,idLocal,m,fila){
  const id=sede(fila,m);
  return id!==null&&(id===String(idLocal)||regional(m,fila)&&ids.has(id));
}
function permiteRemota(frame,idLocal,m,fila){
  const id=sede(fila,m);
  if(id===String(idLocal))return true;
  if(id===null||!regional(m,fila))return false;
  return frame.contexto.some(r=>r.modelo==='Establecimiento'&&r.clave==='{"stb_id":'+id+'}'&&
    r.fila?.stb_nombre&&!r.fila.stb_nombre.sqlNull&&nombres.has(JSON.parse(r.fila.stb_nombre.json)));
}
module.exports={modelos,nombres,regional,sede,idsLocales,permite,permiteRemota};
