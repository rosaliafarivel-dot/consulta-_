/** Decisiones de conciliación: simulación o corrección exclusivamente en copias. */
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const{createRequire}=require('module');
const{sello}=require('./exportar-conciliacion-identidades');
const IDENTIDAD=['numeroDocumento','complemento','nombres','primerApellido','segundoApellido','fechaNacimiento','sexo','lugarExpedicion'];

function validarPlan(plan,clave){
  if(!Buffer.isBuffer(clave)||clave.length!==32||plan?.formato!==1||plan.tipo!=='decisiones_identidades')throw new Error('Plan o clave inválidos.');
  if(crypto.createHash('sha256').update(clave).digest('hex')!==plan.keyId)throw new Error('La clave no corresponde al plan.');
  if(!Array.isArray(plan.correcciones)||!plan.correcciones.length||new Set(plan.correcciones.map(c=>c.idHospital)).size!==plan.correcciones.length)throw new Error('Correcciones inválidas o duplicadas.');
  for(const c of plan.correcciones){
    if(!Number.isSafeInteger(c.idHospital)||c.idHospital<=0||c.valor!=='CI'||c.origenElegido!=='principal'||
      sello(clave,'Persona:tipoDocumento','CI')!==c.tipoDocumentoPrincipal)throw new Error('Decisión de tipo de documento no válida.');
    if(!IDENTIDAD.every(campo=>/^[a-f0-9]{64}$/.test(c.identidadEsperada?.[campo]||'')))throw new Error('Faltan precondiciones de identidad.');
    if((plan.mantenerDistintos||[]).some(d=>d.idHospital===c.idHospital))throw new Error('No corregir identidades declaradas distintas.');
  }
}
function validarFila(fila,c,clave){
  if(!fila||fila.id!==c.idHospital)throw new Error('Falta la persona local '+c.idHospital+'.');
  for(const campo of IDENTIDAD)if(sello(clave,'Persona:'+campo,fila[campo])!==c.identidadEsperada[campo])throw new Error('Cambió la identidad de la fila '+fila.id+'; detener y revisar.');
  if(!fila.numeroDocumento||!fila.lugarExpedicion)throw new Error('Faltan datos obligatorios para CI en la fila '+fila.id+'.');
  if(fila.tipoDocumento!=='CI'&&sello(clave,'Persona:tipoDocumento',fila.tipoDocumento)!==c.tipoDocumentoHospital)throw new Error('Cambió el tipo de documento de la fila '+fila.id+'.');
}
async function ejecutar(prisma,plan,clave,{aplicar=false}={}){
  validarPlan(plan,clave);
  const simulacion=new Error('SIMULACION_REVERTIDA');let resumen;
  try{
    return await prisma.$transaction(async tx=>{
      // Bloqueos individuales en orden fijo para validar y actualizar la misma versión.
      const ids=plan.correcciones.map(c=>c.idHospital).sort((a,b)=>a-b);
      for(const id of ids)await tx.$queryRawUnsafe('SELECT per_id FROM public.personas WHERE per_id=$1 FOR UPDATE',id);
      const acciones=[];
      for(const c of [...plan.correcciones].sort((a,b)=>a.idHospital-b.idHospital)){
        const p=await tx.persona.findUnique({where:{id:c.idHospital}});validarFila(p,c,clave);
        if(p.tipoDocumento==='CI'){acciones.push({id:p.id,estado:'ya_tiene_CI'});continue;}
        const duplicada=await tx.persona.findFirst({where:{id:{not:p.id},tipoDocumento:'CI',numeroDocumento:p.numeroDocumento,complemento:p.complemento}});
        if(duplicada)throw new Error('La conversión produciría un documento duplicado en la fila '+p.id+'.');
        const despues=await tx.persona.update({where:{id:p.id},data:{tipoDocumento:'CI',estadoIdentidad:'PENDIENTE'}});
        if(despues.tipoDocumento!=='CI'||despues.estadoIdentidad!=='PENDIENTE'||Object.keys(p).some(campo=>
          !['tipoDocumento','estadoIdentidad','actualizadoEn'].includes(campo)&&sello(clave,'Persona:'+campo,p[campo])!==sello(clave,'Persona:'+campo,despues[campo])))
          throw new Error('Un cambio inesperado alteró la fila '+p.id+'; se revierte la corrección.');
        const base={sedeId:p.establecimientoId,usuario:'conciliacion-servidores',entidad:'persona',entidadId:p.id,
          motivo:'Conciliación confirmada por el usuario: conservar el tipo CI de Hyperium; requiere contrastar la identidad corregida.'};
        await tx.auditoriaAfiliacion.create({data:{...base,operacion:'ACTUALIZACION',campo:'tipoDocumento',valorAnterior:p.tipoDocumento,valorNuevo:'CI'}});
        if(p.estadoIdentidad!=='PENDIENTE')await tx.auditoriaAfiliacion.create({data:{...base,operacion:'VALIDACION_IDENTIDAD',campo:'estadoIdentidad',valorAnterior:p.estadoIdentidad,valorNuevo:'PENDIENTE'}});
        acciones.push({id:p.id,desde:p.tipoDocumento,hasta:'CI',estadoIdentidad:'PENDIENTE'});
      }
      resumen={basePreparada:true,aplicado:aplicar,simulacionRevertida:!aplicar,acciones,
        personasMantenidasDistintas:(plan.mantenerDistintos||[]).map(d=>({idPrincipal:d.idPrincipal,idHospital:d.idHospital})),sincronizacionActiva:false};
      if(!aplicar)throw simulacion;
      return resumen;
    },{isolationLevel:'Serializable',timeout:60000});
  }catch(e){if(e===simulacion)return resumen;throw e;}
}
function validarDestino(base,url){
  if(!/^integra_revision_sedes_[a-z0-9_]+$/.test(base||'')||decodeURIComponent(url.pathname.slice(1))===base)throw new Error('Usar una copia independiente con prefijo integra_revision_sedes_. La base original no está permitida.');
}
async function main(args=process.argv.slice(2)){
  const[base,archivoClave,archivoPlan,modo='--simular']=args;
  if(!base||!archivoClave||!archivoPlan||!['--simular','--aplicar'].includes(modo)||args.length>4)throw new Error('Desde backend: node /ruta/corregir-tipos-documento-conciliacion.js base_copia clave.bin decisiones.json [--simular|--aplicar]');
  const backend=process.cwd(),requerir=createRequire(path.join(backend,'package.json'));
  if(JSON.parse(fs.readFileSync(path.join(backend,'package.json'),'utf8')).name!=='integra-backend')throw new Error('Ejecutar desde backend de INTEGRA.');
  requerir('dotenv').config({path:path.join(backend,'.env')});
  const url=new URL(process.env.DATABASE_URL);validarDestino(base,url);url.pathname='/'+base;
  const clave=fs.readFileSync(archivoClave),plan=JSON.parse(fs.readFileSync(archivoPlan,'utf8'));validarPlan(plan,clave);
  const{PrismaClient}=requerir('@prisma/client'),p=new PrismaClient({datasources:{db:{url:url.toString()}}});
  try{console.log(JSON.stringify({base,...await ejecutar(p,plan,clave,{aplicar:modo==='--aplicar'})}));}finally{await p.$disconnect();}
}
if(require.main===module)main().catch(e=>{console.error(e.code?'No se completó la corrección ('+e.code+'); la transacción se revierte.':e.message);process.exitCode=1;});
module.exports={IDENTIDAD,validarPlan,validarFila,validarDestino,ejecutar};
