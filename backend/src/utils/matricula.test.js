const { generarMatricula, generarMatriculaUnica } = require('./matricula');

// Los mismos vectores viven en el spec del cliente
// (integra/src/app/core/utils/matricula.util.spec.ts). Si cambia uno, cambian los dos.
describe('matrícula — ejemplos de la norma', () => {
  it('varón: JUAN JAIME LAGUNA CALLE, 20/05/2015', () => {
    expect(generarMatricula({
      fechaNacimiento: '2015-05-20', sexo: 'M',
      nombres: 'JUAN JAIME', primerApellido: 'LAGUNA', segundoApellido: 'CALLE',
    })).toBe('2015-0520-LCJ');
  });

  it('mujer: ANDREA MARIELA POZO CESPEDES, 15/11/1976 — noviembre es 61', () => {
    expect(generarMatricula({
      fechaNacimiento: '1976-11-15', sexo: 'F',
      nombres: 'ANDREA MARIELA', primerApellido: 'POZO', segundoApellido: 'CESPEDES',
    })).toBe('1976-6115-PCA');
  });

  it('un solo apellido: FERNANDO PACHECO, 14/10/1990 — dos letras del único apellido', () => {
    expect(generarMatricula({
      fechaNacimiento: '1990-10-14', sexo: 'M',
      nombres: 'FERNANDO', primerApellido: 'PACHECO', segundoApellido: null,
    })).toBe('1990-1014-PAF');
  });
});

describe('matrícula — el mes codifica el género', () => {
  const base = { fechaNacimiento: '2000-01-05', nombres: 'ANA', primerApellido: 'RADA', segundoApellido: 'DIAZ' };
  const mes = (sexo, fecha) => generarMatricula({ ...base, sexo, fechaNacimiento: fecha }).slice(5, 7);

  it.each([
    ['2000-01-05', '01', '51'],
    ['2000-05-05', '05', '55'],
    ['2000-09-05', '09', '59'],
    ['2000-10-05', '10', '60'],
    ['2000-11-05', '11', '61'],
    ['2000-12-05', '12', '62'],
  ])('%s → varón %s, mujer %s', (fecha, varon, mujer) => {
    expect(mes('M', fecha)).toBe(varon);
    expect(mes('F', fecha)).toBe(mujer);
  });

  it('la matrícula siempre mide 13 caracteres con los guiones', () => {
    expect(generarMatricula({ ...base, sexo: 'F' })).toHaveLength(13);
  });
});

describe('matrícula — datos incompletos', () => {
  const completo = {
    fechaNacimiento: '2015-05-20', sexo: 'M',
    nombres: 'JUAN', primerApellido: 'LAGUNA', segundoApellido: 'CALLE',
  };

  it.each([
    ['sin fecha de nacimiento', { fechaNacimiento: null }],
    ['sin nombres', { nombres: '' }],
    ['sin ningún apellido', { primerApellido: '', segundoApellido: '' }],
  ])('%s devuelve null en vez de una clave mal formada', (_, parche) => {
    expect(generarMatricula({ ...completo, ...parche })).toBeNull();
  });

  it('con sólo apellido materno usa sus dos primeras letras', () => {
    expect(generarMatricula({ ...completo, primerApellido: '', segundoApellido: 'CALLE' }))
      .toBe('2015-0520-CAJ');
  });

  it('normaliza a mayúsculas y recorta espacios', () => {
    expect(generarMatricula({ ...completo, nombres: '  juan ', primerApellido: 'laguna' }))
      .toBe('2015-0520-LCJ');
  });
});

describe('matrícula — dígito de diferenciación', () => {
  it('sin colisión no agrega nada', async () => {
    const libre = async () => false;
    expect(await generarMatriculaUnica({
      fechaNacimiento: '2015-05-20', sexo: 'M', nombres: 'JUAN', primerApellido: 'LAGUNA', segundoApellido: 'CALLE',
    }, libre)).toBe('2015-0520-LCJ');
  });

  /** El caso de la norma: JORGE LAYME CUEVAS choca con JUAN JAIME LAGUNA CALLE. */
  it('con la base tomada agrega el 1', async () => {
    const tomadas = new Set(['2015-0520-LCJ']);
    expect(await generarMatriculaUnica({
      fechaNacimiento: '2015-05-20', sexo: 'M', nombres: 'JORGE', primerApellido: 'LAYME', segundoApellido: 'CUEVAS',
    }, async (m) => tomadas.has(m))).toBe('2015-0520-LCJ1');
  });

  it('con la base y el 1 tomados sigue contando', async () => {
    const tomadas = new Set(['2015-0520-LCJ', '2015-0520-LCJ1']);
    expect(await generarMatriculaUnica({
      fechaNacimiento: '2015-05-20', sexo: 'M', nombres: 'JOSE', primerApellido: 'LOPEZ', segundoApellido: 'CRUZ',
    }, async (m) => tomadas.has(m))).toBe('2015-0520-LCJ2');
  });

  it('sin datos suficientes no inventa una matrícula', async () => {
    expect(await generarMatriculaUnica({ fechaNacimiento: null }, async () => false)).toBeNull();
  });
});
