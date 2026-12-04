const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const ExcelJS = require('exceljs');
const JSZip = require('jszip');
const { PrismaClient } = require('@prisma/client');
const { generarExcel } = require('../src/modules/validacion-planillas/excel');
const { comprobarBaseQa, leerAccesos } = require('./portal-qa-accesos.cjs');

require('dotenv').config({ path: path.join(__dirname, '../.env') });
comprobarBaseQa(process.env.DATABASE_URL);
const accesos = leerAccesos();
const base = new URL(process.env.PORTAL_QA_URL || 'http://127.0.0.1:4326');
assert(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname), 'Use un servidor del Portal local.');
const salida = path.resolve(__dirname, '../../.local/validacion-planillas-qa');
const db = new PrismaClient();
const ruta = '/api/portal-empleador';
const validador = '/validacion-planillas';
const idEjecucion = Date.now().toString(36);

async function api(pathname, token, body, esperado = 200, method = body === undefined ? 'GET' : 'POST') {
  const multipart = body instanceof FormData;
  const respuesta = await fetch(new URL(ruta + pathname, base), {
    method, body: body === undefined || multipart ? body : JSON.stringify(body),
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined && !multipart ? { 'Content-Type': 'application/json' } : {}) },
    signal: AbortSignal.timeout(30000),
  });
  if (respuesta.headers.get('content-type')?.includes('spreadsheet') && respuesta.ok) {
    assert.equal(respuesta.status, esperado, pathname);
    return Buffer.from(await respuesta.arrayBuffer());
  }
  const datos = await respuesta.json();
  assert.equal(respuesta.status, esperado, `${pathname}: ${datos.error?.message ?? 'respuesta inesperada'}`);
  return datos.data ?? datos.error;
}

async function prepararPadron() {
  const publica = await db.empresa.findUniqueOrThrow({ where: { numeroPatronal: '900-01-9802' } });
  const privada = await db.empresa.findUniqueOrThrow({ where: { numeroPatronal: '900-01-9803' } });
  assert.equal(publica.razonSocial, 'Agencia Pública Ficticia de Caminos QA');
  assert.equal(privada.razonSocial, 'Servicios Privados Ficticios de Caminos QA');
  const trabajador = await db.afiliacion.findFirstOrThrow({ where: { empleadorId: publica.id, persona: { numeroDocumento: '999802' } }, include: { persona: true } });
  const trabajadorPrivado = await db.afiliacion.findFirstOrThrow({ where: { empleadorId: privada.id, persona: { numeroDocumento: '999803' } }, include: { persona: true } });
  const adicional = await db.$transaction(async tx => {
    let persona = await tx.persona.findFirst({ where: { numeroDocumento: '0000980240', complemento: '2A' } });
    if (persona) assert.equal(persona.nombres, 'María Ficticia QA');
    else persona = await tx.persona.create({ data: {
      tipoDocumento: 'CI', numeroDocumento: '0000980240', complemento: '2A', lugarExpedicion: 'LP',
      nombres: 'María Ficticia QA', primerApellido: 'González', segundoApellido: 'Peña',
      fechaNacimiento: new Date('1990-05-12'), sexo: 'F', nacionalidad: 'Bolivia',
    } });
    const existe = await tx.afiliacion.findFirst({ where: { empleadorId: publica.id, personaId: persona.id } });
    if (existe) return { ...existe, persona };
    return tx.afiliacion.create({ data: {
      personaId: persona.id, empleadorId: publica.id, numeroPatronal: publica.numeroPatronal,
      enteGestor: 'CSCyRA', condicion: 'TRABAJADOR', estado: 'ACTIVA', fechaInicio: trabajador.fechaInicio,
      totalGanado: 4200, cargo: 'Dependiente QA', regional: 'LA PAZ', motivo: 'Fixture de conciliación QA',
    }, include: { persona: true } });
  });
  return { trabajador, adicional, trabajadorPrivado };
}

function datos(afiliacion) {
  const p = afiliacion.persona;
  return [p.tipoDocumento, p.numeroDocumento, p.complemento, p.nombres, p.primerApellido, p.segundoApellido, 30, 4200];
}
const cambiar = (fila, columna, valor) => fila.map((v, i) => i === columna ? valor : v);

