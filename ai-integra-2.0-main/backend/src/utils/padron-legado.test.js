const {
  esSinDato,
  parsearCedula,
  parsearFecha,
  parsearSexo,
  parsearGrupoSanguineo,
  parsearEstadoCivil,
  parsearTelefono,
  separarApellidos,
  normalizarFila,
  parsearTupla,
  columnasDeInsert,
  MOTIVOS_RECHAZO,
} = require('./padron-legado');

const HOY = new Date('2026-09-30T00:00:00.000Z');

const fila = (extra = {}) => ({
  id: '10',
  cedula: '3626966 LP',
  name: 'Ruth',
  lastname: 'Rada Mamani',
  gender: 'F',
  day_of_birth: '10/5/1980',
  tdesangre: 'O RH +',
  matricula: '80-0510-RMR',
  address: 'CALLE 5 N 100',
  phone: '77012345',
  tafiliado: 'TITULAR',
  estado: 'ACTIVO',
  ecivil: 'CASAD@',
  ...extra,
});

describe('padron-legado — sin dato', () => {
  it.each([null, undefined, '', '  ', 'NULL', 'N/A', 'n/a', 'N/AN/A', '-'])('%p es sin dato', (v) => {
    expect(esSinDato(v)).toBe(true);
  });
  it('un valor real no es sin dato', () => {
    expect(esSinDato('LA PAZ')).toBe(false);
  });
});

describe('padron-legado — cédula', () => {
  it('separa número y lugar de expedición', () => {
    expect(parsearCedula('3626966 LP')).toEqual({ numeroDocumento: '3626966', complemento: null, lugarExpedicion: 'LP' });
    expect(parsearCedula('12345678  cb')).toEqual({ numeroDocumento: '12345678', complemento: null, lugarExpedicion: 'CB' });
  });
  it('reconoce el complemento (dígito + letra) antes de la expedición', () => {
    expect(parsearCedula('3626966-1A LP')).toEqual({ numeroDocumento: '3626966', complemento: '1A', lugarExpedicion: 'LP' });
  });
  it('colapsa el sufijo repetido pero no decide entre dos distintos', () => {
    expect(parsearCedula('3626966 LP LP')).toEqual({ numeroDocumento: '3626966', complemento: null, lugarExpedicion: 'LP' });
    expect(parsearCedula('3626966 LP CB')).toMatchObject({ numeroDocumento: null, ilegible: true });
  });
  it('N/A, solo letras y vacío no son documento', () => {
    ['N/A LP', 'N/A', 'N/AN/A LP', 'LP', '', null].forEach((v) => {
      expect(parsearCedula(v)).toEqual({ numeroDocumento: null, complemento: null, lugarExpedicion: null });
    });
  });
  it('número sin sufijo devuelve expedición null', () => {
    expect(parsearCedula('3626966')).toEqual({ numeroDocumento: '3626966', complemento: null, lugarExpedicion: null });
  });
  it('un formato desconocido con dígitos se marca ilegible, no se adivina', () => {
    expect(parsearCedula('12-34 X/9')).toMatchObject({ numeroDocumento: null, ilegible: true });
    expect(parsearCedula('E-12345678 LP')).toMatchObject({ numeroDocumento: null, ilegible: true });
  });
});

describe('padron-legado — fecha', () => {
  it('convierte d/m/aaaa a ISO', () => {
    expect(parsearFecha('10/5/1980', HOY)).toBe('1980-05-10');
    expect(parsearFecha('1/12/2001', HOY)).toBe('2001-12-01');
  });
  it('acepta aaaa-mm-dd', () => {
    expect(parsearFecha('1975-03-02', HOY)).toBe('1975-03-02');
  });
  it('rechaza fechas imposibles, futuras o con año absurdo', () => {
    expect(parsearFecha('31/2/1980', HOY)).toBeNull();
    expect(parsearFecha('1/1/3605', HOY)).toBeNull();
    expect(parsearFecha('1/1/1899', HOY)).toBeNull();
    expect(parsearFecha('1/1/2027', HOY)).toBeNull();
    expect(parsearFecha('45', HOY)).toBeNull();
    expect(parsearFecha(null, HOY)).toBeNull();
  });
});

describe('padron-legado — sexo, sangre, estado civil, teléfono', () => {
  it('solo M o F', () => {
    expect(parsearSexo('m')).toBe('M');
    expect(parsearSexo('F')).toBe('F');
    expect(parsearSexo('N/A')).toBeNull();
  });

  it.each([
    ['O RH +', 'O+'], ['A RH+', 'A+'], ['AB RH-', 'AB-'], ['O+', 'O+'], ['B RH -', 'B-'],
    ['N/A', null], ['1', null], ['2', null], ['-', null], [null, null],
  ])('grupo sanguíneo %p → %p', (entrada, esperado) => {
    expect(parsearGrupoSanguineo(entrada)).toBe(esperado);
  });

  it.each([
    ['SOLTER@', 'SOLTERO'], ['SOTER@', 'SOLTERO'], ['CASAD@', 'CASADO'], ['VIUD@', 'VIUDO'],
    ['DIVORCIAD@', 'DIVORCIADO'], ['SOLTERA', 'SOLTERO'],
    ['CONVIVIENTE', null], ['3', null], ['4', null], ['N/A', null],
  ])('estado civil %p → %p', (entrada, esperado) => {
    expect(parsearEstadoCivil(entrada)).toBe(esperado);
  });

  it('separa móvil y fijo, y descarta la basura', () => {
    expect(parsearTelefono('77012345')).toEqual({ telefono: null, telefonoMovil: '77012345' });
    expect(parsearTelefono('2 123456')).toEqual({ telefono: '2123456', telefonoMovil: null });
    expect(parsearTelefono('2-123456')).toEqual({ telefono: '2123456', telefonoMovil: null });
    expect(parsearTelefono('1')).toEqual({ telefono: null, telefonoMovil: null });
    expect(parsearTelefono('N/A')).toEqual({ telefono: null, telefonoMovil: null });
  });
});

