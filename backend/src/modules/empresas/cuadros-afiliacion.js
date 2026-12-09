const ExcelJS = require('exceljs');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { regionales } = require('./reporte-bajas-temporales.service');
const { normalizarRegional } = require('../../utils/regional-afiliacion');
const { solicitudActual } = require('../../middleware/contexto-solicitud');
const { esSesionPrincipal } = require('../../config/servidor-principal-local');

const meses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const sumar = valores => valores.reduce((a,b) => a+b, 0);
const regionalEmpresa = e => regionales.get(e.regionalPatronal || e.numeroPatronal?.split('-')[1]?.slice(0,2)) || 'SIN REGIONAL';

function hoja(libro, nombre, titulo, cabecera, filas) {
  const h = libro.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: 3, xSplit: 1 }] });
  h.mergeCells(1,1,1,cabecera.length);
  h.getCell('A1').value = titulo;
  h.getCell('A2').value = libro.subject;
  h.mergeCells(2,1,2,cabecera.length);
  h.getCell('A2').alignment = { wrapText:true, vertical:'middle' };
  h.getRow(2).height = 34;
  h.addRow(cabecera);
  h.addRows(filas);
  for (const n of [1,3]) h.getRow(n).eachCell(c => {
    c.font = { name:'Arial', bold:true, color:{argb:'FFFFFFFF'} };
    c.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FF315783'}};
  });
  cabecera.forEach((etiqueta,i) => {
    const muestra = filas.slice(0,100).map(f => String(f[i] ?? '').length);
    h.getColumn(i+1).width = Math.min(65, Math.max(13,etiqueta.length+2,...muestra.map(n=>n+2)));
  });
  h.autoFilter = {from:{row:3,column:1},to:{row:3,column:cabecera.length}};
  h.pageSetup = {orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:3'};
  return h;
}

