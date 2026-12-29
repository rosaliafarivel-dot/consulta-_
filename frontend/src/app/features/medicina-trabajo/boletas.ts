import { escaparImpresion as e, imprimirDocumento } from '../enfermeria/print-document';
import { fechaCorta as corta, hojaEnPantalla } from './formato';
import { Examen } from './medicina-trabajo.service';
import { LAB_CONTROL, TRAMITES } from './tramites';


const ESTILOS = `
  @page{size:5.5in 8.5in;margin:7mm}
  body{font-size:9.5px;color:#111}
  .boleta{break-after:page}.boleta:last-child{break-after:auto}
  .cab{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;padding-bottom:6px;border-bottom:1.5px solid #1d315d}
  .cab img{width:92px;max-height:34px;object-fit:contain}
  .cab div{display:grid;gap:2px;line-height:1.2}.cab strong{font-size:10px;color:#1d315d}.cab .nro{text-align:right;font-size:9px}
  .repro{margin:5px 0 0;padding:3px;background:#b3261e;color:#fff;text-align:center;font-weight:700}
  .pac{width:100%;margin-top:7px;border-collapse:collapse}.pac th,.pac td{border:1px solid #999;padding:3px 5px;text-align:left}.pac th{width:84px;font-size:8.5px}
  h1{margin:9px 0 7px;color:#1d315d;font-size:11.5px;line-height:1.3;text-align:center;text-decoration:underline}
  .cita{display:grid;grid-template-columns:1fr 1fr;margin:7px 0;border:1px solid #1d315d;text-align:center}.cita span{padding:5px}.cita span+span{border-left:1px solid #1d315d}
  p{margin:3px 0;line-height:1.35}h2{margin:7px 0 2px;color:#1d315d;font-size:9.5px}ol{margin:0;padding-left:15px;text-align:justify;line-height:1.35}li{margin-bottom:2px}
  .aviso{margin-top:7px;padding:5px 7px;border:1px solid #b26a00;background:#fff8ec;text-align:justify}
  .firma{width:190px;margin:38px auto 0;padding-top:3px;border-top:1px solid #333;text-align:center;line-height:1.35}.dos{display:flex;gap:24px;margin-top:40px}
  ${hojaEnPantalla('.boleta', '5.5in', '8.5in', '7mm')}`;

const documento = (x: Examen): string => TRAMITES.find(t => t.tipo === x.tipo)?.documento ?? '';

function hoja(x: Examen, titulo: string, fechaTexto: string, horario: string, lugar: [string, string][], pasos: string[], requiere = ''): string {
  const c = x.configuracion;
  const control = x.tipo === 'CONTROL';
  const datos = lugar.filter(([, valor]) => valor).map(([nombre, valor]) => `<p><b>${nombre}:</b> ${e(valor)}</p>`).join('');
  return `<section class="boleta">
    <header class="cab"><img src="${new URL('assets/brand/integra-logo.png', document.baseURI).href}" alt="INTEGRA">
      <div><strong>CAJA DE SALUD DE CAMINOS Y R.A.</strong><span>UNIDAD DE MEDICINA DEL TRABAJO</span><b>${documento(x)}</b></div>
      <div class="nro">${control ? `<span><b>N°:</b> ${x.id}</span>` : `<span><b>No. Rec.:</b> ${e(x.nro_recibo)}</span><span><b>SIGEP:</b> ${e(x.nro_sigep)}</span>`}<span><b>Fecha:</b> ${corta(x.fecha_solicitud)}</span></div></header>
    ${x.reprogramado ? `<div class="repro">${control ? 'CONTROL' : 'EXAMEN'} REPROGRAMADO</div>` : ''}
    <table class="pac"><tr><th>NOMBRE</th><td colspan="3">${e(x.nombre)}</td></tr>
      <tr><th>EDAD / F. NAC.</th><td colspan="3">${x.edad} años (${corta(x.fecha_nacimiento)})</td></tr>
      <tr><th>EMPRESA</th><td colspan="3">${e(x.empresa)}</td></tr>
      <tr><th>SEXO</th><td>${x.sexo === 'F' ? 'Femenino' : 'Masculino'}</td><th>TELÉFONO</th><td>${e(x.telefono)}</td></tr>
      ${control ? `<tr><th>HISTORIA CLÍNICA</th><td>${e(x.nro_historia)}</td><th>MATRÍCULA</th><td>${e(x.matricula)}</td></tr>` : ''}</table>
    <h1>${titulo}</h1>
    <div class="cita"><span>${fechaTexto}: <b>${corta(x.fecha_programada)}</b></span><span>HORARIO: <b>${e(horario)}</b></span></div>
    ${requiere ? `<p><b>REQUIERE:</b> ${e(requiere)}</p>` : ''}${datos}
    <h2>PROCEDIMIENTO</h2><ol>${pasos.map(p => `<li>${p}</li>`).join('')}</ol>
    <div class="cita"><span>FECHA DEL EXAMEN MÉDICO: <b>${corta(x.fecha_revision ?? x.fecha_programada)}</b></span><span>HORARIO: <b>${e(x.hora)}</b> · FICHA <b>${x.ficha}</b></span></div>
    ${c.dir_medicina ? `<p><b>DIRECCIÓN:</b> ${e(c.dir_medicina)}</p>` : ''}
    <h2>INDICACIONES</h2><p>El/la solicitante debe sacar una <b>fotocopia simple</b> del presente documento para su respaldo y fines consiguientes.</p>
    <div class="aviso"><b>Orden válida solo para la fecha programada y horarios establecidos.</b>${control ? '' : ' De incumplir en fechas, horarios y procedimientos, genera el pago de un nuevo examen y estudios por parte de él/la causante, y obligará a una nueva programación.'}</div>
    <div class="firma">${e(x.creado_por)}<br><b>PROGRAMADOR(A)</b>${x.matricula_programador ? `<br>Mat. Prof.: ${e(x.matricula_programador)}` : ''}</div>
  </section>`;
}

