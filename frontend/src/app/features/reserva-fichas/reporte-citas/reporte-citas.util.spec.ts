import {
  celdaCsv, CitaReporte, COLUMNAS_REPORTE, csvReporte, escaparHtml, fechaLegible, filasReporte, htmlWord,
  nombreArchivoReporte, rangoPredefinido, tituloRango, totalesPorEstado,
} from './reporte-citas.util';

const cita = (extra: Partial<CitaReporte> = {}): CitaReporte => ({
  rsr_id: 1, rsr_fecha: '2026-10-05', rsr_hora: '08:00', rsr_estado: 'confirmada', rsr_medico_id: 1, rsr_especialidad_id: 1,
  rsr_modalidad: 'presencial', rsr_canal: 'ventanilla', rsr_persona_nombre: 'Ana Lopez', rsr_persona_documento: '123', ...extra,
});

const nombres = { medico: (id: number) => `Dr. ${id}`, especialidad: (id: number) => `Esp ${id}` };

describe('reporte-citas.util — fechas y rangos', () => {
  it('fecha legible', () => {
    expect(fechaLegible('2026-10-05')).toBe('05/10/2026');
  });

  it('atajos de rango (hoy = jueves 15/10/2026)', () => {
    const hoy = '2026-10-15';
    expect(rangoPredefinido('hoy', hoy)).toEqual({ desde: hoy, hasta: hoy });
    expect(rangoPredefinido('semana', hoy)).toEqual({ desde: '2026-10-12', hasta: '2026-10-18' });
    expect(rangoPredefinido('mes', hoy)).toEqual({ desde: '2026-10-01', hasta: '2026-10-31' });
    expect(rangoPredefinido('mes_anterior', hoy)).toEqual({ desde: '2026-09-01', hasta: '2026-09-30' });
    expect(rangoPredefinido('anteriores', hoy)).toEqual({ desde: '2000-01-01', hasta: '2026-10-14' });
  });

  it('la semana de un domingo termina ese domingo, y la de un lunes empieza ese lunes', () => {
    expect(rangoPredefinido('semana', '2026-10-18')).toEqual({ desde: '2026-10-12', hasta: '2026-10-18' });
    expect(rangoPredefinido('semana', '2026-10-12')).toEqual({ desde: '2026-10-12', hasta: '2026-10-18' });
  });

  it('el mes anterior de enero es diciembre del año previo; febrero bisiesto', () => {
    expect(rangoPredefinido('mes_anterior', '2027-01-10')).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' });
    expect(rangoPredefinido('mes', '2028-02-10')).toEqual({ desde: '2028-02-01', hasta: '2028-02-29' });
  });

  it('título del rango', () => {
    expect(tituloRango('2026-10-01', '2026-10-31')).toBe('del 01/10/2026 al 31/10/2026');
    expect(tituloRango('2026-10-05', '2026-10-05')).toBe('del 05/10/2026');
  });
});

describe('reporte-citas.util — totales y filas', () => {
  it('cuenta por estado, en orden fijo y mostrando los que están en cero', () => {
    const t = totalesPorEstado([{ rsr_estado: 'atendida' }, { rsr_estado: 'atendida' }, { rsr_estado: 'cancelada' }]);
    expect(t.map(x => x.estado)).toEqual(['pendiente', 'confirmada', 'atendida', 'cancelada', 'no_asistio']);
    expect(t.map(x => x.cantidad)).toEqual([0, 0, 2, 1, 0]);
  });

  it('un estado desconocido no desaparece del total', () => {
    const t = totalesPorEstado([{ rsr_estado: 'reagendada' }]);
    expect(t[t.length - 1]).toEqual({ estado: 'reagendada', etiqueta: 'reagendada', cantidad: 1 });
  });

  it('ordena por fecha, hora e id, y arma los textos', () => {
    const filas = filasReporte([
      cita({ rsr_id: 3, rsr_fecha: '2026-10-06', rsr_hora: '08:00' }),
      cita({ rsr_id: 2, rsr_fecha: '2026-10-05', rsr_hora: '09:00' }),
      cita({ rsr_id: 1, rsr_fecha: '2026-10-05', rsr_hora: '08:00', rsr_medico_id: 7, rsr_especialidad_id: 4 }),
    ], nombres);
    expect(filas.map(f => `${f.fecha} ${f.hora}`)).toEqual(['05/10/2026 08:00', '05/10/2026 09:00', '06/10/2026 08:00']);
    expect(filas[0]).toEqual({
      fecha: '05/10/2026', hora: '08:00', paciente: 'Ana Lopez', documento: '123', especialidad: 'Esp 4', medico: 'Dr. 7',
      estado: 'Confirmada', modalidad: 'presencial', canal: 'ventanilla',
    });
  });

  it('una cita sin nombre de paciente ni documento no imprime "null"', () => {
    const [f] = filasReporte([cita({ rsr_persona_nombre: null, rsr_persona_documento: null })], nombres);
    expect(f.documento).toBe('');
    expect(f.paciente).not.toContain('null');
  });
});