async function guardar(nombre, bytes) {
  await fs.writeFile(path.join(salida, nombre), bytes);
  return bytes;
}

async function libro(nombre, filas) {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(await generarExcel());
  libro.title = nombre;
  libro.worksheets[0].name = `QA ${nombre.slice(0, 2)} ${idEjecucion}`;
  libro.worksheets[0].addRows(filas);
  return guardar(nombre, Buffer.from(await libro.xlsx.writeBuffer()));
}

function carga(nombre, bytes, campos) {
  const form = new FormData();
  Object.entries(campos).forEach(([k, v]) => form.append(k, String(v)));
  form.append('archivo', new Blob([bytes]), nombre);
  return form;
}

async function editarExcel(nombre, bytes, editar) {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(bytes);
  editar(libro.worksheets[0]);
  return guardar(nombre, Buffer.from(await libro.xlsx.writeBuffer()));
}

async function run() {
  await fs.mkdir(salida, { recursive: true });
  const { trabajador, adicional, trabajadorPrivado } = await prepararPadron();
  const empresas = { in: [trabajador.empleadorId, trabajadorPrivado.empleadorId] };
  const contarDeclaraciones = () => db.declaracionGestion.count({ where: { empresaId: empresas } });
  const contarPlanillas = () => db.planillaSalarios.count({ where: { empresaId: empresas } });
  const antes = [await contarDeclaraciones(), await contarPlanillas()];
  const periodo = trabajador.fechaInicio.toISOString().slice(0, 7);
  const anterior = new Date(trabajador.fechaInicio);
  anterior.setUTCDate(0);
  const periodoAnterior = anterior.toISOString().slice(0, 7);
  const { token } = await api('/auth', null, { numeroPatronal: '900-01-9802', contrasena: accesos['900-01-9802'] });
  const { token: privado } = await api('/auth', null, { numeroPatronal: '900-01-9803', contrasena: accesos['900-01-9803'] });
  const primera = datos(trabajador), segunda = datos(adicional), tercera = datos(trabajadorPrivado);
  const notas = [`Período QA: ${periodo}. Período anterior: ${periodoAnterior}.`, 'Use el patronal público 900-01-9802, excepto donde se indique otro.', ''];
  const crear = (nombre, bytes, opciones = {}) => api(validador, opciones.token || token, carga(nombre, bytes, { periodo: opciones.periodo || periodo, nombre }));
  const obs = (id, t = token) => api(`${validador}/${id}/resultados?vista=observaciones`, t);
  const validar = (id, version) => api(`${validador}/${id}/revalidar`, token, { version });
  const enviar = (b, nombre, bytes, esperado = 200, t = token) =>
    api(`${validador}/${b.id}/subsanacion`, t, carga(nombre, bytes, { version: b.version }), esperado);
  const caso = async (nombre, filas, nota, codigo, opciones) => {
    const bytes = await libro(nombre, filas);
    const borrador = await crear(nombre, bytes, opciones);
    if (!codigo) assert.equal(borrador.estado, 'VALIDADA', nombre);
    else {
      assert.notEqual(borrador.estado, 'VALIDADA', nombre);
      const resultado = await obs(borrador.id);
      assert(resultado.items.some(o => o.codigo === codigo), `${nombre}: ${codigo}`);
    }
    notas.push(`${nombre} — ${nota}`);
    return { borrador, bytes };
  };

  const { borrador: correcto, bytes: original } = await caso('01-correcta-publica.xlsx', [primera, segunda], 'Dos registros validados.');
  await api(`${validador}/${correcto.id}`, privado, undefined, 404);
  const repetido = await crear('01-correcta-publica.xlsx', original);
  assert.equal(repetido.id, correcto.id);
  await api(validador, token, carga('formato-invalido.xls', original, { periodo }), 422);
  const concurrentes = await Promise.all([0, 1].map(async () => {
    const respuesta = await fetch(new URL(`${ruta}${validador}/${correcto.id}/revalidar`, base), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: correcto.version }),
      signal: AbortSignal.timeout(30000),
    });
    await respuesta.arrayBuffer();
    return respuesta.status;
  }));
  assert.deepEqual(concurrentes.sort(), [200, 409]);
  await caso('02-documento-inexistente.xlsx', [cambiar(primera, 1, '88888888'), segunda], 'Sin afiliación válida y omisión.', 'SIN_AFILIACION_VALIDA');
  await caso('03-nombre-incorrecto.xlsx', [cambiar(primera, 3, 'Persona Diferente'), segunda], 'Identidad incompatible.', 'IDENTIDAD_INCOMPATIBLE');
  await caso('04-error-ortografico.xlsx', [primera, cambiar(segunda, 4, 'Gonzales')], 'Posible error de escritura. Sigue bloqueado.', 'POSIBLE_ERROR_ESCRITURA');
  await caso('05-tildes-y-mayusculas.xlsx', [primera, cambiar(cambiar(segunda, 3, '  MARIA  FICTICIA qa  '), 4, 'gonzalez')], 'Normalización controlada. Válida.');
  await caso('06-otra-empresa.xlsx', [primera, tercera], 'Sin afiliación válida para el patronal público. No revela datos oficiales.', 'SIN_AFILIACION_VALIDA');
  const { borrador: omitido } = await caso('07-omitido.xlsx', [primera], 'Identifica el trabajador omitido y solo permite completar sus salarios.', 'OMITIDA');
  const omision = (await obs(omitido.id)).items.find(o => o.codigo === 'OMITIDA');
  await api(`${validador}/${omitido.id}/registros/${omision.registroId}`, token,
    { version: omitido.version, datos: { numeroDocumento: '88888888' } }, 422, 'PATCH');
  const completado = await api(`${validador}/${omitido.id}/registros/${omision.registroId}`, token,
    { version: omitido.version, datos: { diasPagados: 30, haberBasico: 4200 } }, 200, 'PATCH');
  assert.equal(completado.estado, 'VALIDADA');
  await caso('08-duplicados.xlsx', [primera, primera, segunda], 'Identifica ambas filas duplicadas.', 'DUPLICADO');
  await caso('09-documento-vacio.xlsx', [cambiar(primera, 1, ''), segunda], 'Documento obligatorio y omisión.', 'DOCUMENTO');
  await caso('10-afiliacion-fuera-periodo.xlsx', [primera, segunda], `Use ${periodoAnterior}. Los trabajadores todavía no estaban afiliados.`, 'SIN_AFILIACION_VALIDA', { periodo: periodoAnterior });
  const { borrador: parcial } = await caso('11-salario-y-nombre-invalidos.xlsx',
    [cambiar(primera, 7, -1), cambiar(segunda, 4, 'Gonzales')], 'Dos registros observados para ensayar una corrección parcial.', 'SALARIO_INVALIDO');
  const excel = await api(`${validador}/${parcial.id}/subsanacion`, token);
  const parcialNombre = '12-subsanacion-parcial.xlsx';
  const parcialExcel = await editarExcel(parcialNombre, excel, hoja => {
    hoja.getCell('R2').value = 4200;
    hoja.spliceRows(3, 1);
  });
  const manipulado = await editarExcel('13-id-manipulado.xlsx', parcialExcel, hoja => { hoja.getCell('D2').value = 'fila-inexistente'; });
  await enviar(parcial, '13-id-manipulado.xlsx', manipulado, 422);
  const propioPrivado = await libro('21-correcta-privada.xlsx', [tercera]);
  const borradorPrivado = await crear('21-correcta-privada.xlsx', propioPrivado, { token: privado });
  assert.equal(borradorPrivado.estado, 'VALIDADA');
  await guardar('14-archivo-otra-empresa.xlsx', parcialExcel);
  await enviar(borradorPrivado, '14-archivo-otra-empresa.xlsx', parcialExcel, 422, privado);
  const inyectado = await editarExcel('20-fila-nueva.xlsx', parcialExcel, hoja => {
    hoja.addRow(hoja.getRow(2).values);
    hoja.getCell('D3').value = 'registro-nuevo';
  });
  await enviar(parcial, '20-fila-nueva.xlsx', inyectado, 422);
  const subsanado = await enviar(parcial, parcialNombre, parcialExcel);
  assert.equal(subsanado.resumen.validadas, 1);
  assert.equal(subsanado.resumen.incorrectas, 1);
  await guardar('15-version-anterior.xlsx', parcialExcel);
  await enviar(subsanado, '15-version-anterior.xlsx', parcialExcel, 409);
  assert((await api(`${validador}/${parcial.id}/resultados?vista=historial`, token)).items.some(e => e.accion === 'SUBSANACION_EXCEL'));
  notas.push('12 a 15 — Los Excel quedaron asociados a la ejecución de QA. Para reproducir, descargue nuevamente la subsanación de su borrador 11. 12 corrige una fila, 13 se rechaza por ID, 14 se rechaza por propiedad y 15 por versión.');
  const masivas = Array.from({ length: 1998 }, (_, i) => cambiar(primera, 1, String(87000000 + i)));
  await caso('16-dos-mil-filas.xlsx', [primera, segunda, ...masivas], 'Procesa 2.000 filas. Solo dos están afiliadas y la respuesta se pagina.', 'SIN_AFILIACION_VALIDA');
  try {
    await db.afiliacion.update({ where: { id: adicional.id }, data: { estado: 'INACTIVA', fechaFin: null } });
    await caso('17-regularizacion-padron.xlsx', [primera, segunda], 'En el escenario QA se marca temporalmente una baja sin fecha. El padrón queda por regularizar.', 'PADRON_NO_VERIFICABLE');
  } finally {
    await db.afiliacion.update({ where: { id: adicional.id }, data: { estado: adicional.estado, fechaFin: adicional.fechaFin } });
  }
  const { borrador: cambio } = await caso('18-cambio-historico.xlsx', [primera, segunda], 'Valida inicialmente. Al retirar temporalmente la afiliación del período, la revalidación invalida el borrador.');
  try {
    await db.afiliacion.update({ where: { id: adicional.id }, data: { estado: 'DESAFILIADA', fechaInicio: new Date(`${periodoAnterior}-01`), fechaFin: anterior } });
    const revalidado = await validar(cambio.id, cambio.version);
    assert.equal(revalidado.estado, 'PENDIENTE_REGULARIZACION');
  } finally {
    await db.afiliacion.update({ where: { id: adicional.id }, data: { estado: adicional.estado, fechaInicio: adicional.fechaInicio, fechaFin: adicional.fechaFin } });
  }
  const { borrador: dup } = await caso('19-base-duplicado-subsecuente.xlsx',
    [primera, segunda, cambiar(primera, 1, '88888887')], 'El borrador parte de dos filas válidas y una identidad equivocada.', 'SIN_AFILIACION_VALIDA');
  const dupExcel = await api(`${validador}/${dup.id}/subsanacion`, token);
  const dupNombre = '19-subsanacion-introduce-duplicado.xlsx';
  const duplicado = await editarExcel(dupNombre, dupExcel, hoja => { hoja.getCell('L2').value = primera[1]; });
  const resultado = await enviar(dup, dupNombre, duplicado);
  assert.equal(resultado.resumen.duplicadas, 2);
  assert.deepEqual([await contarDeclaraciones(), await contarPlanillas()], antes);
  notas.push('19 — La corrección introduce un duplicado con una fila que antes estaba validada. 20 agrega una fila con ID no autorizado y se rechaza. 21 corresponde a la empresa privada 900-01-9803.');
  await fs.writeFile(path.join(salida, 'LEEME.txt'), notas.join('\n') + '\n');
  const zip = new JSZip();
  for (const nombre of await fs.readdir(salida)) {
    if (nombre === 'LEEME.txt' || nombre.endsWith('.xlsx')) zip.file(nombre, await fs.readFile(path.join(salida, nombre)));
  }
  await guardar('escenarios-validacion-planillas.zip', await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
  console.log('Escenarios QA verificados en la API y guardados en', salida);
}

run().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