const TITULO_LAB: Record<string, string> = {
  PRE: 'SOLICITUD DE HEMOGRAMA COMPLETO — GLICEMIA — VDRL (RPR) — CREATININA — GRUPO SANGUÍNEO — EXAMEN GRAL. DE ORINA',
  POST: 'SOLICITUD DE HEMOGRAMA — GLICEMIA — VDRL (RPR) — CREATININA — EXAMEN GRAL. DE ORINA',
  CONTROL: 'SOLICITUD DE SERVICIO DE LABORATORIO CLÍNICO — CONTROL PERIÓDICO DE SALUD',
};

/** Los análisis marcados en el control; si no se marcó ninguno, todos. */
function requeridos(x: Examen): string {
  if (x.tipo !== 'CONTROL') return '';
  const marcas = x as unknown as Record<string, boolean>;
  const lista = [...LAB_CONTROL.filter(([k]) => marcas[k]).map(([, nombre]) => nombre), x.lab_otro].filter(Boolean);
  return (lista.length ? lista : LAB_CONTROL.map(([, nombre]) => nombre)).join(' — ');
}

export function boletaLaboratorio(x: Examen): string {
  const c = x.configuracion;
  return hoja(x, TITULO_LAB[x.tipo], 'FECHA DEL LABORATORIO', c.horario_laboratorio,
    [['Dirección del Laboratorio', c.dir_laboratorio], ['Teléfono del Laboratorio', c.tel_laboratorio]], [
      'El/la solicitante debe apersonarse al Laboratorio Clínico en <b>COMPLETO AYUNO</b> (mínimo 12 horas) para la toma de muestra de sangre, llevando su muestra de orina en la fecha y hora indicada.',
      '<b>RECOLECCIÓN DE LA PRIMERA ORINA DE LA MAÑANA:</b> Previo aseo genital (solo con agua), desechar el primer chorro de orina y luego recolectar en un frasco (adquirido de una farmacia) hasta medio vaso, tapar el frasco sin contaminar e identificar con nombre y apellidos.',
      'A los 5 días hábiles después de haber dejado las muestras de sangre y orina en el Laboratorio, presentarse a la Unidad de Medicina del Trabajo para la Revisión Médica, portando su documento de identidad.',
    ], requeridos(x));
}

export function boletaRayosX(x: Examen): string {
  const c = x.configuracion;
  return hoja(x, 'SOLICITUD DE RX PA DE TÓRAX', 'FECHA DEL EXAMEN DE RAYOS X', c.horario_rayos_x,
    [['Dirección de Imagenología', c.dir_rayos_x], ['Teléfono de Imagenología', c.tel_rayos_x]], [
      'El/la solicitante debe apersonarse en la fecha y hora indicadas.',
      'En caso de embarazo o sospecha del mismo, la solicitante debe comunicar a Programación de Medicina del Trabajo y <b>NO debe realizarse</b> la placa de tórax.',
      'A los 5 días hábiles debe haberse realizado la placa de tórax. Presentarse en la Unidad de Medicina del Trabajo para la Revisión Médica portando su documento de identidad.',
    ]);
}

/** Imprime, en media carta, las boletas que correspondan al examen. */
export function imprimirBoletas(x: Examen, cuales: { laboratorio: boolean; rayosX: boolean }): boolean {
  const hojas = [cuales.laboratorio && x.laboratorio ? boletaLaboratorio(x) : '', cuales.rayosX && x.rayos_x ? boletaRayosX(x) : ''].join('');
  return Boolean(hojas) && imprimirDocumento('Boletas de Medicina del Trabajo', hojas, 'portrait', ESTILOS);
}

export function boletaInterconsulta(x: Examen): string {
  const fila = (a: string, b: string, c: string, d: string) => `<tr><th>${a}</th><td>${e(b)}</td><th>${c}</th><td>${e(d)}</td></tr>`;
  return `<section class="boleta"><header class="cab"><img src="${new URL('assets/brand/integra-logo.png', document.baseURI).href}" alt="INTEGRA">
      <div><strong>CAJA DE SALUD DE CAMINOS Y R.A.</strong><span>UNIDAD DE MEDICINA DEL TRABAJO</span><b>CONTROL PERIÓDICO DE SALUD</b></div><div class="nro"><span><b>N°:</b> ${x.id}</span><span><b>Fecha:</b> ${corta(x.fecha_solicitud)}</span></div></header>
    <h1>BOLETA DE INTERCONSULTA</h1>
    <table class="pac"><tr><th>NOMBRE COMPLETO</th><td colspan="3">${e(x.nombre)}</td></tr>${fila('EDAD', `${x.edad} años`, 'FECHA NAC.', corta(x.fecha_nacimiento))}${fila('SEXO', x.sexo === 'F' ? 'Femenino' : 'Masculino', 'MATRÍCULA', x.matricula)}
      <tr><th>EMPRESA</th><td colspan="3">${e(x.empresa)}</td></tr>${fila('ESPECIALIDAD', x.especialidad, 'FECHA PROGRAMADA', corta(x.fecha_programada))}</table>
    <h2>MOTIVO DE INTERCONSULTA</h2><p>Evaluación de especialidad ${e(x.especialidad)}</p>
    <div class="dos"><div class="firma">Firma y sello<br>Médico solicitante</div><div class="firma">Firma<br>Especialista</div></div></section>`;
}

export function imprimirInterconsulta(x: Examen): boolean { return imprimirDocumento('Boleta de interconsulta', boletaInterconsulta(x), 'portrait', ESTILOS); }