async function empresas(agregar, anio, mes, fin) {
  const inicio = new Date(Date.UTC(anio,0,1));
  const [lista, planillas, bajas, cierres] = await Promise.all([
    prisma.empresa.findMany({where:{fechaAfiliacion:{lt:fin}}, select:{id:true,razonSocial:true,tipoEmpleador:true,
      regionalPatronal:true,numeroPatronal:true,fechaAfiliacion:true,estado:true},orderBy:{razonSocial:'asc'}}),
    prisma.planillaCotizacion.findMany({where:{periodoGestion:{gte:anio-6,lte:anio}},
      select:{empresaId:true,periodoGestion:true,periodoMes:true}}),
    prisma.bajaTemporalEmpleador.findMany({where:{fecha:{lt:fin}},select:{fecha:true,codigoRegional:true,empresaId:true},orderBy:{fecha:'asc'}}),
    prisma.loteDesvinculacion.findMany({where:{estado:'EMPRESA_DESAFILIADA',procesadoEn:{lt:fin}},select:{empresaId:true,procesadoEn:true}}),
  ]);
  const regiones = [...new Set([...regionales.values(),...lista.map(regionalEmpresa)])];
  const nuevas = lista.filter(e=>e.fechaAfiliacion.getUTCFullYear()===anio);
  const pagos = new Map();
  for (const p of planillas) {
    if (!pagos.has(p.empresaId)) pagos.set(p.empresaId,new Set());
    pagos.get(p.empresaId).add(p.periodoGestion*100+p.periodoMes);
  }
  const cotiza = (e,y,m) => pagos.get(e.id)?.has(y*100+m);
  const mensuales = regiones.map(r=>Array.from({length:mes},(_,i)=>nuevas.filter(e=>regionalEmpresa(e)===r && e.fechaAfiliacion.getUTCMonth()===i).length));
  const columnas = ['Regional',...meses.slice(0,mes),'Total','T1','T2','T3','T4','S1','S2'];
  function periodo(r, v) {
    const partes = (n) => Array.from({length:12/n},(_,i)=>i*n<mes ? sumar(v.slice(i*n,(i+1)*n)) : null);
    return [r,...v,sumar(v),...partes(3),...partes(6)];
  }
  agregar('A Empresas nuevas','Afiliación mensual de empresas nuevas',columnas,[
    ...regiones.map((r,i)=>periodo(r,mensuales[i])),periodo('TOTAL',meses.slice(0,mes).map((_,i)=>sumar(mensuales.map(v=>v[i]))))]);
  agregar('B Nómina de empresas','Lista de nuevas empresas',['Regional','Razón social','Fecha de ingreso','Tipo de empresa','N.º patronal'],
    nuevas.map(e=>[regionalEmpresa(e),e.razonSocial,e.fechaAfiliacion.toISOString().slice(0,10),e.tipoEmpleador,e.numeroPatronal]));
  const cerradas = new Map(cierres.map(c=>[c.empresaId,c.procesadoEn]));
  const temporales = new Map(bajas.map(b=>[b.empresaId,b.fecha]));
  const indiceMes = f => f.getUTCFullYear()*12 + f.getUTCMonth();
  const indiceCorte = anio*12 + mes-1;
  const pendientes = lista.filter(e=>!cerradas.has(e.id) && !cotiza(e,anio,mes)).map(e=>{
    const declarados = [...(pagos.get(e.id) || [])].filter(p=>p<=anio*100+mes);
    const ultimo = declarados.length ? Math.max(...declarados) : null;
    const desde = ultimo ? Math.floor(ultimo/100)*12 + ultimo%100 : indiceMes(e.fechaAfiliacion);
    const mesesSinPlanilla = Math.max(0, indiceCorte-desde+1);
    const bajaTemporal = temporales.get(e.id);
    const temporal = bajaTemporal && (!ultimo || indiceMes(bajaTemporal)>=desde);
    const grupo = temporal ? 'Baja temporal registrada' : mesesSinPlanilla>3 ? 'Más de 3 meses sin planilla' : 'Otros casos';
    return {e,grupo,mesesSinPlanilla,bajaTemporal};
  });
  const contarPendientes = (r,g) => pendientes.filter(p=>regionalEmpresa(p.e)===r && p.grupo===g).length;
  agregar('C Resumen','Empleadores registrados hasta el corte',['Regional','Registradas','Nuevas','Bajas definitivas registradas del período','Bajas temporales registradas del período','Más de 3 meses sin planilla','Con planilla del mes'],
    regiones.map(r=>[r,lista.filter(e=>regionalEmpresa(e)===r).length,nuevas.filter(e=>regionalEmpresa(e)===r).length,
      lista.filter(e=>regionalEmpresa(e)===r && cerradas.get(e.id)>=inicio).length,
      bajas.filter(b=>b.fecha>=inicio && (regionales.get(b.codigoRegional)||'SIN REGIONAL')===r).length,
      contarPendientes(r,'Más de 3 meses sin planilla'),lista.filter(e=>regionalEmpresa(e)===r && cotiza(e,anio,mes)).length]));
  const grupos = ['Baja temporal registrada','Más de 3 meses sin planilla','Otros casos'];
  agregar('D Inactivas','Empleadores pendientes de verificación por Cotizaciones',['Regional',...grupos,'Total'],
    regiones.map(r=>{ const cantidades=grupos.map(g=>contarPendientes(r,g)); return [r,...cantidades,sumar(cantidades)]; }));
  agregar('E Nómina inactivas','Empleadores sin planilla en el mes · mora sujeta a conciliación de pagos',['Regional','Tipo','Empleador','N.º patronal','Clasificación','Fecha de baja temporal registrada','Meses consecutivos sin planilla','Observaciones'],
    pendientes.map(({e,grupo,mesesSinPlanilla,bajaTemporal})=>[regionalEmpresa(e),e.tipoEmpleador,e.razonSocial,e.numeroPatronal,grupo,bajaTemporal?.toISOString().slice(0,10),mesesSinPlanilla,null]));
  const serie = (grupo) => meses.slice(0,mes).map((_,i)=>grupo.filter(e=>cotiza(e,anio,i+1)).length);
  agregar('F Cotizantes','Empleadores con planilla por mes devengado',['Regional','Diciembre '+(anio-1),...meses.slice(0,mes)],
    regiones.map(r=>[r,lista.filter(e=>regionalEmpresa(e)===r && cotiza(e,anio-1,12)).length,...serie(lista.filter(e=>regionalEmpresa(e)===r))]));
  const tipos = [...new Set(lista.map(e=>e.tipoEmpleador))].sort();
  function desglose(grupo,y,m) {
    const limite = new Date(Date.UTC(y,m,1));
    const registradas = grupo.filter(e=>e.fechaAfiliacion<limite && (!cerradas.has(e.id) || cerradas.get(e.id)>=limite));
    const declaran = registradas.filter(e=>cotiza(e,y,m)).length;
    return [declaran,registradas.length-declaran,registradas.length];
  }
  const gruposTipo = regiones.flatMap(r=>tipos.map(t=>({r,t,grupo:lista.filter(e=>regionalEmpresa(e)===r && e.tipoEmpleador===t)})));
  agregar('G Cotizantes por tipo','Declaraciones por regional y tipo de empleador',['Regional','Tipo','Mes','Con planilla','Sin planilla en los registros consultados','Total con afiliación abierta'],
    gruposTipo.flatMap(({r,t,grupo})=>meses.slice(0,mes).map((m,i)=>[r,t,m,...desglose(grupo,anio,i+1)])));
  const anios = Array.from({length:7},(_,i)=>anio-6+i);
  agregar('H Comparativo','Empleadores en el mismo mes de cada gestión',['Regional','Tipo','Gestión','Con planilla','Sin planilla en los registros consultados','Total con afiliación abierta'],
    gruposTipo.flatMap(({r,t,grupo})=>anios.map(y=>[r,t,y,...desglose(grupo,y,mes)])));
  agregar('I Contraste regional','Conciliación con información remitida por las regionales',['Regional',...anios.slice(1).map(String),'Cifra remitida por regional','Diferencia'],
    regiones.map((r,i)=>[r,...anios.slice(1).map(y=>lista.filter(e=>regionalEmpresa(e)===r && cotiza(e,y,mes)).length),null,{formula:'IF(ISNUMBER(H'+(i+4)+'),G'+(i+4)+'-H'+(i+4)+',"")'}]));
}

