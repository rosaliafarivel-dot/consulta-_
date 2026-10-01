import qrcode from 'qrcode-generator';
import { Afiliacion, Paciente } from '../../../core/models/persona.model';
import { ETIQUETA_PARENTESCO } from '../estados-afiliacion';
import { FIRMANTES, REGIONAL_POR_DEFECTO, VIGENCIA_ANIOS } from './carnet.config';

/**
 * Carnet de afiliado de 86 × 54 mm (frente y reverso).
 *
 * Todo lo de este archivo es puro —sin Angular ni DOM— para poder probarlo y
 * para que la vista previa y la impresión salgan del MISMO documento HTML: el
 * carnet se arma una vez (`htmlCarnet`) y se muestra en un iframe, que también
 * es lo que se imprime. Así el `@page` de 86 × 54 mm no pelea con el resto de
 * la aplicación Ionic.
 */

export interface DatosCarnet {
  tipo: 'asegurado' | 'beneficiario';
  /** "TITULAR" o el parentesco ("HIJO/A", "CÓNYUGE"…). */
  rotulo: string;
  nombreCompleto: string;
  matricula: string | null;
  documento: string | null;
  regional: string;
  grupoSanguineo: string | null;
  empresa: string | null;
  numeroPatronal: string | null;
  direccion: string | null;
  /** Sólo en el carnet de beneficiario. */
  titularNombre: string | null;
  emitido: string;
  valido: string;
  /** Lo que codifica el QR; null si la persona no tiene matrícula ni documento. */
  qrTexto: string | null;
  /** Reservado: foto de la persona (data URL o ruta). Sin foto, el marco queda en blanco. */
  fotoUrl: string | null;
}

export interface RecursosCarnet {
  /** URLs absolutas: el documento del iframe no hereda la base de la aplicación. */
  frente: string;
  reverso: string;
  fuentes: { regular: string; light: string; semibold: string; bold: string };
}

// ── Datos ────────────────────────────────────────────────────────────

const pad = (n: number, largo = 2): string => String(n).padStart(largo, '0');

/** `2026 / 09 / 30`, como lo imprimía el carnet del sistema anterior. */
export function fechaCarnet(fecha: Date): string {
  return `${pad(fecha.getFullYear(), 4)} / ${pad(fecha.getMonth() + 1)} / ${pad(fecha.getDate())}`;
}

/** Suma años sin desbordar: el 29/02 cae el 28/02 si el año destino no es bisiesto. */
export function sumarAnios(fecha: Date, anios: number): Date {
  const d = new Date(fecha.getFullYear() + anios, fecha.getMonth(), 1);
  const ultimoDia = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(fecha.getDate(), ultimoDia));
  return d;
}

/** `3626966-1A LP`: número, complemento si lo hay, y lugar de expedición. */
export function formatearDocumento(p: Pick<Paciente, 'numeroDocumento' | 'complemento' | 'lugarExpedicion'>): string | null {
  if (!p.numeroDocumento) return null;
  const numero = p.complemento ? `${p.numeroDocumento}-${p.complemento}` : p.numeroDocumento;
  return p.lugarExpedicion ? `${numero} ${p.lugarExpedicion}` : numero;
}

