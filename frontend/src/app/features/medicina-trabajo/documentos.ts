import { escaparImpresion as e, imprimirDocumento } from '../enfermeria/print-document';
import { fechaCorta, fueraDeRango, hojaEnPantalla, valorDe } from './formato';
import { Campo, Certificado, InformeAbierto, Paciente, Reporte, Signos } from './medicina-trabajo.service';

/** [clave de la valoración, etiqueta, valor con su unidad]. */
export const SIGNOS: [string, string, (s: Signos) => string][] = [
  ['peso', 'Peso', s => `${s.peso} kg`], ['talla', 'Talla', s => `${s.talla} m`], ['imc', 'IMC', s => `${s.imc}`], ['presion', 'Presión arterial', s => `${s.sistolica}/${s.diastolica} mmHg`],
  ['cardiaca', 'Frec. cardíaca', s => `${s.cardiaca} lpm`], ['respiratoria', 'Frec. respiratoria', s => `${s.respiratoria} rpm`], ['temperatura', 'Temperatura', s => `${s.temperatura} °C`], ['saturacion', 'Sat. O₂', s => `${s.saturacion} %`],
];

const LARGA = new Intl.DateTimeFormat('es-BO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fechaLarga = (fecha: string): string => LARGA.format(new Date(`${fecha}T00:00:00Z`));
const sexo = (p: Paciente): string => (p.sexo === 'F' ? 'Femenino' : 'Masculino');
const doctor = (nombre: string): string => `Dr./Dra. ${e(nombre)}`;

const BASE = `
  body{font-size:11px;line-height:1.35;color:#111}
  .cab{display:grid;grid-template-columns:130px 1fr 130px;gap:10px;align-items:center;padding-bottom:7px;border-bottom:2px solid #1d315d;text-align:center}
  .cab img{width:120px;max-height:46px;object-fit:contain}.cab strong{display:block;color:#1d315d;font-size:13px}.cab small{font-size:10px;text-align:right}
  h1{margin:12px 0 10px;color:#1d315d;font-size:15px;text-align:center}
  h2{margin:11px 0 4px;padding:3px 6px;background:#e9edf5;color:#1d315d;font-size:11.5px;break-after:avoid}
  .datos{display:grid;grid-template-columns:repeat(3,1fr);gap:3px 14px}.datos .todo{grid-column:1/-1}.datos div,p{margin:0;overflow-wrap:anywhere;white-space:pre-line}
  table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:3px 5px;text-align:left;vertical-align:top}th{background:#f3f5f9;font-size:9.5px}thead{display:table-header-group}tr{break-inside:avoid}
  .n{text-align:right}.conclusion{margin-top:10px;padding:7px;border:1.5px solid #1d315d;font-size:13px;font-weight:700;text-align:center;break-inside:avoid}
  .firmas{display:flex;justify-content:space-around;gap:40px;margin-top:62px;break-inside:avoid}.firmas div{width:230px;padding-top:4px;border-top:1px solid #333;text-align:center}
  .fuera{color:#b3261e;font-weight:700}.pie{margin-top:14px;color:#444;font-size:9.5px}`;

const enHoja = (contenido: string): string => `<main class="hoja">${contenido}</main>`;
const cabecera = (derecha = ''): string => `<header class="cab"><img src="${new URL('assets/brand/integra-logo.png', document.baseURI).href}" alt="INTEGRA">
  <div><strong>CAJA DE SALUD DE CAMINOS Y R.A.</strong>UNIDAD DE MEDICINA DEL TRABAJO</div><small>${derecha}</small></header>`;
const dato = (etiqueta: string, valor: unknown, todo = false): string => (valor ? `<div${todo ? ' class="todo"' : ''}><b>${e(etiqueta)}:</b> ${e(valor)}</div>` : '');
const caja = (contenido: string): string => `<div class="datos">${contenido}</div>`;
const tabla = (columnas: string[], filas: string[]): string => `<table><thead><tr>${columnas.map(k => `<th>${e(k)}</th>`).join('')}</tr></thead><tbody>${filas.join('')}</tbody></table>`;
const firma = (nombre: string, detalle: string[]): string => `<div>${nombre}${detalle.filter(Boolean).map(d => `<br>${e(d)}`).join('')}</div>`;

/** Los campos con algo escrito; los textos largos ocupan todo el ancho. */
const campos = (lista: Campo[], datos: Record<string, unknown>): string =>
  caja(lista.map(f => dato(f.etiqueta, f.tipo === 'fecha' ? fechaCorta(datos[f.clave] as string) : valorDe(f, datos[f.clave]), f.tipo === 'area')).join(''));

/** Una sección sin nada escrito lo dice, en lugar de quedar en blanco. */
const oSinRegistros = (contenido: string): string => (contenido === caja('') ? '<p>Sin registros.</p>' : contenido);

// ── Certificados ─────────────────────────────────────────────────

const TITULOS: Record<string, string> = {
  PRE: 'CERTIFICADO DE EXAMEN MÉDICO DE INGRESO', POST: 'CERTIFICADO DE EXAMEN MÉDICO DE RETIRO', CONTROL: 'CERTIFICADO DE CONTROL PERIÓDICO DE SALUD OCUPACIONAL',
  INVALIDEZ: 'RESUMEN CLÍNICO OCUPACIONAL PARA ACCEDER AL SEGURO DE LARGO PLAZO', PUESTO: 'EVALUACIÓN MÉDICA FRENTE AL PUESTO DE TRABAJO',
};

const seccionDe = (x: Certificado, clave: string): Campo[] => x.secciones.find(s => s.clave === clave)?.campos ?? [];
const signosDe = (x: Certificado, extra = ''): string => (x.signos ? caja(SIGNOS.map(([, etiqueta, valor]) => dato(etiqueta, valor(x.signos as Signos))).join('') + extra) : '<p>Sin registro.</p>');

function laborales(x: Certificado): string {
  const { columnas, riesgos } = x.laboral;
  if (!x.documento.laborales.length) return '<p>Sin registros.</p>';
  return tabla([...columnas.map(k => k[1]), ...riesgos.map(r => r[1])], x.documento.laborales.map(l =>
    `<tr>${columnas.map(([k]) => `<td>${e(l[k])}</td>`).join('')}${riesgos.map(([k]) => `<td>${l[k] ? 'X' : ''}</td>`).join('')}</tr>`));
}

const diagnosticos = (x: Certificado): string => x.documento.diagnosticos.map((d, i) =>
  `<p>${i + 1}. ${d.codigo ? `<b>${e(d.codigo)}</b> ` : ''}${e(d.descripcion)}${d.observacion ? `. ${e(d.observacion)}` : ''}</p>`).join('') || '<p>Sin registros.</p>';

const firmaMedico = (x: Certificado): string =>
  `<div class="firmas">${firma(doctor(x.documento.medico), [x.documento.especialidad, x.documento.matricula ? `Mat. Prof.: ${x.documento.matricula}` : ''])}</div>`;

function certificado(x: Certificado): string {
  const { paciente: p, documento: d } = x;
  const habitos = d.datos;
  const habito = (nombre: string, clave: string, extra = '') => `<tr><td>${nombre}</td><td>${e(habitos[`${clave}_frecuencia`])}</td><td>${e(habitos[`${clave}_anios`])}</td><td>${e(extra)}</td></tr>`;
  const conclusion = x.conclusiones.find(([k]) => k === d.conclusion)?.[1] ?? '';
  const partes: [string, string][] = [
    ['DATOS DEL PACIENTE', caja([
      dato('Nombre', p.nombre), dato('Edad', `${p.edad} años`), dato('Sexo', sexo(p)), dato('Fecha de nacimiento', fechaCorta(p.fecha_nacimiento)), dato('Estado civil', x.signos?.estado_civil_texto), dato('Matrícula', p.tipo === 'PRE' ? '' : p.matricula),
      dato('Empresa', p.empresa), dato('Fecha del examen', fechaCorta(d.fecha_examen)),
    ].join('')) + campos(seccionDe(x, 'datos'), d.datos)],
    ['ANTECEDENTES PERSONALES PATOLÓGICOS', campos(seccionDe(x, 'patologicos'), d.datos)],
    ['ANTECEDENTES PERSONALES NO PATOLÓGICOS', tabla(['Hábito', 'Frecuencia', 'Años de exposición', 'Descripción'], [habito('Alcohol', 'alcohol'), habito('Cigarrillo', 'cigarrillo'), habito('Drogas', 'drogas', habitos['drogas_descripcion'])])
      + caja(dato('Otros hábitos', habitos['otros_habitos'], true) + dato('Deportes', habitos['deportes'], true))],
    ['RECORD LABORAL', laborales(x)],
    ['SIGNOS VITALES', signosDe(x)],
    ...(p.sexo === 'F' ? [['ANTECEDENTES GINECOLÓGICOS', campos(seccionDe(x, 'ginecologicos'), d.datos)] as [string, string]] : []),
    ['EXAMEN FÍSICO', campos(seccionDe(x, 'fisico'), d.datos)],
    ['IMPRESIÓN DIAGNÓSTICA Y RECOMENDACIONES', diagnosticos(x) + campos(seccionDe(x, 'final'), d.datos)],
  ];
  return `${cabecera(`N° ${p.id}`)}<h1>${TITULOS[p.tipo]}</h1>${partes.map(([t, c]) => `<h2>${t}</h2>${oSinRegistros(c)}`).join('')}
    ${p.tipo === 'PRE' ? `<div class="conclusion">CONCLUSIÓN: ${e(conclusion)}</div>` : ''}${firmaMedico(x)}`;
}

function incapacidad(x: Certificado): string {
  const { paciente: p, documento: d } = x;
  const v = d.datos;
  const invalidez = p.tipo_solicitud !== 'PUESTO';
  const de = (clave: string) => campos(seccionDe(x, clave), v);
  const parrafo = (clave: string) => `<p>${e(v[clave]) || 'Sin registros.'}</p>`;
  const gineco: [string, string][] = p.sexo === 'F' ? [['ANTECEDENTES GINECOOBSTÉTRICOS', de('ginecologicos')]] : [];
  const generales = seccionDe(x, 'datos');
  const texto = (clave: string) => { const f = generales.find(k => k.clave === clave); return f ? valorDe(f, v[clave]) : ''; };
  const nacimiento = [v['lugar_nacimiento'], fechaCorta(p.fecha_nacimiento)].filter(Boolean).join(', ');
  const dominancia = dato('Dominancia', valorDe(seccionDe(x, 'general').find(f => f.clave === 'dominancia') as Campo, v['dominancia']));
  const partes: [string, string][] = invalidez ? [
    ['DATOS GENERALES', caja([
      dato('Paciente', p.nombre), dato('Matrícula', p.matricula), dato('C.I.', v['ci']), dato('Empresa', p.empresa), dato('Ocupación', v['ocupacion']), dato('Domicilio', v['domicilio']), dato('Teléfono', p.telefono), dato('Edad', `${p.edad} años`),
      dato('Sexo', sexo(p)), dato('Estado civil', texto('estado_civil')), dato('Lugar y fecha de nacimiento', nacimiento), dato('Fuente de información', v['fuente_informacion'], true)].join(''))],
    ['ANTECEDENTES LABORALES', laborales(x)], ['ANTECEDENTES PERSONALES NO PATOLÓGICOS', parrafo('antecedentes_no_patologicos')], ['ANTECEDENTES FAMILIARES', de('familiares')], ['ANTECEDENTES PERSONALES PATOLÓGICOS', de('patologicos')],
    ...gineco, ['ACCIDENTE DE TRABAJO', seccionDe(x, 'accidente').some(f => v[f.clave]) ? de('accidente') : '<p>No corresponde.</p>'], ['HISTORIA DE LA ENFERMEDAD', parrafo('historia_enfermedad')],
    ['EXAMEN FÍSICO GENERAL', `${parrafo('examen_fisico_general')}${signosDe(x, dominancia)}`], ['EXAMEN FÍSICO SEGMENTARIO', de('segmentario')], ['ACTIVIDADES DE LA VIDA DIARIA: PÉRDIDA DE LA CAPACIDAD LABORAL', de('capacidad')],
    ['ACTIVIDADES OCUPACIONALES', parrafo('actividades_ocupacionales')], ['ACTIVIDADES SOCIALES', parrafo('actividades_sociales')], ['EXÁMENES DE LABORATORIO Y GABINETE', parrafo('examenes_lab_gabinete')],
    ['DIAGNÓSTICOS', diagnosticos(x)], ['CONCLUSIÓN Y RECOMENDACIONES', de('final')],
  ] : [
    ['DATOS GENERALES', caja([dato('Nombre', p.nombre), dato('Edad', `${p.edad} años`), dato('Matrícula', p.matricula), dato('Ocupación actual', v['ocupacion']), dato('Empresa', p.empresa), dato('Residencia', v['domicilio']), dato('Teléfono', p.telefono)].join(''))],
    ['FUENTE DE INFORMACIÓN', parrafo('fuente_informacion')], ['ANTECEDENTES LABORALES', laborales(x)], ['ANTECEDENTES PATOLÓGICOS', de('patologicos')], ...gineco, ['ENFERMEDAD ACTUAL', parrafo('historia_enfermedad')],
    ['EXAMEN FÍSICO', signosDe(x)], ['EXAMEN FÍSICO SEGMENTARIO', de('segmentario')], ['DIAGNÓSTICOS', diagnosticos(x)], ['CONCLUSIONES', parrafo('diagnostico_propio')], ['RECOMENDACIONES MÉDICO-TÉCNICAS', parrafo('recomendaciones')],
  ];
  return `${cabecera(`N° ${p.id}`)}<h1>${TITULOS[invalidez ? 'INVALIDEZ' : 'PUESTO']}</h1>${d.finalizado ? '' : '<div class="conclusion">BORRADOR: REVISIÓN SIN FINALIZAR</div>'}
    ${partes.map(([t, c], i) => `<h2>${i + 1}. ${t}</h2>${oSinRegistros(c)}`).join('')}<p class="n"><br>La Paz, ${fechaLarga(d.fecha_examen)}</p>${firmaMedico(x)}`;
}

export function htmlCertificado(x: Certificado): string { return x.paciente.tipo === 'INCAP' ? incapacidad(x) : certificado(x); }
export function imprimirCertificado(x: Certificado): boolean {
  return imprimirDocumento('Medicina del Trabajo', enHoja(htmlCertificado(x)), 'portrait', `@page{size:legal;margin:12mm}${BASE}${hojaEnPantalla('.hoja', '8.5in', '14in', '12mm')}`);
}

// ── Informes ─────────────────────────────────────────────────────

export function htmlInforme(x: InformeAbierto): string {
  const { paciente: p, informe: i } = x;
  const v = i.datos;
  const persona = `<h2>DATOS DEL PACIENTE</h2>${caja([dato('Nombre', p.nombre), dato('Edad', `${p.edad} años`), dato('Sexo', sexo(p)), dato('Empresa', p.empresa), dato('Matrícula', p.matricula), dato('Examen', p.tipo_texto), dato('Fecha del estudio', fechaCorta(i.fecha_estudio))].join(''))}`;
  const cuerpo = x.secciones.map(s => {
    const conReferencia = s.campos.some(f => f.referencia);
    const filas = s.campos.filter(f => v[f.clave]).map(f => {
      const fuera = fueraDeRango(f, v[f.clave]);
      return `<tr><td>${e(f.etiqueta)}</td><td${fuera ? ' class="fuera"' : ''}>${e(valorDe(f, v[f.clave]))} ${e(f.unidad ?? '')}${fuera ? ` (${fuera})` : ''}</td><td>${e(f.referencia ?? '')} ${e(f.unidad ?? '')}</td></tr>`;
    });
    const contenido = conReferencia ? (filas.length ? tabla(['Análisis', 'Resultado', 'Valor de referencia'], filas) : '') : campos(s.campos.filter(f => f.clave !== 'residente'), v);
    return contenido && contenido !== caja('') ? `<h2>${e(s.titulo.toUpperCase())}</h2>${contenido}` : '';
  }).join('');
  const titulo = { LAB: 'INFORME DE LABORATORIO', HEMO: 'HEMOGRAMA COMPLETO', RX: 'INFORME RADIOLÓGICO DE TÓRAX' }[i.clase];
  const firmas = i.clase === 'RX' ? firma(v['radiologo'] ? doctor(v['radiologo']) : '&nbsp;', ['Médico radiólogo']) + (v['residente'] ? firma(e(v['residente']), ['Elaborado por']) : '') : firma(e(i.informado_por), ['Informado por']);
  return `${cabecera(i.codigo ? `Código: <b>${e(i.codigo)}</b>` : '')}<h1>${titulo}</h1>${persona}${cuerpo}<div class="firmas">${firmas}</div>`;
}
export function imprimirInforme(x: InformeAbierto): boolean {
  return imprimirDocumento('Informe', enHoja(htmlInforme(x)), 'portrait', `@page{size:letter;margin:12mm}${BASE}${hojaEnPantalla('.hoja', '8.5in', '11in', '12mm')}`);
}

// ── Reportes ─────────────────────────────────────────────────────

export function htmlReporte(r: Reporte): string {
  const fila = (celdas: (string | number)[], etiqueta = 'td') => `<tr>${celdas.map(v => `<${etiqueta}${typeof v === 'number' ? ' class="n"' : ''}>${e(v)}</${etiqueta}>`).join('')}</tr>`;
  const secciones = r.secciones.map(s => `${s.titulo ? `<h2>${e(s.titulo.toUpperCase())}</h2>` : '<br>'}${s.filas.length ? tabla(s.columnas, [...s.filas.map(f => fila(f)), ...(s.pie ? [fila(s.pie, 'th')] : [])]) : `<p>${e(s.vacio ?? 'Sin registros.')}</p>`}${s.total ? `<p><br><b>${e(s.total)}</b></p>` : ''}`).join('');
  return `${cabecera()}<h1>${e(r.titulo)}</h1>${caja(r.datos.map(([k, v]) => dato(k, v)).join(''))}${secciones}${r.nota ? `<p class="pie">${e(r.nota)}</p>` : ''}
    ${r.firma ? `<div class="firmas">${firma(doctor(r.firma.nombre), [r.firma.cargo])}</div>` : ''}<p class="pie">Impreso por ${e(r.generado_por)}, ${new Date(r.generado_en).toLocaleString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>`;
}
export function imprimirReporte(r: Reporte): boolean {
  const orientacion = r.horizontal ? 'landscape' : 'portrait';
  const [ancho, alto] = r.horizontal ? ['11in', '8.5in'] : ['8.5in', '11in'];
  return imprimirDocumento('Reporte', enHoja(htmlReporte(r)), orientacion, `@page{size:letter ${orientacion};margin:10mm}${BASE}${hojaEnPantalla('.hoja', ancho, alto, '10mm')}`);
}
