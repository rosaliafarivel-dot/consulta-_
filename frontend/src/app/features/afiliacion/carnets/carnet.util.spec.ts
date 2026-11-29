import { Afiliacion, Paciente } from '../../../core/models/persona.model';
import {
  datosCarnetBeneficiario, datosCarnetTitular, escaparHtml, fechaCarnet, formatearDocumento,
  htmlCarnet, nombreParaCarnet, RecursosCarnet, sumarAnios, svgQr, textoQr,
} from './carnet.util';

const RECURSOS: RecursosCarnet = {
  frente: 'http://x/frente.jpg',
  reverso: 'http://x/reverso.jpg',
  fuentes: { regular: 'http://x/r.ttf', light: 'http://x/l.ttf', semibold: 'http://x/s.ttf', bold: 'http://x/b.ttf' },
};

const persona = (extra: Partial<Paciente> = {}): Paciente => ({
  id: 1,
  tipoDocumento: 'CI',
  numeroDocumento: '1234567',
  complemento: null,
  lugarExpedicion: 'LP',
  nombres: 'MARIA ELENA',
  primerApellido: 'QUISPE',
  segundoApellido: 'MAMANI',
  nombreCompleto: 'QUISPE MAMANI, MARIA ELENA',
  matricula: '1980-5510-QMM',
  fechaNacimiento: '1980-05-10',
  edad: 46,
  sexo: 'F',
  grupoSanguineo: 'O+',
  direccion: 'AV. 6 DE AGOSTO 1234',
  rol: 'TITULAR',
  empleador: { id: 1, razonSocial: 'SERVICIO NACIONAL DE CAMINOS' },
  derechos: { vigente: true },
  ...extra,
} as Paciente);

const afiliacion = (extra: Partial<Afiliacion> = {}): Afiliacion => ({
  id: 1, personaId: 1, enteGestor: 'CSC', empleadorId: 1, condicion: 'TRABAJADOR',
  numeroPatronal: '01-123456-7', regional: null, fechaInicio: '2020-01-01', fechaFin: null,
  estado: 'ACTIVA', vigente: true,
  ...extra,
} as Afiliacion);

const HOY = new Date(2026, 8, 30);

describe('carnet.util — fechas', () => {
  it('imprime la fecha como AAAA / MM / DD', () => {
    expect(fechaCarnet(new Date(2026, 0, 5))).toBe('2026 / 01 / 05');
  });

  it('suma años manteniendo el día', () => {
    expect(fechaCarnet(sumarAnios(HOY, 5))).toBe('2031 / 09 / 30');
  });

  it('el 29 de febrero cae el 28 si el año destino no es bisiesto', () => {
    expect(fechaCarnet(sumarAnios(new Date(2024, 1, 29), 1))).toBe('2025 / 02 / 28');
    expect(fechaCarnet(sumarAnios(new Date(2024, 1, 29), 4))).toBe('2028 / 02 / 29');
  });
});

describe('carnet.util — textos', () => {
  it('formatea el documento con complemento y expedición', () => {
    expect(formatearDocumento(persona())).toBe('1234567 LP');
    expect(formatearDocumento(persona({ complemento: '1A' }))).toBe('1234567-1A LP');
    expect(formatearDocumento(persona({ lugarExpedicion: null }))).toBe('1234567');
    expect(formatearDocumento(persona({ numeroDocumento: null }))).toBeNull();
  });

  it('arma el nombre en orden de lectura y sin espacios sobrantes', () => {
    expect(nombreParaCarnet(persona())).toBe('MARIA ELENA QUISPE MAMANI');
    expect(nombreParaCarnet(persona({ segundoApellido: null }))).toBe('MARIA ELENA QUISPE');
  });

  it('el QR lleva la matrícula y, sin ella, el documento', () => {
    expect(textoQr(persona())).toBe('1980-5510-QMM');
    expect(textoQr(persona({ matricula: null }))).toBe('1234567');
    expect(textoQr(persona({ matricula: null, complemento: '1A' }))).toBe('1234567-1A');
    expect(textoQr(persona({ matricula: null, numeroDocumento: null }))).toBeNull();
  });

  it('escapa HTML', () => {
    expect(escaparHtml(`<b onclick="x()">O'Brien & Co</b>`)).toBe('&lt;b onclick=&quot;x()&quot;&gt;O&#39;Brien &amp; Co&lt;/b&gt;');
    expect(escaparHtml(null)).toBe('');
  });
});

