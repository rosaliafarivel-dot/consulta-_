const fs = require('node:fs');
const path = require('node:path');
const { permisosDe, PERMISO_MENU } = require('./acceso');
const { edadA, nombreDe } = require('./comun');
const { seccionesDe, iniciales, leerCampos, leerLaborales } = require('./campos');
const { valorar, calcularImc } = require('./valoracion');
const { leerSignos, fueraDeRango } = require('./signos.service');
const { estadoDe } = require('./consultas.service');
const { rangoFichas, aExcel } = require('./reportes.service');
const { TOTAL_FICHAS, horaDeFicha, siguienteFicha } = require('./fichas');
const { leerDatos } = require('./examenes.service');

const base = {
  nro_recibo: ' r-1 ', nro_sigep: '', apellido_paterno: 'prueba', apellido_materno: 'ñandú', nombres: 'persona  de', sexo: 'F', fecha_nacimiento: '1990-05-20', posible_embarazo: false,
  empresa_id: 1, fecha_ingreso: '2026-12-01', fecha_programada: '2026-12-29', fecha_revision: '2027-01-05', fecha_caducidad: '2027-03-01', laboratorio: true, rayos_x: true,
};

test('las 56 fichas conservan el horario original', () => {
  expect(TOTAL_FICHAS).toBe(56);
  expect([1, 4, 5, 17, 33, 47, 48, 54, 55, 56].map(horaDeFicha)).toEqual(['08:00', '08:00', '08:15', '09:00', '10:00', '10:45', '11:00', '11:45', '12:00', '12:15']);
  expect(horaDeFicha(57)).toBeNull();
});

test('toma la primera ficha libre y avisa cuando el día está lleno', () => {
  expect(siguienteFicha([])).toBe(1);
  expect(siguienteFicha([1, 2, 4])).toBe(3);
  expect(siguienteFicha([1, 2], 2)).toBeNull(); // cupo reducido por incapacidades
  expect(siguienteFicha(Array.from({ length: 56 }, (_, i) => i + 1))).toBeNull();
});

test('cada función ve solo lo suyo', () => {
  expect(permisosDe(false, null)).toMatchObject({ ver: false, programar: false, admin: false });
  expect(permisosDe(false, 'medico')).toMatchObject({ ver: true, programar: false, admin: false });
  expect(permisosDe(false, 'programador')).toMatchObject({ ver: true, programar: true, admin: false });
  expect(permisosDe(false, 'todas')).toMatchObject({ admin: true, programar: true });
  expect(permisosDe(false, 'laboratorio')).toMatchObject({ laboratorio: true, clinico: false, radiologia: false });
  expect(permisosDe(false, 'enfermeria')).toMatchObject({ signos: true, revisar: false, clinico: false });
});

