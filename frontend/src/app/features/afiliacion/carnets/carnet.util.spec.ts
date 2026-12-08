import { Afiliacion, Paciente } from '../../../core/models/persona.model';
import {
  datosCarnetBeneficiario, datosCarnetTitular, fechaCarnet, formatearDocumento,
  contenidoQr, identificador, matrizQr, nombreParaCarnet, sumarAnios, tramosQr,
} from './carnet.util';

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
    expect(identificador(persona())).toBe('1980-5510-QMM');
    expect(identificador(persona({ matricula: null }))).toBe('1234567');
    expect(identificador(persona({ matricula: null, complemento: '1A' }))).toBe('1234567-1A');
    expect(identificador(persona({ matricula: null, numeroDocumento: null }))).toBeNull();
  });

});

describe('carnet.util — datos del titular', () => {
  it('toma empresa del empleador, patronal y regional de la afiliación', () => {
    const d = datosCarnetTitular(persona(), afiliacion({ regional: 'COCHABAMBA' }), HOY);
    const esperado: Partial<typeof d> = {
      tipo: 'asegurado', rotulo: 'TITULAR', titularNombre: null,
      empresa: 'SERVICIO NACIONAL DE CAMINOS', numeroPatronal: '01-123456-7', regional: 'COCHABAMBA',
      matricula: '1980-5510-QMM', documento: '1234567 LP', grupoSanguineo: 'O+',
      emitido: '2026 / 09 / 30', valido: '2031 / 09 / 30', qrEtiqueta: '1980-5510-QMM',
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

describe('carnet.util QR', () => {
  it('genera una matriz cuadrada y determinista', () => {
    const matriz = matrizQr('ABC-123');
    expect(matriz.length).toBeGreaterThan(20);
    expect(matriz.every(f => f.length === matriz.length)).toBeTrue();
    expect(matriz).toEqual(matrizQr('ABC-123'));
    expect(matriz).not.toEqual(matrizQr('ABC-124'));
  });
  it('agrupa todos los modulos contiguos sin perder celdas', () => {
    expect(tramosQr([[true, true, false, true], [false, true, true, false]])).toEqual([
      { fila: 0, col: 0, largo: 2 }, { fila: 0, col: 3, largo: 1 }, { fila: 1, col: 1, largo: 2 },
    ]);
  });
  it('incluye campos configurados y omite datos ausentes', () => {
    const datos = datosCarnetTitular(persona({ grupoSanguineo: null }), afiliacion(), HOY);
    expect(datos.qrTexto).toContain('Nombre: MARIA ELENA QUISPE MAMANI');
    expect(datos.qrTexto).toContain('1980-5510-QMM');
    expect(datos.qrTexto).not.toContain('null');
    expect(datos.qrTexto).not.toContain('T. de sangre:');
    expect(contenidoQr(datos, null, 'matricula')).toBe('1980-5510-QMM');
  });
});