describe('padron-legado — apellidos', () => {
  it('parte paterno y materno', () => {
    expect(separarApellidos('Rada Mamani')).toEqual({ primerApellido: 'RADA', segundoApellido: 'MAMANI' });
  });
  it('un solo apellido deja el materno en null', () => {
    expect(separarApellidos('Pacheco')).toEqual({ primerApellido: 'PACHECO', segundoApellido: null });
  });
  it('las partículas se pegan al apellido que las sigue', () => {
    expect(separarApellidos('De la Cruz Mamani')).toEqual({ primerApellido: 'DE LA CRUZ', segundoApellido: 'MAMANI' });
    expect(separarApellidos('Quispe del Castillo')).toEqual({ primerApellido: 'QUISPE', segundoApellido: 'DEL CASTILLO' });
  });
  it('vacío no inventa apellidos', () => {
    expect(separarApellidos('')).toEqual({ primerApellido: null, segundoApellido: null });
    expect(separarApellidos(null)).toEqual({ primerApellido: null, segundoApellido: null });
  });
});

describe('padron-legado — normalizarFila', () => {
  it('una fila limpia produce los datos de la persona', () => {
    const r = normalizarFila(fila(), HOY);
    expect(r.rechazo).toBeUndefined();
    expect(r.datos).toEqual({
      tipoDocumento: 'CI',
      numeroDocumento: '3626966',
      complemento: null,
      lugarExpedicion: 'LP',
      nombres: 'RUTH',
      primerApellido: 'RADA',
      segundoApellido: 'MAMANI',
      fechaNacimiento: '1980-05-10',
      sexo: 'F',
      estadoCivil: 'CASADO',
      telefono: null,
      telefonoMovil: '77012345',
      direccion: 'CALLE 5 N 100',
      grupoSanguineo: 'O+',
    });
    expect(r.legado).toMatchObject({
      legadoId: 10, matriculaLegada: '80-0510-RMR', tipoAfiliado: 'TITULAR', estadoLegado: 'ACTIVO',
    });
  });

  it('sin cédula entra igual, sin documento ni expedición', () => {
    const r = normalizarFila(fila({ cedula: 'N/A LP' }), HOY);
    expect(r.datos.numeroDocumento).toBeNull();
    expect(r.datos.lugarExpedicion).toBeNull();
  });

  it('una cédula con complemento lo lleva a la persona', () => {
    const r = normalizarFila(fila({ cedula: '3626966-1A LP' }), HOY);
    expect(r.datos).toMatchObject({ numeroDocumento: '3626966', complemento: '1A', lugarExpedicion: 'LP' });
  });

  it('conserva la fila original completa para el saneamiento', () => {
    expect(normalizarFila(fila({ ecivil: 'CONVIVIENTE' }), HOY).legado.datos.ecivil).toBe('CONVIVIENTE');
  });

  it.each([
    [{ gender: 'N/A' }, MOTIVOS_RECHAZO.SEXO_INVALIDO],
    [{ day_of_birth: '31/2/1980' }, MOTIVOS_RECHAZO.FECHA_INVALIDA],
    [{ day_of_birth: '1/1/3605' }, MOTIVOS_RECHAZO.FECHA_INVALIDA],
    [{ lastname: '' }, MOTIVOS_RECHAZO.NOMBRE_INCOMPLETO],
    [{ name: 'N/A' }, MOTIVOS_RECHAZO.NOMBRE_INCOMPLETO],
    [{ cedula: '3626966' }, MOTIVOS_RECHAZO.EXPEDICION_FALTANTE],
    [{ cedula: 'E-12345678 LP' }, MOTIVOS_RECHAZO.DOCUMENTO_ILEGIBLE],
  ])('rechaza %p con %s', (extra, motivo) => {
    const r = normalizarFila(fila(extra), HOY);
    expect(r.rechazo).toBe(motivo);
    expect(r.datos).toBeUndefined();
    expect(r.legado.legadoId).toBe(10);
  });
});

describe('padron-legado — lectura del dump', () => {
  it('lee las columnas del INSERT', () => {
    const linea = 'INSERT INTO `pacient` (`id`, `cedula`, `name`) VALUES';
    expect(columnasDeInsert(linea)).toEqual(['id', 'cedula', 'name']);
    expect(columnasDeInsert('INSERT INTO `otra` (`id`) VALUES')).toBeNull();
  });

  it('parsea una tupla con NULL, comillas y escapes', () => {
    const t = "(1, '3626966 LP', 'O\\'BRIEN', NULL, 'a, b', 'N/A'),";
    expect(parsearTupla(t)).toEqual(['1', '3626966 LP', "O'BRIEN", null, 'a, b', 'N/A']);
  });

  it("un NULL entre comillas es texto, no null", () => {
    expect(parsearTupla("(2, 'NULL')")).toEqual(['2', 'NULL']);
  });

  it("acepta la comilla duplicada de SQL ('')", () => {
    expect(parsearTupla("(3, 'D''ANGELO');")).toEqual(['3', "D'ANGELO"]);
  });
});