test('cada menú creado en la base tiene un permiso que lo muestra', () => {
  const carpeta = path.join(__dirname, '../../../prisma/migrations');
  const sql = fs.readdirSync(carpeta).filter((d) => d.includes('medicina_trabajo_menu')).map((d) => fs.readFileSync(path.join(carpeta, d, 'migration.sql'), 'utf8')).join('');
  const rutas = [...sql.matchAll(/-outline', '(?:\/medicina-trabajo\/)?([a-z][a-z/-]*)', \d+/g)].map((m) => m[1]);
  expect(rutas.length).toBeGreaterThanOrEqual(23);
  const permisos = permisosDe(true, null);
  for (const ruta of rutas) expect([ruta, permisos[PERMISO_MENU[ruta.split('/')[0]]]]).toEqual([ruta, true]);
});

describe('datos del preocupacional', () => {
  const leer = (cambio) => leerDatos({ ...base, ...cambio }, '2026-12-28');

  test('guarda en mayúsculas y sin espacios de más', () => {
    expect(leer({})).toMatchObject({ nroRecibo: 'R-1', apellidoMaterno: 'ÑANDÚ', nombres: 'PERSONA DE', rayosX: true });
  });

  test('pide recibo o SIGEP y fechas desde la solicitud', () => {
    expect(() => leer({ nro_recibo: '' })).toThrow(/Recibo o el Nro. de Documento SIGEP/);
    expect(() => leer({ nro_recibo: '', nro_sigep: '9' })).not.toThrow();
    expect(() => leer({ fecha_programada: '2026-12-27' })).toThrow(/anterior a la fecha de solicitud/);
    expect(() => leer({ fecha_caducidad: '' })).toThrow(/Fecha de caducidad/);
    expect(() => leer({ fecha_nacimiento: '2999-01-01' })).toThrow(/nacimiento/);
  });

  test('con posible embarazo no pide rayos X, y solo aplica a mujeres', () => {
    expect(leer({ posible_embarazo: true })).toMatchObject({ posibleEmbarazo: true, rayosX: false });
    expect(leer({ posible_embarazo: true, sexo: 'M' })).toMatchObject({ posibleEmbarazo: false, rayosX: true });
  });

  test('la edad cambia el día del cumpleaños', () => {
    expect([edadA('1990-05-20', '2026-05-19'), edadA('1990-05-20', '2026-05-20')]).toEqual([35, 36]);
  });
});

describe('control periódico', () => {
  const control = { ...base, nro_recibo: '', matricula: '90 0520 abc', nro_historia: 'h-1', lab_glicemia: true, interconsulta: true, especialidad: 'cardiología' };
  test('pide matrícula en lugar de recibo y guarda los análisis marcados', () => {
    const d = leerDatos(control, '2026-12-28', 'CONTROL');
    expect(d).toMatchObject({ matricula: '900520ABC', datos: { lab_glicemia: true, lab_ego: false, especialidad: 'CARDIOLOGÍA' } });
    expect(d.nroRecibo).toBeUndefined();
    expect(() => leerDatos({ ...control, matricula: '' }, '2026-12-28', 'CONTROL')).toThrow(/matrícula/);
    expect(() => leerDatos({ ...control, especialidad: '' }, '2026-12-28', 'CONTROL')).toThrow(/interconsulta/);
    expect(leerDatos({ ...control, laboratorio: false }, '2026-12-28', 'CONTROL').datos.lab_glicemia).toBe(false);
  });
});

describe('formularios clínicos', () => {
  test('los textos iniciales son válidos y no se repite ningún campo', () => {
    for (const formulario of ['PRE', 'POST', 'CONTROL', 'INCAP', 'LAB', 'HEMO', 'RX']) {
      const secciones = seccionesDe(formulario, 'F');
      const claves = secciones.flatMap((s) => s.campos.map((f) => f.clave));
      expect(new Set(claves).size).toBe(claves.length);
      expect(() => leerCampos(secciones, iniciales(secciones))).not.toThrow();
    }
  });
  test('los antecedentes ginecológicos no aparecen en hombres', () => {
    expect(seccionesDe('PRE', 'M').some((s) => s.soloMujer)).toBe(false);
    expect(leerCampos(seccionesDe('PRE', 'M'), { menarca: '12', piel: 'normal\n\n\n\nsin  lesiones', extra: 'x' })).toMatchObject({ piel: 'NORMAL\n\nSIN LESIONES' });
    expect(leerCampos(seccionesDe('PRE', 'M'), { menarca: '12', extra: 'x' })).not.toHaveProperty('menarca');
  });
  test('rechaza opciones fuera de la lista y descarta filas vacías', () => {
    expect(() => leerCampos(seccionesDe('PRE', 'M'), { grupo_sanguineo: 'Z' })).toThrow(/lista/);
    expect(leerLaborales('PRE', [{ empresa: 'acme', fisico: true }, { quimico: true }])).toEqual([expect.objectContaining({ empresa: 'ACME', fisico: true, quimico: false })]);
  });
});

describe('signos vitales', () => {
  const buenos = { peso: 70, talla: 1.7, sistolica: 120, diastolica: 80, cardiaca: 70, respiratoria: 16, temperatura: 36.5, saturacion: 96 };
  test('calcula el IMC y avisa lo que está fuera de rango', () => {
    expect(calcularImc(70, 1.7)).toBe(24.22);
    expect(fueraDeRango(leerSignos(buenos))).toEqual([]);
    expect(fueraDeRango(leerSignos({ ...buenos, sistolica: 150, temperatura: 38 }))).toEqual(['Presión sistólica 150', 'Temperatura 38']);
  });
  test('exige todo y evita errores de tipeo', () => {
    expect(() => leerSignos({ ...buenos, peso: '' })).toThrow(/Peso/);
    expect(() => leerSignos({ ...buenos, talla: 170 })).toThrow(/Talla/);
    expect(() => leerSignos({ ...buenos, diastolica: 130 })).toThrow(/diastólica/);
  });
  test('valora con los límites del original', () => {
    const nivel = (cambio) => Object.fromEntries(Object.entries(valorar({ ...buenos, imc: 24, ...cambio })).map(([k, x]) => [k, x.nivel]));
    expect(Object.values(nivel({})).every((n) => n === 'normal')).toBe(true);
    expect(nivel({ sistolica: 200, diastolica: 85 }).presion).toBe('critico');
    expect(nivel({ sistolica: 135, diastolica: 85 }).presion).toBe('regular');
    expect(nivel({ saturacion: 92, imc: 31, cardiaca: 130 })).toMatchObject({ saturacion: 'regular', imc: 'regular', cardiaca: 'critico' });
  });
});

test('el seguimiento dice en qué paso va el trámite', () => {
  const e = { tipo: 'PRE', turnos: [], certificado: null, signos: null, fechaProgramada: new Date('2099-01-01'), fechaRevision: new Date('2099-01-09') };
  expect(estadoDe(e)[0]).toBe('PROGRAMADO');
  expect(estadoDe({ ...e, fechaProgramada: new Date('2020-01-01'), fechaRevision: new Date('2020-01-09') })[0]).toBe('CITA VENCIDA');
  expect(estadoDe({ ...e, signos: { id: 1 } })[0]).toBe('EN EVALUACIÓN');
  expect(estadoDe({ ...e, turnos: [{ completado: true, fecha: new Date('2026-01-01') }] })[0]).toBe('PENDIENTE CERTIFICADO');
  expect(estadoDe({ ...e, certificado: { conclusion: 'NO_APTO' } }, false)[2]).toBe('Certificado emitido');
});

test('junta las fichas seguidas y protege el Excel de fórmulas', async () => {
  expect([rangoFichas([4, 1, 2, 3, 7]), rangoFichas([5])]).toEqual(['Fichas 1-4, 7', 'Ficha 5']);
  const ExcelJS = require('exceljs');
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await aExcel({ titulo: 'T', datos: [], generado_por: 'X', secciones: [{ columnas: ['A', 'B'], filas: [['=1+1', 5]] }] }));
  expect(JSON.stringify(libro.worksheets[0].getSheetValues())).toContain("'=1+1");
  expect(nombreDe({ apellidoPaterno: 'A', apellidoMaterno: '', nombres: 'B' })).toBe('A B');
});