// En un cambio de empleador, INACTIVA guarda el último día cubierto.
function finExclusivo(periodo) {
  if (!periodo.fechaFin) return Infinity;
  return periodo.fechaFin.getTime() + (periodo.estado==='INACTIVA' ? 86400000 : 0);
}

async function poblacion(agregar, anio, mes, fin) {
  const [afiliaciones, vinculos] = await Promise.all([
    prisma.afiliacion.findMany({where:{fechaInicio:{lt:fin},estado:{in:['ACTIVA','DESAFILIADA','INACTIVA']}},
      select:{personaId:true,regional:true,condicion:true,estado:true,fechaInicio:true,fechaFin:true,empleador:{select:{tipoEmpleador:true}}},
      orderBy:[{fechaInicio:'desc'},{id:'desc'}]}),
    prisma.relacionFamiliar.findMany({where:{fechaInicio:{lt:fin},estado:{in:['VALIDADA','TERMINADA','BAJA']}},
      select:{titularPersonaId:true,beneficiarioPersonaId:true,fechaInicio:true,fechaFin:true},orderBy:[{fechaInicio:'desc'},{id:'desc'}]}),
  ]);
  const clasificar = a => ({
    regional: regionales.get(a.regional?.trim()) || normalizarRegional(a.regional)?.toUpperCase() || 'SIN REGIONAL',
    sector: a.condicion==='RENTISTA' ? 'Pasivo' : 'Activo',
    tipo: a.empleador?.tipoEmpleador || 'Sin clasificación',
  });
  function corte(y,m) {
    const fecha = new Date(Date.UTC(y,m,0));
    const vigente = f => f.fechaInicio<=fecha && (!f.fechaFin || finExclusivo(f)>fecha);
    const personas = new Map(), grupos = new Map();
    function agregar(id,a,beneficiario) {
      if(personas.has(id)) return;
      personas.set(id,a);
      const {regional,sector,tipo} = clasificar(a);
      const clave = JSON.stringify([regional,sector,tipo]);
      if (!grupos.has(clave)) grupos.set(clave,{regional,sector,tipo,t:0,b:0});
      grupos.get(clave)[beneficiario?'b':'t']++;
    }
    for(const a of afiliaciones) if(vigente(a)) agregar(a.personaId,a,false);
    const titulares = new Map(personas);
    for(const v of vinculos) if(vigente(v) && titulares.has(v.titularPersonaId)) agregar(v.beneficiarioPersonaId,titulares.get(v.titularPersonaId),true);
    return [...grupos.values()];
  }
  const serie = meses.slice(0,mes).map((_,i)=>corte(anio,i+1));
  const anios = Array.from({length:7},(_,i)=>anio-6+i);
  const historia = anios.map(y=>y===anio?serie[mes-1]:corte(y,mes));
  const actual = serie[mes-1];
  const regiones = [...new Set([...regionales.values(), ...serie.flat().map(f=>f.regional), ...historia.flat().map(f=>f.regional)])];
  const contar = (filas,r) => filas.filter(f=>f.regional===r).reduce((v,f)=>[v[0]+f.t,v[1]+f.b],[0,0]);
  const porTitular = new Map(), periodos = new Map();
  function periodo(id, inicio, final, af, beneficiario) {
    if (inicio >= final) return;
    if (!periodos.has(id)) periodos.set(id, []);
    periodos.get(id).push({inicio, final, af, beneficiario});
  }
  for (const a of afiliaciones) {
    if (!porTitular.has(a.personaId)) porTitular.set(a.personaId,[]);
    porTitular.get(a.personaId).push(a);
    periodo(a.personaId,+a.fechaInicio,finExclusivo(a),a,false);
  }
  for (const v of vinculos) {
    for (const a of porTitular.get(v.titularPersonaId) || []) {
      periodo(v.beneficiarioPersonaId,Math.max(+a.fechaInicio,+v.fechaInicio),
        Math.min(finExclusivo(a),finExclusivo(v)),a,true);
    }
  }
  const movimientos = new Map();
  function anotar(fecha, p, evento) {
    if (!Number.isFinite(fecha)) return;
    const dia = new Date(fecha);
    if (dia.getUTCFullYear()!==anio || dia>=fin) return;
    const { regional, sector } = clasificar(p.af);
    const clave = JSON.stringify([regional,sector,dia.getUTCMonth()]);
    if (!movimientos.has(clave)) movimientos.set(clave,{altas:[0,0],bajas:[0,0]});
    movimientos.get(clave)[evento][p.beneficiario?1:0]++;
    if (!regiones.includes(regional)) regiones.push(regional);
  }
  for (const tramos of periodos.values()) {
    let ultimo;
    for (const p of tramos.sort((a,b)=>a.inicio-b.inicio || Number(a.beneficiario)-Number(b.beneficiario))) {
      if (!ultimo || p.inicio>ultimo.final) {
        if (ultimo) anotar(ultimo.final,ultimo,'bajas');
        anotar(p.inicio,p,'altas');
        ultimo = p;
      } else if (p.final>ultimo.final) ultimo = p;
    }
    if (ultimo) anotar(ultimo.final,ultimo,'bajas');
  }
  const sectores = ['Activo','Pasivo'];
  const porSector = (r,s,filas) => contar(filas.filter(f=>f.sector===s),r);
  const movimiento = (r,s,i) => movimientos.get(JSON.stringify([r,s,i])) || {altas:[0,0],bajas:[0,0]};
  agregar('J Población asegurada','Población al corte y cotejo externo',['Regional','Titulares activos','Beneficiarios activos','Titulares pasivos','Beneficiarios pasivos','Total INTEGRA','Total SIGMED','Diferencia'],
    regiones.map((r,i)=>[r,...sectores.flatMap(s=>porSector(r,s,actual)),sumar(contar(actual,r)),null,{formula:'IF(ISNUMBER(G'+(i+4)+'),F'+(i+4)+'-G'+(i+4)+',"")'}]));
  const inicial = corte(anio-1,12);
  agregar('K Altas por mes','Altas a la cobertura por mes y sector',['Regional','Sector','Período','Titulares','Beneficiarios','Total'],
    regiones.flatMap(r=>sectores.flatMap(s=>{
      const previos = porSector(r,s,inicial);
      const altas = meses.slice(0,mes).map((m,i)=>movimiento(r,s,i).altas);
      const fila = (periodo,v) => [r,s,periodo,...v,sumar(v)];
      const consolidar = (nombre,n) => Array.from({length:Math.ceil(mes/n)},(_,i)=>{
        const periodo = altas.slice(i*n,(i+1)*n);
        return fila(nombre+' '+(i+1),[0,1].map(k=>sumar(periodo.map(v=>v[k]))));
      });
      return [fila('Vigentes a diciembre de '+(anio-1),previos),...altas.map((v,i)=>fila(meses[i],v)),
        ...consolidar('Trimestre',3),...consolidar('Semestre',6),...consolidar('Altas de la gestión al corte',12)];
    })));
  agregar('L Población al corte','Movimientos de la gestión y población vigente al cierre',['Regional','Sector','Altas titulares','Altas beneficiarios','Bajas titulares','Bajas beneficiarios','Vigentes titulares','Vigentes beneficiarios','Total vigente'],
    regiones.flatMap(r=>sectores.map(s=>{
      const v = porSector(r,s,actual);
      const movs = meses.slice(0,mes).map((_,i)=>movimiento(r,s,i));
      return [r,s,...['altas','bajas'].flatMap(evento=>[0,1].map(tipo=>sumar(movs.map(m=>m[evento][tipo])))),...v,sumar(v)];
    })));
  const tipos = [...new Set(historia.flat().map(f=>f.tipo))];
  agregar('M Comparativo','Población protegida al mismo mes de cada gestión',['Regional','Tipo','Población',...anios.map(String)],
    regiones.flatMap(r=>tipos.flatMap(t=>['Titulares','Beneficiarios'].map((grupo,i)=>[r,t,grupo,...historia.map(filas=>contar(filas.filter(f=>f.tipo===t),r)[i])]))));
  agregar('N Contraste regional','Conciliación con población reportada por cada regional',['Regional',...anios.slice(1).map(String),'Cifra remitida por regional','Diferencia'],
    regiones.map((r,i)=>[r,...historia.slice(1).map(filas=>sumar(contar(filas,r))),null,{formula:'IF(ISNUMBER(H'+(i+4)+'),G'+(i+4)+'-H'+(i+4)+',"")'}]));
}

