import { boletaInterconsulta, boletaLaboratorio, boletaRayosX } from './boletas';
import { htmlCertificado, htmlInforme, htmlReporte } from './documentos';
import { fueraDeRango } from './formato';
import { SECCIONES } from './medicina-trabajo.page';
import { Campo, Certificado, Examen, InformeAbierto } from './medicina-trabajo.service';
import { REPORTES } from './reportes';
import { TRAMITES, enlaceTramite } from './tramites';

const paciente = { id: 7, tipo: 'PRE', tipo_texto: 'Preocupacional', nombre: 'PRUEBA <b>ANA</b>', sexo: 'F', fecha_nacimiento: '1990-01-02', edad: 36, empresa: 'ACME', matricula: 'M1', telefono: '1', nro_recibo: 'R1', nro_sigep: '' };
const examen = { ...paciente, configuracion: {}, fecha_solicitud: '2026-12-01', fecha_programada: '2026-12-02', fecha_revision: '2026-12-09', hora: '08:00', ficha: 1, creado_por: 'X', lab_glicemia: true, lab_otro: 'TSH', especialidad: 'CARDIOLOGÍA' } as unknown as Examen;
const campo = (clave: string, etiqueta: string): Campo => ({ clave, etiqueta, tipo: 'area' });
const certificado = (tipo: string, extra: object = {}): Certificado => ({
  paciente: { ...paciente, tipo, tipo_solicitud: 'INVALIDEZ', fecha_solicitud: '2026-12-01', ...extra }, signos: null, informes: {}, secciones: [{ titulo: 'G', clave: 'ginecologicos', campos: [campo('menarca', 'Menarca')] }, { titulo: 'D', clave: 'general', campos: [campo('dominancia', 'Dominancia')] }],
  laboral: { columnas: [['empresa', 'Empresa', 200]], riesgos: [['fisico', 'Físico']] }, conclusiones: [['APTO', 'APTO PARA EL CARGO']], editable: false, motivo_bloqueo: '', guardado: true,
  documento: { medico: 'PEREZ', especialidad: 'M', matricula: '', fecha_examen: '2026-12-09', conclusion: 'APTO', datos: { menarca: '12' }, laborales: [{ empresa: 'Z', fisico: true }], diagnosticos: [{ id: 1, codigo: 'Z10', descripcion: 'CONTROL', observacion: '' }], finalizado: true, finalizado_en: null },
} as unknown as Certificado);

describe('Medicina del Trabajo', () => {
  it('las boletas cambian según el trámite y no dejan pasar HTML', () => {
    expect(boletaLaboratorio(examen)).toContain('GRUPO SANGUÍNEO');
    expect(boletaLaboratorio(examen)).not.toContain('<b>ANA</b>');
    expect(boletaLaboratorio({ ...examen, tipo: 'POST' })).toContain('EXAMEN POSTOCUPACIONAL');
    const control = { ...examen, tipo: 'CONTROL', reprogramado: true };
    expect(boletaLaboratorio(control)).toContain('Glicemia — TSH');
    expect(boletaRayosX(control)).toContain('CONTROL REPROGRAMADO');
    expect(boletaRayosX(control)).not.toContain('pago de un nuevo examen');
    expect(boletaInterconsulta(control)).toContain('CARDIOLOGÍA');
  });

  it('cada certificado lleva su título, y solo el preocupacional la conclusión', () => {
    expect(htmlCertificado(certificado('PRE'))).toContain('CONCLUSIÓN: APTO PARA EL CARGO');
    expect(htmlCertificado(certificado('PRE'))).not.toContain('<b>ANA</b>');
    expect(htmlCertificado(certificado('POST'))).toContain('RETIRO');
    expect(htmlCertificado(certificado('CONTROL'))).not.toContain('CONCLUSIÓN:');
    expect(htmlCertificado(certificado('PRE', { sexo: 'M' }))).not.toContain('GINECOLÓGICOS');
  });

  it('numera seguido las secciones de incapacidad en hombres y mujeres', () => {
    const numeros = (html: string) => (html.match(/<h2>\d+/g) ?? []).map(t => Number(t.slice(4)));
    for (const sexo of ['M', 'F']) for (const tipo_solicitud of ['INVALIDEZ', 'PUESTO']) {
      const n = numeros(htmlCertificado(certificado('INCAP', { sexo, tipo_solicitud })));
      expect(n.length).toBeGreaterThan(9);
      expect(n).toEqual(n.map((_, i) => i + 1));
    }
  });

  it('marca los resultados fuera de rango, con coma o con punto', () => {
    const f: Campo = { clave: 'wbc', etiqueta: 'WBC', tipo: 'texto', minimo: 4, maximo: 10, referencia: '4 - 10' };
    expect([fueraDeRango(f, '3,9'), fueraDeRango(f, '12'), fueraDeRango(f, '5'), fueraDeRango(f, 'x'), fueraDeRango(f, '')]).toEqual(['Bajo', 'Alto', '', '', '']);
    const html = htmlInforme({ paciente, radiologos: [], secciones: [{ titulo: 'Serie', campos: [f] }], informe: { clase: 'HEMO', datos: { wbc: '12' }, codigo: '1', fecha_estudio: '2026-12-02' } } as unknown as InformeAbierto);
    expect(html).toContain('(Alto)');
  });

  it('el reporte escapa los datos y conserva el total', () => {
    const html = htmlReporte({ titulo: 'T', datos: [], secciones: [{ columnas: ['A'], filas: [['<i>x</i>']], total: 'Total: 1' }], generado_por: 'X', generado_en: '2026-12-02T10:00:00Z' });
    expect(html).toContain('&lt;i&gt;x&lt;/i&gt;');
    expect(html).toContain('Total: 1');
  });

  it('toda pantalla de trámite y de reporte pide un permiso', () => {
    const rutas = [...TRAMITES.map(t => t.ruta), ...REPORTES.map(r => r.ruta)];
    for (const ruta of rutas) expect(SECCIONES.some(s => ruta.startsWith(s.ruta))).withContext(ruta).toBeTrue();
    expect(SECCIONES.find(s => 'control/nuevo'.startsWith(s.ruta))?.permiso).toBe('programar');
    expect(enlaceTramite({ id: 3, tipo: 'INCAP' })).toEqual(['/medicina-trabajo', 'incapacidades', 3]);
  });
});
