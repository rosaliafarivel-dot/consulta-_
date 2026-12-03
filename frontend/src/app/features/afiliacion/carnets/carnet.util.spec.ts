import { Afiliacion, Paciente } from '../../../core/models/persona.model';
import {
  contenidoQr, datosCarnetBeneficiario, datosCarnetTitular, fechaCarnet, formatearDocumento,
  identificador, matrizQr, nombreParaCarnet, sumarAnios, telefonoReferenciaValido, tramosQr,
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

  it('el identificador bajo el QR muestra la matrícula o el documento con complemento', () => {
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

  it('usa la regional de la persona cuando la afiliación no la indica', () => {
    expect(datosCarnetTitular(persona({ regional: 'SANTA CRUZ' }), afiliacion(), HOY).regional).toBe('SANTA CRUZ');
  });

  it('muestra que falta la regional si no está registrada', () => {
    expect(datosCarnetTitular(persona(), afiliacion(), HOY).regional).toBe('SIN REGIONAL');
    expect(datosCarnetTitular(persona(), null, HOY).regional).toBe('SIN REGIONAL');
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
  it('incluye el nombre de la empresa del titular y su matrícula', () => {
    const titular = datosCarnetTitular(persona({ telefono: '2242424' }), afiliacion(), HOY);
    expect(titular.qrTexto).toContain('Matrícula: 1980-5510-QMM');
    expect(titular.qrTexto).toContain('Empresa: SERVICIO NACIONAL DE CAMINOS');
    expect(titular.qrTexto).not.toContain('2242424');
  });

  it('incluye la empresa del titular en el QR del beneficiario', () => {
    const titular = persona();
    const hijo = persona({ empleador: null, parentesco: 'HIJO' });
    expect(datosCarnetBeneficiario(hijo, titular, afiliacion(), HOY).qrTexto)
      .toContain('Empresa: SERVICIO NACIONAL DE CAMINOS');
  });

  it('omite empresas vacías y conserva el modo que solo codifica el identificador', () => {
    const titular = datosCarnetTitular(persona({ empleador: null }), null, HOY);
    expect(titular.qrTexto).not.toContain('Empresa:');
    expect(contenidoQr(titular, 'matricula')).toBe('1980-5510-QMM');
  });

  it('genera módulos de QR deterministas y agrupa módulos contiguos', () => {
    const matriz = matrizQr('ABC-123');
    expect(matriz).toEqual(matrizQr('ABC-123'));
    expect(matriz).not.toEqual(matrizQr('ABC-124'));
    expect(tramosQr([[true, true, false, true]])).toEqual([
      { fila: 0, col: 0, largo: 2 }, { fila: 0, col: 3, largo: 1 },
    ]);
  });
});

describe('carnet.util — teléfono de referencia', () => {
  it('prioriza el contacto de referencia del padrón anterior', () => {
    const p = persona({ telefonoMovil: '70000000', telefono: '2242424' });
    const d = datosCarnetTitular(p, afiliacion(), HOY, { telefonoEmergencia: '  64444444  ' });
    expect(d.telefonoReferencia).toBe('64444444');
  });

  it('usa el móvil o fijo válido cuando el contacto legado falta', () => {
    expect(datosCarnetTitular(persona({ telefonoMovil: '70000000' }), null, HOY).telefonoReferencia).toBe('70000000');
    expect(datosCarnetTitular(persona({ telefonoMovil: 'no consta', telefono: '2242424' }), null, HOY).telefonoReferencia)
      .toBe('2242424');
    expect(datosCarnetTitular(persona(), null, HOY).telefonoReferencia).toBeNull();
  });

  it('admite teléfonos con prefijo y separadores', () => {
    expect(telefonoReferenciaValido('+591 (2) 224-2424')).toBeTrue();
    expect(telefonoReferenciaValido('----')).toBeFalse();
    expect(telefonoReferenciaValido('llamar a 2242424')).toBeFalse();
  });
});