async function construir({tipo,gestion,mes}, agregar) {
  const anio = Number(gestion), m = Number(mes);
  const hoy = new Intl.DateTimeFormat('en-CA',{timeZone:'America/La_Paz',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if (!['empresas','afiliados'].includes(tipo) || !Number.isInteger(anio) || anio<1900 || anio>2100 ||
      !Number.isInteger(m) || m<1 || m>12 || anio*100+m>Number(hoy.slice(0,7).replace('-',''))) throw new ApiError(400,'periodo_invalido','Revise la gestión y el mes');
  const req = solicitudActual();
  const alcance = !req || (esSesionPrincipal(req) && !req.sedeOperacionId) ? 'Consolidado de la base' : 'Alcance de la sede de la sesión';
  const descripcion = 'Gestión ' + anio + ' · Corte a ' + meses[m-1] + ' · ' + alcance + ' · Fuente: registros disponibles en INTEGRA. Las planillas son declaraciones.';
  await (tipo==='empresas'?empresas:poblacion)((...args) => agregar(descripcion, ...args),anio,m,new Date(Date.UTC(anio,m,1)));
}

async function tablas(query) {
  const cuadros = [];
  await construir(query, (_descripcion, nombre, titulo, columnas, filas) => {
    cuadros.push({ nombre, titulo, columnas, filas: filas.map(fila => fila.map(valor =>
      valor && typeof valor === 'object' && 'formula' in valor ? valor.result ?? null : valor ?? null
    )) });
  });
  return cuadros;
}

async function generar(query) {
  const libro = new ExcelJS.Workbook();
  await construir(query, (descripcion, ...args) => {
    libro.subject = descripcion;
    hoja(libro, ...args);
  });
  return libro.xlsx.writeBuffer();
}
module.exports = { generar, tablas };
