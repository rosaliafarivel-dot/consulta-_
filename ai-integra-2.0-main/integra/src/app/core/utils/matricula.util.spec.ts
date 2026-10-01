import { generarMatricula } from './matricula.util';

// Los mismos vectores viven en el test del servidor
// (backend/src/utils/matricula.test.js). Si cambia uno, cambian los dos.
describe('matrícula — ejemplos de la norma', () => {
  it('varón: JUAN JAIME LAGUNA CALLE, 20/05/2015', () => {
    expect(generarMatricula({
      fechaNacimiento: '2015-05-20', sexo: 'M',
      nombres: 'JUAN JAIME', primerApellido: 'LAGUNA', segundoApellido: 'CALLE'
    })).toBe('2015-0520-LCJ');
  });

  it('mujer: ANDREA MARIELA POZO CESPEDES, 15/11/1976 — noviembre es 61', () => {
    expect(generarMatricula({
      fechaNacimiento: '1976-11-15', sexo: 'F',
      nombres: 'ANDREA MARIELA', primerApellido: 'POZO', segundoApellido: 'CESPEDES'
    })).toBe('1976-6115-PCA');
  });

  it('un solo apellido: FERNANDO PACHECO, 14/10/1990', () => {
    expect(generarMatricula({
      fechaNacimiento: '1990-10-14', sexo: 'M',
      nombres: 'FERNANDO', primerApellido: 'PACHECO', segundoApellido: null
    })).toBe('1990-1014-PAF');
  });
});

describe('matrícula — el mes codifica el género', () => {
  const base = { nombres: 'ANA', primerApellido: 'RADA', segundoApellido: 'DIAZ' };
  const mes = (sexo: string, fechaNacimiento: string) =>
    generarMatricula({ ...base, sexo, fechaNacimiento })!.slice(5, 7);

  const casos: [string, string, string][] = [
    ['2000-01-05', '01', '51'],
    ['2000-09-05', '09', '59'],
    ['2000-10-05', '10', '60'],
    ['2000-12-05', '12', '62']
  ];
  casos.forEach(([fecha, varon, mujer]) => {
    it(`${fecha} → varón ${varon}, mujer ${mujer}`, () => {
      expect(mes('M', fecha)).toBe(varon);
      expect(mes('F', fecha)).toBe(mujer);
    });
  });
});

describe('matrícula — datos incompletos', () => {
  const completo = {
    fechaNacimiento: '2015-05-20', sexo: 'M',
    nombres: 'JUAN', primerApellido: 'LAGUNA', segundoApellido: 'CALLE'
  };

  it('sin fecha de nacimiento no muestra nada', () => {
    expect(generarMatricula({ ...completo, fechaNacimiento: null })).toBeNull();
  });

  it('sin nombres no muestra nada', () => {
    expect(generarMatricula({ ...completo, nombres: '' })).toBeNull();
  });

  it('sin ningún apellido no muestra nada', () => {
    expect(generarMatricula({ ...completo, primerApellido: '', segundoApellido: '' })).toBeNull();
  });

  it('normaliza a mayúsculas y recorta espacios', () => {
    expect(generarMatricula({ ...completo, nombres: '  juan ', primerApellido: 'laguna' }))
      .toBe('2015-0520-LCJ');
  });
});