describe('carnet.util — datos del titular', () => {
  it('toma empresa del empleador, patronal y regional de la afiliación', () => {
    const d = datosCarnetTitular(persona(), afiliacion({ regional: 'COCHABAMBA' }), HOY);
    const esperado: Partial<typeof d> = {
      tipo: 'asegurado', rotulo: 'TITULAR', titularNombre: null,
      empresa: 'SERVICIO NACIONAL DE CAMINOS', numeroPatronal: '01-123456-7', regional: 'COCHABAMBA',
      matricula: '1980-5510-QMM', documento: '1234567 LP', grupoSanguineo: 'O+',
      emitido: '2026 / 09 / 30', valido: '2031 / 09 / 30', qrTexto: '1980-5510-QMM',
    };
    (Object.keys(esperado) as (keyof typeof d)[]).forEach(k => expect(d[k]).toEqual(esperado[k]!));
  });

  it('sin regional en la afiliación usa la regional por defecto', () => {
    expect(datosCarnetTitular(persona(), afiliacion(), HOY).regional).toBe('LA PAZ');
    expect(datosCarnetTitular(persona(), null, HOY).regional).toBe('LA PAZ');
  });

  it('sin afiliación, no inventa número patronal', () => {
    expect(datosCarnetTitular(persona(), null, HOY).numeroPatronal).toBeNull();
  });

  it('una persona sin CI ni matrícula no lleva QR', () => {
    const d = datosCarnetTitular(persona({ numeroDocumento: null, matricula: null }), null, HOY);
    expect(d.documento).toBeNull();
    expect(d.qrTexto).toBeNull();
  });
});

describe('carnet.util — datos del beneficiario', () => {
  const titular = persona();
  const hijo = persona({
    id: 2, nombres: 'JUAN CARLOS', segundoApellido: 'ROJAS', matricula: '2010-0310-QRJ',
    numeroDocumento: null, parentesco: 'HIJO', rol: 'BENEFICIARIO', empleador: null, direccion: null,
  });

  it('rotula con el parentesco y nombra al titular', () => {
    const d = datosCarnetBeneficiario(hijo, titular, afiliacion(), HOY);
    expect(d.tipo).toBe('beneficiario');
    expect(d.rotulo).toBe('HIJO/A');
    expect(d.titularNombre).toBe('MARIA ELENA QUISPE MAMANI');
    expect(d.nombreCompleto).toBe('JUAN CARLOS QUISPE ROJAS');
  });

  it('la empresa y el número patronal son los del titular, no los propios', () => {
    const d = datosCarnetBeneficiario(hijo, titular, afiliacion(), HOY);
    expect(d.empresa).toBe('SERVICIO NACIONAL DE CAMINOS');
    expect(d.numeroPatronal).toBe('01-123456-7');
  });

  it('sin parentesco se rotula "BENEFICIARIO"', () => {
    const d = datosCarnetBeneficiario(persona({ parentesco: null }), titular, null, HOY);
    expect(d.rotulo).toBe('BENEFICIARIO');
  });
});

describe('carnet.util — QR', () => {
  it('genera un SVG escalable con módulos', () => {
    const svg = svgQr('1980-5510-QMM');
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('viewBox="0 0 ');
    expect(svg).toContain('<path d="M');
  });

  it('es determinista: el mismo texto da el mismo QR', () => {
    expect(svgQr('ABC-123')).toBe(svgQr('ABC-123'));
    expect(svgQr('ABC-123')).not.toBe(svgQr('ABC-124'));
  });
});

describe('carnet.util — documento HTML', () => {
  it('trae frente y reverso con el tamaño de tarjeta', () => {
    const html = htmlCarnet(datosCarnetTitular(persona(), afiliacion(), HOY), RECURSOS);
    expect(html).toContain('@page { size: 86mm 54mm; margin: 0; }');
    expect(html.match(/class="hoja /g)?.length).toBe(2);
    expect(html).toContain('CARNET DE ASEGURADO');
    expect(html).toContain('1980-5510-QMM');
    expect(html).toContain('http://x/frente.jpg');
  });

  it('el carnet de beneficiario cambia el título y muestra al titular', () => {
    const d = datosCarnetBeneficiario(persona({ parentesco: 'HIJO', rol: 'BENEFICIARIO' }), persona(), afiliacion(), HOY);
    const html = htmlCarnet(d, RECURSOS);
    expect(html).toContain('CARNET DE BENEFICIARIO');
    expect(html).not.toContain('CARNET DE ASEGURADO');
    expect(html).toContain('Titular:');
    expect(html).toContain('HIJO/A');
  });

  it('los datos de la persona no pueden inyectar HTML', () => {
    const d = datosCarnetTitular(persona({ nombres: '<img src=x onerror=alert(1)>', direccion: '"><script>x</script>' }), afiliacion(), HOY);
    const html = htmlCarnet(d, RECURSOS);
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<script>x');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it('un dato que falta se muestra como guion, no como "null"', () => {
    const d = datosCarnetTitular(persona({ grupoSanguineo: null, direccion: null }), null, HOY);
    const html = htmlCarnet(d, RECURSOS);
    expect(html).not.toContain('null');
    expect(html).toContain('<span class="val sin">—</span>');
  });

  it('sin matrícula ni documento no dibuja el QR', () => {
    const d = datosCarnetTitular(persona({ matricula: null, numeroDocumento: null }), null, HOY);
    expect(htmlCarnet(d, RECURSOS)).not.toContain('class="abs qr"');
  });
});
