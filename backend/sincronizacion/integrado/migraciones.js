'use strict';
const fs=require('node:fs'),path=require('node:path'),V=require('./valores'),A=require('./almacen');
const AUDITORIAS=new Set(['EventoTrazabilidad','EventoAuditoria','AuditoriaAfiliacion','RrhhAuditoria','BitacoraAlmacen','HL7Mensaje']);
async function preparar(c){
  const resumen={documentosCorregidos:0,sedesRegularizadas:0};
  await c.p.$transaction(async tx=>{
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(74120319)');
    const [ctrl]=await tx.$queryRawUnsafe(`SELECT publicado,migrado FROM ${A.TAB}v3_control WHERE id=1 FOR UPDATE`);
    if(ctrl.publicado||ctrl.migrado)return;
    await tx.$executeRawUnsafe("SET LOCAL lock_timeout='3s'");
    await tx.$executeRawUnsafe("SET LOCAL integra.sync_aplicando_remoto='1'");
    if(c.nodo==='hospital'){
      const original=JSON.parse(fs.readFileSync(path.join(c.home,'integra-conciliacion/plan-identidades-operativas-v1.json'),'utf8'));
      const confirmado=JSON.parse(fs.readFileSync(path.join(c.home,'integra-conciliacion/identidades-confirmadas-mercury-v1.json'),'utf8'));
      const k=fs.readFileSync(path.join(c.home,'integra-conciliacion/clave-conciliacion.bin'));
      const datos={Persona:await tx.persona.findMany(),PersonalEmpleado:await tx.personalEmpleado.findMany(),ContratoPersonal:await tx.contratoPersonal.findMany()};
      require('./identidades-anteriores').comprobar(original,confirmado,datos,'hospital',k);
      for(const [id,tipo]of [[66,'CIE'],[103,'CIE'],[106,'CERT_NAC']]){
        const fila=datos.Persona.find(p=>p.id===id);if(!fila||fila.tipoDocumento==='CI')continue;
        if(fila.tipoDocumento!==tipo)V.parar('TIPO_DOCUMENTAL_CAMBIO');
        await tx.persona.update({where:{id},data:{tipoDocumento:'CI',estadoIdentidad:'PENDIENTE'}});
        await tx.$executeRawUnsafe(`INSERT INTO ${A.TAB}v3_migraciones(id,datos) VALUES($1,$2::jsonb) ON CONFLICT DO NOTHING`,
          'tipoCI:'+id,V.canon({modelo:'Persona',id,tipoAnterior:tipo,tipoNuevo:'CI',estadoAnterior:fila.estadoIdentidad,estadoNuevo:'PENDIENTE',decision:'Conservar CI del principal, sin heredar validación de otro tipo'}));
        resumen.documentosCorregidos++;
      }
    }
    const nombre='Oficina Nacional - Caja de Salud de Caminos y R.A.';
    let nacional=await tx.establecimiento.findFirst({where:{nombre}});
    if(!nacional)nacional=await tx.establecimiento.create({data:{nombre,tipo:'administracion',departamento:'La Paz',ciudad:'La Paz',
      direccion:'Calle 6 de Obrajes N° 723, Rincón Alto',telefono:'2 2916539',nivel:'Administración',enteGestor:'Caja de Salud de Caminos y R.A.',estado:'inactivo'}});
    for(const m of c.metas.values()){
      if(m.referencia||m.global||!m.columnaSede||AUDITORIAS.has(m.modelo))continue;
      const pk=`jsonb_build_object(${m.claves.map(col=>`'${col.replace(/'/g,"''")}',t.${V.q(col)}`).join(',')})`;
      const where=m.claves.map(col=>`t.${V.q(col)} IS NOT DISTINCT FROM (a.clave->>'${col.replace(/'/g,"''")}')::${m.campos.find(f=>f.columna===col).tipo==='Int'?'integer':m.campos.find(f=>f.columna===col).tipo==='BigInt'?'bigint':'text'}`).join(' AND ');
      const n=await tx.$executeRawUnsafe(`WITH originales AS(SELECT ${pk} AS clave,t.${V.q(m.columnaSede)} AS anterior
        FROM public.${V.q(m.tabla)} t WHERE t.${V.q(m.columnaSede)} IS NULL
          OR NOT EXISTS(SELECT 1 FROM public.establecimientos s WHERE s.stb_id=t.${V.q(m.columnaSede)}) FOR UPDATE),
        cambios AS(UPDATE public.${V.q(m.tabla)} t SET ${V.q(m.columnaSede)}=$1 FROM originales a WHERE ${where} RETURNING 1)
        INSERT INTO ${A.TAB}v3_migraciones(id,datos)
        SELECT 'sede-nacional-v1:${m.modelo}:'||clave::text,jsonb_build_object('modelo','${m.modelo}','clave',clave,'sedeAnterior',anterior,'sedeNueva',$1::integer)
        FROM originales ON CONFLICT DO NOTHING`,nacional.id);
      resumen.sedesRegularizadas+=n;
    }
    await tx.$executeRawUnsafe(`UPDATE ${A.TAB}v3_control SET migrado=true,confirmado=confirmado OR $1 WHERE id=1`,c.nodo==='hospital');
  },{isolationLevel:'Serializable',timeout:900000});
  return resumen;
}
module.exports={preparar};
