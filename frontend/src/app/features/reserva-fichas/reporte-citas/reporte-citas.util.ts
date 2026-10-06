import { CitaCalendario, deIso, etiquetaEstado, MESES, sumarDias, aIso } from '../calendario/calendario.util';

/**
 * Lógica pura del reporte de citas (sin Angular ni DOM): rangos predefinidos, totales,
 * filas legibles y exportación a Word y a CSV.
 *
 * Reutiliza las fechas locales del calendario: nada pasa por `toISOString()` (UTC).
 */

export interface CitaReporte extends CitaCalendario {
  rsr_id: number;
  rsr_modalidad: string;
  rsr_canal: string;
}

export interface NombresReporte {
  medico: (id: number) => string;
  especialidad: (id: number) => string;
}

export type Rango = 'hoy' | 'semana' | 'mes' | 'mes_anterior' | 'anteriores';

const ESTADOS = ['pendiente', 'confirmada', 'atendida', 'cancelada', 'no_asistio'];

/** `YYYY-MM-DD` → `DD/MM/YYYY`, como se lee en un informe. */
export function fechaLegible(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

/**
 * Rango de fechas de un atajo. "anteriores" son las citas de antes de hoy (las "citas anteriores" del sistema
 * viejo): desde el principio hasta ayer.
 */
export function rangoPredefinido(rango: Rango, hoy: string): { desde: string; hasta: string } {
  const f = deIso(hoy);
  switch (rango) {
    case 'hoy':
      return { desde: hoy, hasta: hoy };
    case 'semana': {
      const atras = (f.getDay() + 6) % 7; // semana desde el lunes
      const lunes = sumarDias(hoy, -atras);
      return { desde: lunes, hasta: sumarDias(lunes, 6) };
    }
    case 'mes':
      return { desde: aIso(new Date(f.getFullYear(), f.getMonth(), 1)), hasta: aIso(new Date(f.getFullYear(), f.getMonth() + 1, 0)) };
    case 'mes_anterior':
      return { desde: aIso(new Date(f.getFullYear(), f.getMonth() - 1, 1)), hasta: aIso(new Date(f.getFullYear(), f.getMonth(), 0)) };
    case 'anteriores':
      return { desde: '2000-01-01', hasta: sumarDias(hoy, -1) };
  }
}

export function tituloRango(desde: string, hasta: string): string {
  if (desde === hasta) return `del ${fechaLegible(desde)}`;
  return `del ${fechaLegible(desde)} al ${fechaLegible(hasta)}`;
}

export interface TotalEstado {
  estado: string;
  etiqueta: string;
  cantidad: number;
}

/** Cantidad de citas por estado, en orden fijo y mostrando también los estados en cero. */
export function totalesPorEstado(citas: { rsr_estado: string }[]): TotalEstado[] {
  const cuenta = new Map<string, number>();
  citas.forEach(c => cuenta.set(c.rsr_estado, (cuenta.get(c.rsr_estado) ?? 0) + 1));
  const conocidos = ESTADOS.map(e => ({ estado: e, etiqueta: etiquetaEstado(e), cantidad: cuenta.get(e) ?? 0 }));
  // Un estado nuevo que esta lista no conozca no puede desaparecer del total.
  const otros = Array.from(cuenta.entries())
    .filter(([e]) => !ESTADOS.includes(e))
    .map(([e, n]) => ({ estado: e, etiqueta: etiquetaEstado(e), cantidad: n }));
  return [...conocidos, ...otros];
}

export interface FilaReporte {
  fecha: string;
  hora: string;
  paciente: string;
  documento: string;
  especialidad: string;
  medico: string;
  estado: string;
  modalidad: string;
  canal: string;
}

export const COLUMNAS_REPORTE: ReadonlyArray<{ clave: keyof FilaReporte; titulo: string }> = [
  { clave: 'fecha', titulo: 'Fecha' },
  { clave: 'hora', titulo: 'Hora' },
  { clave: 'paciente', titulo: 'Paciente' },
  { clave: 'documento', titulo: 'Documento' },
  { clave: 'especialidad', titulo: 'Especialidad' },
  { clave: 'medico', titulo: 'Médico' },
  { clave: 'estado', titulo: 'Estado' },
  { clave: 'modalidad', titulo: 'Modalidad' },
  { clave: 'canal', titulo: 'Canal' },
];

/** Citas ordenadas por fecha y hora, ya con los textos que se imprimen. */
export function filasReporte(citas: CitaReporte[], nombres: NombresReporte): FilaReporte[] {
  return [...citas]
    .sort((a, b) => a.rsr_fecha.localeCompare(b.rsr_fecha) || a.rsr_hora.localeCompare(b.rsr_hora) || a.rsr_id - b.rsr_id)
    .map(c => ({
      fecha: fechaLegible(c.rsr_fecha),
      hora: c.rsr_hora,
      paciente: c.rsr_persona_nombre || `Persona #${(c as unknown as { rsr_persona_id?: number }).rsr_persona_id ?? '?'}`,
      documento: c.rsr_persona_documento || '',
      especialidad: nombres.especialidad(c.rsr_especialidad_id),
      medico: nombres.medico(c.rsr_medico_id),
      estado: etiquetaEstado(c.rsr_estado),
      modalidad: c.rsr_modalidad,
      canal: c.rsr_canal,
    }));
}

// ── Exportación ──────────────────────────────────────────────────────

export function escaparHtml(valor: string | number | null | undefined): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface DatosExportacion {
  titulo: string;
  /** Líneas de "Filtros: …" que acompañan al informe. */
  filtros: string[];
  generado: string;
  filas: FilaReporte[];
  totales: TotalEstado[];
}

/**
 * Documento que Word abre como un informe. Es HTML con los espacios de nombres de Office (lo mismo que
 * hacía `report-word.php`): no requiere ninguna librería y conserva la tabla y la hoja apaisada.
 * Todo dato variable pasa por `escaparHtml`.
 */
export function htmlWord(d: DatosExportacion): string {
  const encabezado = COLUMNAS_REPORTE.map(c => `<th>${escaparHtml(c.titulo)}</th>`).join('');
  // Fecha, hora y documento no se parten en dos líneas ("05/10/202" + "6").
  const sinSalto: ReadonlyArray<keyof FilaReporte> = ['fecha', 'hora', 'documento'];
  const celda = (c: { clave: keyof FilaReporte }, f: FilaReporte): string =>
    `<td${sinSalto.includes(c.clave) ? ' nowrap style="white-space:nowrap"' : ''}>${escaparHtml(f[c.clave])}</td>`;
  const cuerpo = d.filas.map(f => `<tr>${COLUMNAS_REPORTE.map(c => celda(c, f)).join('')}</tr>`).join('\n');
  const totales = d.totales.filter(t => t.cantidad > 0)
    .map(t => `<td><b>${escaparHtml(t.etiqueta)}:</b> ${t.cantidad}</td>`).join('');
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8">
<title>${escaparHtml(d.titulo)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>
@page WordSection1 { size: 29.7cm 21cm; mso-page-orientation: landscape; margin: 1.5cm; }
div.WordSection1 { page: WordSection1; }
body { font-family: Arial, sans-serif; font-size: 9pt; }
h1 { font-size: 15pt; margin: 0 0 4pt; }
p { margin: 0 0 3pt; }
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid #999; padding: 3pt 5pt; text-align: left; }
th { background: #e8ecf4; }
table.totales td { border: none; padding: 2pt 10pt 2pt 0; }
</style>
</head>
<body><div class="WordSection1">
<h1>${escaparHtml(d.titulo)}</h1>
${d.filtros.map(f => `<p>${escaparHtml(f)}</p>`).join('\n')}
<p>Generado el ${escaparHtml(d.generado)} · ${d.filas.length} cita(s)</p>
<table class="totales"><tr>${totales || '<td>Sin citas</td>'}</tr></table>
<br>
<table border="1" cellspacing="0" cellpadding="4">
<thead><tr>${encabezado}</tr></thead>
<tbody>
${cuerpo}
</tbody>
</table>
</div></body></html>`;
}

/**
 * Una celda que empiece con `=`, `+`, `-` o `@` la tomaría Excel como fórmula: un nombre de paciente
 * escrito como `=HYPERLINK(...)` se ejecutaría al abrir el archivo. Se antepone un apóstrofo.
 */
export function celdaCsv(valor: string): string {
  const seguro = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor;
  return /[";\n\r,]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

/** CSV con BOM UTF-8 y `;` como separador: así Excel en español separa columnas y respeta las tildes. */
export function csvReporte(filas: FilaReporte[]): string {
  const lineas = [
    COLUMNAS_REPORTE.map(c => celdaCsv(c.titulo)).join(';'),
    ...filas.map(f => COLUMNAS_REPORTE.map(c => celdaCsv(String(f[c.clave]))).join(';')),
  ];
  return `\uFEFF${lineas.join('\r\n')}\r\n`;
}

/** `citas-del-01-10-2026-al-31-10-2026` */
export function nombreArchivoReporte(desde: string, hasta: string, extension: string): string {
  const parte = (iso: string): string => fechaLegible(iso).replace(/\//g, '-');
  return desde === hasta ? `citas-${parte(desde)}.${extension}` : `citas-del-${parte(desde)}-al-${parte(hasta)}.${extension}`;
}

export const nombreMes = (iso: string): string => MESES[deIso(iso).getMonth()];
