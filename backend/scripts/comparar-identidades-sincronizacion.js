/** Compara HMAC e IDs locales offline. Nunca genera escrituras ni decide ganadores. */
const fs = require('fs');
const crypto = require('crypto');
const MODELOS = ['Persona','PersonalEmpleado','ContratoPersonal'];
const FUERTES = { Persona:'documento',PersonalEmpleado:'ciEmpleado',ContratoPersonal:'contrato' };
const TECNICOS = new Set(['id','creadoEn','actualizadoEn','sedeId','establecimientoId']);

function validar(informe) {
  if (informe?.tipo !== 'identidades_para_conciliacion' || informe.formato !== 1 ||
      !/^[a-f0-9]{64}$/.test(informe.keyId || '') || informe.soloLectura !== true) throw new Error('Informe de identidades incompatible.');
  for (const modelo of MODELOS) {
    const filas = informe.modelos?.[modelo];
    if (!Array.isArray(filas) || new Set(filas.map(f=>f.id)).size !== filas.length) throw new Error('Filas ausentes o IDs duplicados.');
    for (const f of filas) {
      if (!Number.isSafeInteger(f.id) || f.id <= 0 || !f.campos || !f.identidades) throw new Error('ID o campos inválidos.');
      for (const h of [...Object.values(f.campos),...Object.values(f.identidades)]) {
        if (!/^[a-f0-9]{64}$/.test(h)) throw new Error('Huella inválida.');
      }
    }
  }
}
function indice(filas, clave) {
  const r = new Map();
  for (const fila of filas) { const k=clave(fila); if(k)r.set(k,[...(r.get(k)||[]),fila]); }
  return r;
}
function ancla(modelo, fila) {
  if (modelo === 'Persona') {
    const campos=['nombres','primerApellido','segundoApellido','fechaNacimiento','sexo'];
    return campos.every(c=>fila.campos[c]) ? JSON.stringify(campos.map(c=>fila.campos[c])) : null;
  }
  if (modelo === 'ContratoPersonal') return fila.referencias?.empleadoPorCi && fila.campos.fechaInicio
    ? JSON.stringify([fila.referencias.empleadoPorCi,fila.campos.fechaInicio]) : null;
  return null;
}
function diferencias(modelo,a,b) {
  const campos = [...new Set([...Object.keys(a.campos),...Object.keys(b.campos)])].filter(c=>a.campos[c]!==b.campos[c]);
  const referenciaEquivalente = modelo === 'ContratoPersonal' && Boolean(a.referencias?.empleadoPorCi) && a.referencias.empleadoPorCi === b.referencias?.empleadoPorCi;
  return { camposDiferentes:campos, referenciaEmpleadoEquivalente:referenciaEquivalente,
    camposDeNegocioDiferentes:campos.filter(c=>!TECNICOS.has(c) && !(c==='empleadoId' && referenciaEquivalente)) };
}