/** "Nombres Primer Segundo": el orden en que se lee un nombre en un carnet. */
export function nombreParaCarnet(p: Pick<Paciente, 'nombres' | 'primerApellido' | 'segundoApellido'>): string {
  return [p.nombres, p.primerApellido, p.segundoApellido].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Lo que lleva el QR. Es un identificador, no un dato personal: la matrícula, o
 * el documento si aún no tiene. Quien lo lee lo pega en el buscador de personas,
 * que busca por ambos. No hay un portal público de verificación.
 */
export function textoQr(p: Pick<Paciente, 'matricula' | 'numeroDocumento' | 'complemento'>): string | null {
  if (p.matricula) return p.matricula;
  if (p.numeroDocumento) return p.complemento ? `${p.numeroDocumento}-${p.complemento}` : p.numeroDocumento;
  return null;
}

const comunes = (p: Paciente, afiliacion: Afiliacion | null, empleador: string | null, hoy: Date) => ({
  nombreCompleto: nombreParaCarnet(p),
  matricula: p.matricula ?? null,
  documento: formatearDocumento(p),
  regional: afiliacion?.regional?.trim() || REGIONAL_POR_DEFECTO,
  grupoSanguineo: p.grupoSanguineo ?? null,
  empresa: empleador,
  numeroPatronal: afiliacion?.numeroPatronal ?? null,
  direccion: p.direccion?.trim() || null,
  emitido: fechaCarnet(hoy),
  valido: fechaCarnet(sumarAnios(hoy, VIGENCIA_ANIOS)),
  qrTexto: textoQr(p),
  fotoUrl: null,
});

export function datosCarnetTitular(p: Paciente, afiliacion: Afiliacion | null, hoy = new Date()): DatosCarnet {
  return {
    tipo: 'asegurado',
    rotulo: 'TITULAR',
    titularNombre: null,
    ...comunes(p, afiliacion, p.empleador?.razonSocial ?? afiliacion?.empleador?.razonSocial ?? null, hoy),
  };
}

/** El beneficiario no tiene empleador ni número patronal propios: son los del titular. */
export function datosCarnetBeneficiario(
  b: Paciente, titular: Paciente, afiliacionTitular: Afiliacion | null, hoy = new Date(),
): DatosCarnet {
  const parentesco = b.parentesco ? (ETIQUETA_PARENTESCO[b.parentesco] ?? b.parentesco) : 'Beneficiario';
  return {
    tipo: 'beneficiario',
    rotulo: parentesco.toUpperCase(),
    titularNombre: nombreParaCarnet(titular),
    ...comunes(b, afiliacionTitular, titular.empleador?.razonSocial ?? afiliacionTitular?.empleador?.razonSocial ?? null, hoy),
  };
}

// ── QR ───────────────────────────────────────────────────────────────

/** SVG escalable del QR (nivel de corrección M), sin depender del tamaño de celda. */
export function svgQr(texto: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(texto);
  qr.make();
  const n = qr.getModuleCount();
  let trazo = '';
  for (let f = 0; f < n; f += 1) {
    for (let c = 0; c < n; c += 1) {
      if (qr.isDark(f, c)) trazo += `M${c},${f}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges">`
    + `<path d="${trazo}" fill="#000"/></svg>`;
}

// ── Documento HTML ───────────────────────────────────────────────────

export function escaparHtml(valor: string | null | undefined): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const CSS = (r: RecursosCarnet): string => `
@font-face { font-family: 'Saira'; font-weight: 400; src: url('${r.fuentes.regular}') format('truetype'); }
@font-face { font-family: 'Saira'; font-weight: 300; src: url('${r.fuentes.light}') format('truetype'); }
@font-face { font-family: 'Saira'; font-weight: 600; src: url('${r.fuentes.semibold}') format('truetype'); }
@font-face { font-family: 'Saira'; font-weight: 700; src: url('${r.fuentes.bold}') format('truetype'); }

@page { size: 86mm 54mm; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: #fff; }
body { font-family: 'Saira', 'Arial Narrow', sans-serif; color: #111; -webkit-print-color-adjust: exact; print-color-adjust: exact; }

.hoja { position: relative; width: 86mm; height: 54mm; overflow: hidden; background-size: 100% 100%; background-repeat: no-repeat; break-after: page; page-break-after: always; }
.hoja:last-child { break-after: auto; page-break-after: auto; }
.frente { background-image: url('${r.frente}'); }
.reverso { background-image: url('${r.reverso}'); }
.abs { position: absolute; }

.titulo { left: 3%; top: 5.2%; font-weight: 700; font-size: 15pt; line-height: 1; color: #2a3a63; letter-spacing: .1mm; white-space: nowrap; }
.rotulo { left: 3%; top: 17%; font-weight: 600; font-size: 10.5pt; line-height: 1; color: #2a3a63; }

.datos { left: 3%; top: 28%; width: 66%; }
.fila { display: flex; align-items: baseline; gap: 3mm; min-height: 4.1mm; white-space: nowrap; }
.par { display: flex; align-items: baseline; gap: 1mm; min-width: 0; }
.par.crece { flex: 1; }
.et { font-weight: 600; font-size: 7.5pt; color: #2a3a63; }
.et.rojo { color: #961515; }
.val { font-weight: 400; font-size: 7.5pt; overflow: hidden; text-overflow: ellipsis; }
.val.chico { font-size: 6.3pt; white-space: normal; line-height: 1.05; }
.val.sin { color: #888; }

.foto { left: 72.9%; top: 38.9%; width: 21.6%; height: 32.3%; border-radius: 3mm; overflow: hidden; }
.foto img { width: 100%; height: 100%; object-fit: cover; }

.r-nombre { left: 25%; top: 51.5%; width: 72%; }
.r-nombre .et { font-size: 9pt; }
.r-nombre .val { font-size: 10pt; font-weight: 700; }
.r-linea { display: flex; align-items: baseline; gap: 1.5mm; white-space: nowrap; margin-bottom: 1.2mm; }
.r-linea .val { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.firma { width: 30%; text-align: center; top: 38.5%; }
.firma .n { font-weight: 400; font-size: 7.5pt; line-height: 1.1; }
.firma .c { font-weight: 600; font-size: 7pt; color: #2a3a63; line-height: 1.1; }
.qr { left: 3%; top: 50%; width: 17mm; height: 17mm; background: #fff; padding: 1mm; border-radius: 1.2mm; }
.qr svg { display: block; width: 100%; height: 100%; }
.qr-mat { left: 3%; top: 82%; width: 17mm; text-align: center; font-weight: 600; font-size: 6.5pt; line-height: 1; color: #2a3a63; }

@media screen {
  html, body { background: #e6e9ee; }
  body { padding: 16px; display: flex; flex-direction: column; align-items: center; gap: 16px; }
  .hoja { zoom: 1.7; box-shadow: 0 2px 10px rgba(0,0,0,.28); border-radius: 2mm; }
}
@media screen and (max-width: 620px) { .hoja { zoom: 1.05; } body { padding: 8px; } }
@media print {
  html, body { width: 86mm; }
}`;

const fila = (contenido: string): string => `<div class="fila">${contenido}</div>`;
const par = (etiqueta: string, valor: string | null, opciones: { rojo?: boolean; chico?: boolean; crece?: boolean } = {}): string =>
  `<span class="par${opciones.crece ? ' crece' : ''}"><span class="et${opciones.rojo ? ' rojo' : ''}">${escaparHtml(etiqueta)}</span>`
  + (valor
    ? `<span class="val${opciones.chico ? ' chico' : ''}">${escaparHtml(valor)}</span>`
    : '<span class="val sin">—</span>')
  + '</span>';

/** Documento completo (frente + reverso) listo para iframe o impresión. */
export function htmlCarnet(d: DatosCarnet, recursos: RecursosCarnet): string {
  const titulo = d.tipo === 'asegurado' ? 'CARNET DE ASEGURADO' : 'CARNET DE BENEFICIARIO';

  const frente = `
<section class="hoja frente">
  <div class="abs titulo">${titulo}</div>
  <div class="abs rotulo">${escaparHtml(d.rotulo)}</div>
  <div class="abs datos">
    ${fila(par('Nombre:', d.nombreCompleto, { crece: true }))}
    ${fila(par('Matrícula:', d.matricula) + par('C.I.:', d.documento, { crece: true }))}
    ${fila(par('Regional:', d.regional) + par('T. de sangre:', d.grupoSanguineo, { rojo: true }))}
    ${fila(par('Empresa:', d.empresa, { crece: true }))}
    ${fila(par('Nº patronal:', d.numeroPatronal, { crece: true }))}
    ${fila(par('Dirección:', d.direccion, { chico: true, crece: true }))}
    ${fila(par('Emitido:', d.emitido) + par('Válido:', d.valido))}
  </div>
  <div class="abs foto">${d.fotoUrl ? `<img src="${escaparHtml(d.fotoUrl)}" alt="">` : ''}</div>
</section>`;

  const firmas = FIRMANTES.map((f, i) => `
  <div class="abs firma" style="left:${i === 0 ? 33 : 63}%">
    <div class="n">${escaparHtml(f.nombre)}</div>
    <div class="c">${escaparHtml(f.cargo)}</div>
  </div>`).join('');

  const reverso = `
<section class="hoja reverso">
  <div class="abs r-nombre">
    <div class="r-linea"><span class="et">${d.tipo === 'asegurado' ? 'Nombre del titular:' : 'Beneficiario:'}</span><span class="val">${escaparHtml(d.nombreCompleto)}</span></div>
    ${d.titularNombre ? `<div class="r-linea"><span class="et">Titular:</span><span class="val">${escaparHtml(d.titularNombre)}</span></div>` : ''}
  </div>
  ${firmas}
  ${d.qrTexto ? `<div class="abs qr">${svgQr(d.qrTexto)}</div><div class="abs qr-mat">${escaparHtml(d.qrTexto)}</div>` : ''}
</section>`;

  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Carnet</title><style>${CSS(recursos)}</style></head><body>${frente}${reverso}</body></html>`;
}