describe('reporte-citas.util — Word', () => {
  const datos = (filas = filasReporte([cita()], nombres)) => ({
    titulo: 'Reporte de citas', filtros: ['Período: del 01/10/2026 al 31/10/2026'], generado: '02/10/2026 10:00',
    filas, totales: totalesPorEstado([{ rsr_estado: 'confirmada' }]),
  });

  it('es un documento HTML de Office, apaisado, con título, filtros, totales y una fila por cita', () => {
    const html = htmlWord(datos());
    expect(html).toContain('urn:schemas-microsoft-com:office:word');
    expect(html).toContain('mso-page-orientation: landscape');
    expect(html).toContain('<h1>Reporte de citas</h1>');
    expect(html).toContain('Período: del 01/10/2026 al 31/10/2026');
    expect(html).toContain('<b>Confirmada:</b> 1');
    expect(html).not.toContain('Pendiente:');   // los estados en cero no se listan
    expect(html.match(/<tbody>[\s\S]*<\/tbody>/)![0].match(/<tr>/g)!.length).toBe(1);
    COLUMNAS_REPORTE.forEach(c => expect(html).toContain(`<th>${c.titulo}</th>`));
  });

  it('un nombre con HTML no se inyecta en el documento', () => {
    const filas = filasReporte([cita({ rsr_persona_nombre: '<script>alert(1)</script>"><img src=x>' })], nombres);
    const html = htmlWord(datos(filas));
    expect(html).not.toContain('<script>alert');
    expect(html).not.toContain('<img src=x>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('sin citas dice "Sin citas" en vez de una fila de totales vacía', () => {
    expect(htmlWord({ ...datos([]), totales: totalesPorEstado([]) })).toContain('Sin citas');
  });

  it('escaparHtml', () => {
    expect(escaparHtml(`<a href="x">O'Brien & Co</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;O&#39;Brien &amp; Co&lt;/a&gt;');
    expect(escaparHtml(null)).toBe('');
    expect(escaparHtml(0)).toBe('0');
  });
});

describe('reporte-citas.util — CSV', () => {
  it('lleva BOM UTF-8, separador ; y encabezados en español', () => {
    const csv = csvReporte(filasReporte([cita()], nombres));
    expect(csv.charCodeAt(0)).toBe(0xFEFF);
    expect(csv.split('\r\n')[0]).toBe('\uFEFFFecha;Hora;Paciente;Documento;Especialidad;Médico;Estado;Modalidad;Canal');
    expect(csv.split('\r\n')[1]).toBe('05/10/2026;08:00;Ana Lopez;123;Esp 1;Dr. 1;Confirmada;presencial;ventanilla');
  });

  it('entrecomilla lo que contiene separadores, comillas o saltos de línea', () => {
    expect(celdaCsv('Lopez; Ana')).toBe('"Lopez; Ana"');
    expect(celdaCsv('dijo "hola"')).toBe('"dijo ""hola"""');
    expect(celdaCsv('a\nb')).toBe('"a\nb"');
    expect(celdaCsv('simple')).toBe('simple');
  });

  it('neutraliza las fórmulas de Excel (=, +, -, @)', () => {
    ['=HYPERLINK("http://x","y")', '+1+1', '-2+3', '@SUM(A1)'].forEach(v => {
      expect(celdaCsv(v).replace(/^"/, '').startsWith("'")).toBe(true);
    });
    // Un guion o un más a mitad del texto, y un número de documento, no se tocan.
    expect(celdaCsv('1234567-1A')).toBe('1234567-1A');
    expect(celdaCsv('05/10/2026')).toBe('05/10/2026');
  });

  it('nombre del archivo', () => {
    expect(nombreArchivoReporte('2026-10-01', '2026-10-31', 'doc')).toBe('citas-del-01-10-2026-al-31-10-2026.doc');
    expect(nombreArchivoReporte('2026-10-05', '2026-10-05', 'csv')).toBe('citas-05-10-2026.csv');
  });
});