function compararIdentidades(principal,hospital) {
  validar(principal);validar(hospital);
  if(principal.keyId!==hospital.keyId)throw new Error('Los informes usaron claves de comparación diferentes.');
  const modelos={};
  for(const modelo of MODELOS){
    const a=principal.modelos[modelo],b=hospital.modelos[modelo];
    const usadosA=new Set(),usadosB=new Set(),correspondencias=[],candidatos=[],ambiguos=[];
    const enlazar=(clave,destino,tipo)=>{
      const ia=indice(a.filter(f=>!usadosA.has(f.id)),clave),ib=indice(b.filter(f=>!usadosB.has(f.id)),clave);
      for(const[k,x]of ia){
        const y=ib.get(k);if(!y)continue;
        if(x.length!==1||y.length!==1){ambiguos.push({criterio:tipo,idsPrincipal:x.map(f=>f.id),idsHospital:y.map(f=>f.id)});continue;}
        const uno=x[0],otro=y[0];
        destino.push({idPrincipal:uno.id,idHospital:otro.id,criterio:tipo,
          requiereCambioDeId:uno.id!==otro.id,...diferencias(modelo,uno,otro),autorizaFusion:false});
        usadosA.add(uno.id);usadosB.add(otro.id);
      }
    };
    enlazar(f=>f.identidades[FUERTES[modelo]],correspondencias,'identidad_documental_o_contrato');
    // Un cambio de tipo no debe ocultar números de contrato que distinguen
    // dos contratos del mismo empleado y fecha. Sigue siendo candidato, no fusión.
    if(modelo==='ContratoPersonal')enlazar(f=>f.identidades.contrato&&f.referencias?.empleadoPorCi&&f.campos.numero&&f.campos.fechaInicio
      ? JSON.stringify([f.referencias.empleadoPorCi,f.campos.numero,f.campos.fechaInicio]):null,
      candidatos,'empleado_numero_y_fecha_con_tipo_o_contenido_diferente');
    enlazar(f=>ancla(modelo,f),candidatos,modelo==='Persona'?'nombres_nacimiento_y_sexo_no_prueba_de_identidad':'empleado_y_fecha_no_prueba_de_contrato');
    const idsA=new Map(a.map(f=>[f.id,f]));
    const colisionesDeId=[];
    for(const otro of b){
      const uno=idsA.get(otro.id);if(!uno)continue;
      const key=FUERTES[modelo];
      const identidadDistinta=Boolean(uno.identidades[key]&&otro.identidades[key]&&uno.identidades[key]!==otro.identidades[key]);
      const empleadoDistinto=modelo==='ContratoPersonal' && Boolean(uno.referencias?.empleadoPorCi&&otro.referencias?.empleadoPorCi) && uno.referencias.empleadoPorCi!==otro.referencias.empleadoPorCi;
      if(identidadDistinta||empleadoDistinto)colisionesDeId.push({idLocal:otro.id,identidadDistinta,empleadoDistinto,
        anclaCoincide:Boolean(ancla(modelo,uno))&&ancla(modelo,uno)===ancla(modelo,otro),
        ...diferencias(modelo,uno,otro),estado:'bloqueado_para_escritura_por_id'});
    }
    const conteo={totalPrincipal:a.length,totalHospital:b.length,correspondencias:correspondencias.length,
      correspondenciasConIdDistinto:correspondencias.filter(f=>f.requiereCambioDeId).length,
      candidatosPendientes:candidatos.length,gruposAmbiguos:ambiguos.length,
      sinCorrespondenciaPrincipal:a.filter(f=>!usadosA.has(f.id)).length,
      sinCorrespondenciaHospital:b.filter(f=>!usadosB.has(f.id)).length,
      colisionesDeId:colisionesDeId.length};
    modelos[modelo]={conteo,correspondencias,candidatos,ambiguos,colisionesDeId,
      sinCorrespondenciaPrincipal:a.filter(f=>!usadosA.has(f.id)).map(f=>f.id),
      sinCorrespondenciaHospital:b.filter(f=>!usadosB.has(f.id)).map(f=>f.id)};
  }
  return{formato:1,tipo:'plan_de_identidades',autorizaAplicacion:false,hospitalContieneDatosReales:true,
    keyId:principal.keyId,origenes:[principal,hospital].map(d=>({equipo:d.equipoEjecutor,base:d.servidor?.base,fecha:d.generadoEn})),modelos,
    condiciones:['Conservar ambos extremos; no restaurar el principal sobre Mercury.',
      'Las correspondencias son evidencia para la revisión, no órdenes de fusión.',
      'Un candidato por nombres o por empleado y fecha puede representar registros distintos.',
      'No aplicar UPDATE por igualdad del ID local; puede pertenecer a otra persona o contrato.',
      'Resolver documentos, catálogos y contenido antes de generar una carga inicial ejecutable.']};
}
function sqlRevision(plan){
  const ids=plan.modelos.Persona.colisionesDeId.map(c=>c.idLocal);
  return '-- Revisión LOCAL en pgAdmin de cada servidor. No compartir la salida con datos personales.\n'+
    '-- No modifica registros. Comparar estos casos antes de decidir si son correcciones o personas distintas.\n'+
    'BEGIN TRANSACTION READ ONLY;\n'+
    'SELECT current_database() AS base, inet_server_addr() AS servidor;\n'+
    (ids.length?'SELECT per_id, per_tipo_documento, per_numero_documento, per_complemento, per_nombres,\n'+
    ' per_primer_apellido, per_segundo_apellido, per_fecha_nacimiento, per_matricula\n'+
    ' FROM public.personas WHERE per_id IN ('+ids.join(',')+') ORDER BY per_id;\n':'-- Sin colisiones documentales de persona.\n')+
    'ROLLBACK;\n';
}
if(require.main===module){
  try{
    const [pa,pb,salida]=process.argv.slice(2);
    if(!pa||!pb||!salida)throw new Error('Uso: comparar-identidades-sincronizacion.js principal.json hospital.json plan_nuevo.json');
    const bytes=[pa,pb].map(p=>fs.readFileSync(p));
    const plan=compararIdentidades(...bytes.map(b=>JSON.parse(b.toString('utf8'))));
    plan.sha256Entradas=bytes.map(b=>crypto.createHash('sha256').update(b).digest('hex'));
    fs.writeFileSync(salida,JSON.stringify(plan,null,2)+'\n',{flag:'wx',mode:0o600});
    fs.writeFileSync(salida+'.revision-local.sql',sqlRevision(plan),{flag:'wx',mode:0o600});
    console.log(JSON.stringify({mismaClave:true,autorizaAplicacion:false,resumen:Object.fromEntries(Object.entries(plan.modelos).map(([m,r])=>[m,r.conteo]))},null,2));
  }catch(e){console.error(e.code==='EEXIST'?'La salida ya existe; elegir otro nombre.':e.message);process.exitCode=1;}
}
module.exports={compararIdentidades,sqlRevision};
