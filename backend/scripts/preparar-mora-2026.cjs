const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcrypt');
const { Prisma } = require('@prisma/client');
const { carpeta, cargarEntorno } = require('./mora-2026-base.cjs');

cargarEntorno();
const prisma = require('../src/config/prisma-client');
const cotizaciones = require('../src/modules/cotizaciones/cotizaciones.service');
const mora = require('../src/modules/cotizaciones/detalle-mora.service');
const ufv = require('../src/services/ufv.service');
const recibos = require('../src/modules/gestion-planillas/recibos');
const { fechaObligacion, desplazarFecha, hoyBolivia } = require('../src/services/liquidacion-portal');

const escenarios = [
  ['al_dia', 'Al día', 3, 'todos', 'todos'],
  ['un_pendiente', 'Un período pendiente', 11, [], [11]],
  ['dos_pendientes', 'Dos períodos pendientes', 10, [], [10, 11]],
  ['tres_impagos', 'Tres períodos consecutivos impagos', 9, [], [9, 10]],
  ['cuatro_impagos', 'Cuatro períodos impagos', 8, [], [8]],
  ['cinco_impagos', 'Cinco o más períodos impagos', 7, [], [7, 8]],
  ['saltos', 'Períodos impagos no consecutivos', 2, [2, 4, 6, 7, 8, 9, 11], [2, 4, 6, 7, 8, 9, 11]],
  ['declarada', 'Declaración presentada sin pago', 6, [6], [6, 7, 8, 9]],
  ['sin_planilla', 'Períodos sin declaración', 5, [5], [5]],
  ['parcial', 'Pago parcial histórico', 4, [4], [4, 5]],
  ['aviso', 'Nota de Aviso emitida', 6, [6], [6, 7]],
  ['cargo_pronto', 'Nota de Cobro próxima', 6, [6], [6, 7]],
  ['cargo', 'Nota de Cobro emitida', 6, [6], [6, 7]],
  ['coactivo', 'Informe Coactivo interno', 4, [4], [4, 5]],
  ['convenio', 'Plan de pago vigente', 7, [7], [7, 8]],
  ['incumplido', 'Plan con cuota vencida', 5, [5], [5, 6]],
  ['congelado', 'Congelamiento jurídico retroactivo', 1, [1], [1, 2, 3]],
  ['mixto', 'Períodos en distintas instancias', 1, [], [1, 2, 3, 4, 5]],
  ['sin_base', 'Mora sin planilla de referencia', 8, [], []],
  ['regularizada', 'Regularizada con histórico', 8, 'todos', 'todos'],
];

const gestion = 2026;
const fecha = (mes, dia) => `2026-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
const instante = dia => new Date(dia + 'T15:00:00Z');
const clave = (e, mes) => `QA26-${e.id}-${mes}`;
const incluye = (meses, m) => meses === 'todos' || meses.includes(m);

async function crearActor() {
  const sede = await prisma.establecimiento.create({ data: {
    nombre: 'Sede QA Mora 2026', tipo: 'Administrativa', departamento: 'LA PAZ', ciudad: 'La Paz',
    direccion: 'Dirección de ensayo', telefono: '0000000', nivel: '1', enteGestor: 'CSC',
  } });
  const rol = await prisma.rol.create({ data: { nombre: 'Administrador de pruebas', codigo: 'admin' } });
  const modulo = await prisma.modulo.create({ data: { nombre: 'Cotizaciones y Mora', ruta: '/cotizaciones', icono: 'calculator-outline',
    orden: 1, grupo: 'Gestión', moduloRoles: { create: { rolId: rol.id } } } });
  await prisma.itemMenu.createMany({ data: [
    { moduloId: modulo.id, nombre: 'Detalle Mora', ruta: '/cotizaciones/reportes-generales/detalle-mora', orden: 1, icono: 'document-text-outline' },
    { moduloId: modulo.id, nombre: 'Planes de pago', ruta: '/cotizaciones/convenios', orden: 2, icono: 'calendar-outline' },
    { moduloId: modulo.id, nombre: 'Gestión de Planillas', ruta: '/cotizaciones/planillas', orden: 3, icono: 'list-outline' },
  ] });
  const afiliacion = await prisma.modulo.create({ data: { nombre: 'Afiliación', ruta: '/afiliacion',
    icono: 'people-outline', orden: 2, grupo: 'Gestión', moduloRoles: { create: { rolId: rol.id } } } });
  await prisma.itemMenu.create({ data: { moduloId: afiliacion.id, nombre: 'Empresas',
    ruta: '/afiliacion/empresas', orden: 1, icono: 'business-outline' } });
  return prisma.usuario.create({ data: {
    nombre: 'Operador', apellido: 'QA 2026', usuario: 'mora.qa', email: 'mora.qa@example.invalid',
    rolId: rol.id, establecimientoId: sede.id, passwordHash: await bcrypt.hash(process.env.QA_MORA_CLAVE, 10),
  } });
}

async function declarar(empresa, mes, dia, usuario) {
  const codigo = clave(empresa, mes), totalGanado = 5000 + empresa.orden * 100 + mes * 20;
  const linea = { totalGanado, haberBasico: totalGanado, ciTrabajador: String(9000000 + empresa.orden),
    nombreTrabajador: 'Trabajador de ensayo', cargo: 'Personal de prueba' };
  const planilla = await cotizaciones.crearPlanilla(empresa.id, {
    periodoGestion: gestion, periodoMes: mes, fechaPresentacion: dia, tipoPlanilla: 'ACTIVO_10', lineas: [linea],
    ignorarCorrelatividad: true, observaciones: 'Fuente histórica sintética de ensayo 2026',
  }, { usuario });
  await prisma.planillaSalarios.update({ where: { id: planilla.pls_id }, data: { codigoTramite: codigo, creadoEn: instante(dia) } });
  await prisma.declaracionGestion.create({ data: datosDeclaracion(empresa, mes, dia, planilla, linea) });
  return planilla;
}

function datosDeclaracion(empresa, mes, dia, planilla, linea) {
  const codigo = clave(empresa, mes), limite = fechaObligacion(gestion, mes);
  const importe = planilla.totalAporteConsolidado;
  return { empresaId: empresa.id, planillaId: planilla.pls_id, envioId: codigo, codigo,
    periodo: fecha(mes, 1).slice(0, 7), recibidoEn: instante(dia), diaPresentacion: dia, fechaLimite: limite,
    fueraPlazo: dia > limite, total: importe,
    datos: { razonSocial: empresa.razonSocial, nit: empresa.nit, codigoPatronal: empresa.patronal, dependientes: 1,
      aporte: importe, complementarios: 0, recargos: 0, tipoEmpleador: empresa.tipoEmpleador, detalles: [linea] },
  };
}

async function pagoCompleto(empresa, mes, dia, usuario, planilla) {
  const importe = planilla.totalAporteConsolidado;
  const pago = { banco: 'Banco de ensayo', comprobante: 'DEP-' + clave(empresa, mes), fechaPago: dia, monto: importe.toFixed(2) };
  await prisma.$transaction(async tx => {
    const d = await tx.declaracionGestion.findUniqueOrThrow({ where: { codigo: clave(empresa, mes) } });
    const decision = await tx.decisionGestion.create({ data: {
      declaracionId: d.id, claveOperacion: 'PAGO-' + d.codigo, tipo: 'APROBADA', usuarioId: usuario.id,
      funcionario: 'Operador QA 2026', fecha: instante(dia), motivo: 'Pago completo de ensayo', checklist: [],
    } });
    await tx.declaracionGestion.update({ where: { id: d.id }, data: { estado: 'APROBADA', pagoVerificado: pago } });
    await tx.planillaSalarios.update({ where: { id: planilla.pls_id }, data: { estado: 'APROBADA' } });
    const recibo = await recibos.emitir(tx, { ...d, pagoVerificado: pago }, decision, decision.funcionario);
    await require('../src/modules/gestion-planillas/gestion.service').regularizarMatriz(tx, d, dia, recibo.numero, gestion, mes);
  });
}

async function pagoParcialHistorico(empresa, mes, dia, usuario, planilla) {
  await prisma.$transaction(async tx => {
    const d = await tx.declaracionGestion.findUniqueOrThrow({ where: { codigo: clave(empresa, mes) } });
    const pagado = d.total.div(2).toDecimalPlaces(2);
    const saldo = d.total.minus(pagado);
    const pago = { banco: 'Banco de ensayo', comprobante: 'ANTICIPO-' + d.codigo, fechaPago: dia, monto: pagado.toFixed(2) };
    const decision = await tx.decisionGestion.create({ data: {
      declaracionId: d.id, claveOperacion: 'ANTICIPO-' + d.codigo, tipo: 'APROBADA', usuarioId: usuario.id,
      funcionario: 'Operador QA 2026', fecha: instante(dia), motivo: 'Anticipo histórico de ensayo', checklist: [],
    } });
    const datos = { version: 1, numero: 'REC-' + d.codigo, numeroComplementaria: 'COMP-' + d.codigo, fecha: decision.fecha.toISOString(),
      decisionId: decision.id, declaracionId: d.id, codigo: d.codigo, empresaId: empresa.id, razonSocial: empresa.razonSocial,
      nit: empresa.nit, patronal: empresa.patronal, periodo: d.periodo, totalDeclarado: d.total.toFixed(2),
      pagado: pagado.toFixed(2), saldo: saldo.toFixed(2), pago, funcionario: decision.funcionario };
    const sello = recibos.firmarDatos(datos);
    await tx.declaracionGestion.update({ where: { id: d.id }, data: { estado: 'APROBADA', pagoVerificado: pago } });
    await tx.reciboGestion.create({ data: {
      decisionId: decision.id, fecha: decision.fecha, numero: datos.numero, total: pagado, datos, sello,
      numeroComplementaria: datos.numeroComplementaria, contenido: await recibos.documento(datos, sello),
      complementaria: await recibos.documento(datos, sello, true),
    } });
    await tx.planillaSalarios.update({ where: { id: planilla.pls_id }, data: { estado: 'APROBADA' } });
    await tx.matrizControlAportes.update({ where: { planillaSalariosId: planilla.pls_id }, data: { montoAdeudado: saldo } });
  });
}

async function suscribir(empresa, dia, usuario) {
  const fila = await mora.consultarEmpresa(empresa.id, instante(dia));
  assert(fila.deudaCompleta && fila.montoActualizable > 0);
  for (const p of fila.detallePeriodos) {
    // La matriz se alimenta con el saldo que reconoció el motor en la fecha de suscripción.
    await prisma.matrizControlAportes.updateMany({
      where: { empresaId: empresa.id, periodoGestion: p.gestion, periodoMes: p.mes, estadoAporte: 'PENDIENTE' },
      data: { estadoAporte: 'EN_MORA' },
    });
  }
  const total = new Prisma.Decimal(fila.montoActualizable);
  await cotizaciones.crearConvenio({ empresaId: empresa.id, numeroConvenio: 'CONV-' + empresa.id,
    fechaSuscripcion: dia, montoTotal: total.toFixed(2), cuotaInicial: total.times('0.30').toFixed(2), numeroCuotas: 12,
    observaciones: 'Convenio sintético de ensayo 2026',
  }, { usuario });
}

async function generar() {
  const hoy = hoyBolivia();
  assert(hoy.slice(0, 4) === '2026' && hoy >= '2026-11-20', 'Este conjunto recrea el cierre de noviembre de 2026.');
  const archivoResumen = path.join(carpeta, 'resultado.json');
  if (fs.existsSync(archivoResumen)) {
    const previo = JSON.parse(fs.readFileSync(archivoResumen, 'utf8'));
    if (previo.base === process.env.QA_MORA_DB) {
      await verificar(previo);
      return previo;
    }
  }
  assert.equal(await prisma.empresa.count(), 0, 'La base de ensayo debe estar vacía antes de iniciar la reproducción.');
  const padron = JSON.parse(fs.readFileSync(path.join(carpeta, 'padron-origen.json'), 'utf8'));
  const horizonte = Number(hoy.slice(5, 7));
  const maxId = Math.max(0, ...padron.map(e => e.id));
  const empresaPorCaso = new Map();
  const usuario = await crearActor();
  const hashPortal = await bcrypt.hash(process.env.QA_MORA_CLAVE, 10);
  for (let i = 0; i < Math.max(escenarios.length, padron.length); i += 1) {
    const [caso, nombre, inicio, paga, declara] = escenarios[i % escenarios.length];
    const origen = padron[i];
    const patronal = `730-90-${String(i + 1).padStart(4, '0')}`;
    const ingreso = fecha(inicio, 1 + i % 6);
    const empresa = await prisma.empresa.create({ data: {
      id: origen?.id ?? maxId + i + 1, nit: String(990260000 + i), razonSocial: `QA 2026 · ${nombre}${i >= escenarios.length ? ' ' + (i + 1) : ''}`,
      tipoEmpleador: origen?.tipoEmpleador || 'PRIVADO', direccion: 'Dirección de ensayo', telefono: '0000000', sector: 'PRUEBAS',
      fechaAfiliacion: instante(ingreso), accesoPortal: { create: { numeroPatronal: patronal, passwordHash: hashPortal, debeCambiarPassword: false } },
    } });
    empresaPorCaso.set(i, { ...empresa, caso, inicio, paga, declara, patronal, orden: i });
  }
  await prisma.$queryRaw`SELECT setval(pg_get_serial_sequence('empresas', 'mpr_id'), (SELECT max(mpr_id) FROM empresas))`;

  const eventos = new Map();
  const agenda = (dia, ejecutar) => {
    if (dia > hoy) return;
    if (!eventos.has(dia)) eventos.set(dia, []);
    eventos.get(dia).push(ejecutar);
  };
  const casos = [...empresaPorCaso.values()];
  for (const empresa of casos) {
    for (let mes = empresa.inicio; mes <= horizonte; mes += 1) {
      if (!incluye(empresa.declara, mes)) continue;
      let registro;
      agenda(fecha(mes, 8), async () => { registro = await declarar(empresa, mes, fecha(mes, 8), usuario); });
      if (incluye(empresa.paga, mes)) {
        const pago = empresa.caso === 'regularizada' && mes === 8 ? '2026-10-09' : fecha(mes, 18);
        agenda(pago, () => pagoCompleto(empresa, mes, pago, usuario, registro));
      }
      if (empresa.caso === 'parcial' && mes === 5) agenda(fecha(mes, 20), () => pagoParcialHistorico(empresa, mes, fecha(mes, 20), usuario, registro));
    }
  }
  const empresas = caso => casos.filter(e => e.caso === caso);
  const documento = (caso, mes, tipo, dia) => {
    for (const empresa of empresas(caso)) {
      agenda(dia, () => mora.emitirDocumento(empresa.id, fecha(mes, 1).slice(0, 7), tipo, usuario.id, {}, instante(dia)));
    }
  };
  documento('aviso', 7, 'aviso', desplazarFecha(hoy, -2));
  documento('cargo_pronto', 7, 'aviso', desplazarFecha(hoy, -9));
  documento('cargo', 7, 'aviso', desplazarFecha(hoy, -13));
  documento('cargo', 7, 'cargo', desplazarFecha(hoy, -2));
  documento('coactivo', 5, 'aviso', '2026-07-05');
  documento('coactivo', 5, 'cargo', '2026-07-16');
  documento('coactivo', 5, 'informe', '2026-08-05');
  documento('congelado', 2, 'aviso', '2026-08-01');
  documento('congelado', 2, 'cargo', '2026-08-12');
  documento('mixto', 1, 'aviso', '2026-03-05');
  documento('mixto', 1, 'cargo', '2026-03-16');
  documento('mixto', 1, 'informe', '2026-04-06');
  documento('mixto', 2, 'aviso', '2026-04-05');
  documento('mixto', 2, 'cargo', '2026-04-16');
  documento('mixto', 3, 'aviso', '2026-05-05');
  documento('mixto', 3, 'cargo', '2026-05-16');
  documento('mixto', 4, 'aviso', desplazarFecha(hoy, -5));
  for (const e of empresas('incumplido')) agenda('2026-10-08', () => suscribir(e, '2026-10-08', usuario));
  for (const e of empresas('convenio')) agenda('2026-11-07', () => suscribir(e, '2026-11-07', usuario));
  for (const e of empresas('congelado')) {
    let informeId;
    agenda('2026-09-02', async () => {
      const { documento: informe } = await mora.emitirDocumento(e.id, '2026-02', 'informe', usuario.id, {}, instante('2026-09-02'));
      informeId = informe.id;
    });
    agenda('2026-10-20', async () => {
      const prevista = await mora.previsualizarCongelamiento(e.id, '2026-10-10', informeId, instante('2026-10-20'));
      assert.deepEqual(prevista.periodos.map(p => p.periodo), ['2026-02']);
      await mora.congelar(e.id, { ...prevista, motivo: 'Resolución jurídica de ensayo', referencia: 'QA-JUR-2026' }, usuario.id,
        undefined, instante('2026-10-20'));
    });
  }

  const fuente = await ufv.consultarRango('2026-01-01', desplazarFecha(hoy, -1));
  let filas = [];
  for (let dia = '2026-01-01'; dia <= hoy; dia = desplazarFecha(dia, 1)) {
    for (const ejecutar of eventos.get(dia) || []) {
      try { await ejecutar(); }
      catch (error) { throw new Error(`Operación de ensayo del ${dia} falló: ${error.message}`, { cause: error }); }
    }
    filas = await mora.actualizarTodas(instante(dia));
    if (dia.endsWith('-01')) console.log('Procesado hasta ' + dia);
  }

  const resumen = { base: process.env.QA_MORA_DB, fechaCorte: hoy, empresasRepresentadas: padron.length, empresas: casos.length,
    ufvOficial: fuente.registros.length, planillas: await prisma.planillaSalarios.count(), declaraciones: await prisma.declaracionGestion.count(),
    comprobantes: await prisma.reciboGestion.count(), historicos: await prisma.corteMora.count(), historicosIncompletos: await prisma.corteMora.count({ where: { completo: false } }),
    liquidacionesPorPeriodo: await prisma.periodoCorteMora.count(), notasAviso: await prisma.notaAviso.count(),
    notasCobro: await prisma.notaCargo.count(), informesCoactivos: await prisma.informeCoactivo.count(),
    planesPago: await prisma.convenioPago.count(), congelamientos: await prisma.congelamientoMora.count(),
    obligacionesRegistradas: await prisma.matrizControlAportes.count(), periodosMora: filas.reduce((n, f) => n + f.cantidadMesesMora, 0),
    periodosPendientes: filas.reduce((n, f) => n + f.pendientes.length, 0), periodosRegularizados: filas.reduce((n, f) => n + f.pagados.length, 0), escenarios: [],
  };
  const porId = new Map(filas.map(e => [e.empresaId, e]));
  for (const e of casos) {
    const f = porId.get(e.id);
    resumen.escenarios.push({ caso: e.caso, empresaId: e.id, patronal: e.patronal, fechaIngreso: f && e.fechaAfiliacion.toISOString().slice(0, 10),
      mora: f.cantidadMesesMora, pendientes: f.pendientes.length, regularizados: f.pagados.length,
      etapas: f.etapas, principal: f.estadoPrincipal, convenios: f.convenios.map(c => c.estadoSeguimiento), importeCongelado: f.montoCongelado,
      periodos: f.detallePeriodos.map(p => ({ periodo: p.periodo, etapa: p.etapa, congelado: p.congelado, actuacion: p.actuacion, pagos: p.pagos })),
    });
  }
  await verificar(resumen);
  fs.writeFileSync(archivoResumen, JSON.stringify(resumen, null, 2));
  fs.writeFileSync(path.join(carpeta, 'acceso.txt'), `Entorno aislado de Mora 2026\nUsuario: mora.qa\nContraseña: ${process.env.QA_MORA_CLAVE}\n`, { mode: 0o600 });
  return resumen;
}

async function verificar(resumen) {
  const obtener = caso => resumen.escenarios.find(e => e.caso === caso);
  assert.equal(obtener('al_dia').mora + obtener('al_dia').pendientes, 0);
  assert.equal(obtener('un_pendiente').pendientes, 1);
  assert.equal(obtener('dos_pendientes').pendientes, 2);
  assert.equal(obtener('tres_impagos').mora, 1);
  assert.equal(obtener('cuatro_impagos').mora, 2);
  assert.equal(obtener('cinco_impagos').mora, 3);
  assert.deepEqual(obtener('saltos').periodos.map(p => p.periodo), ['2026-03', '2026-05']);
  assert(obtener('parcial').periodos.some(p => p.pagos > 0));
  assert(obtener('cargo_pronto').periodos.some(p => p.actuacion.estado === 'EN_PLAZO' && p.actuacion.tipo === 'cargo'));
  assert(obtener('coactivo').etapas.includes('PROCESO_COACTIVO'));
  assert(obtener('incumplido').convenios.includes('INCUMPLIDO'));
  assert(obtener('congelado').importeCongelado > 0 && obtener('congelado').periodos.some(p => !p.congelado));
  assert(obtener('mixto').etapas.length >= 4);
  const [control] = await prisma.$queryRaw`
    SELECT count(*) FILTER (WHERE c.total <> p.suma)::int AS "descuadres"
      FROM mora_cortes c JOIN LATERAL (SELECT coalesce(sum(total), 0) AS suma FROM mora_cortes_periodos WHERE "corteId" = c.id) p ON true`;
  assert.equal(control.descuadres, 0);
  const alDia = obtener('al_dia');
  const cortesAlDia = await mora.historial(alDia.empresaId, { rango: 'todo' });
  assert(cortesAlDia.length > 7 && cortesAlDia.every(c => c.total === 0 && c.cantidadPeriodos === 0));
  const afiliaciones = await require('../src/modules/empresas/empresas.service').listar();
  assert.equal(afiliaciones.length, resumen.empresas);
  assert(afiliaciones.every(e => e.mpr_fecha_afiliacion.startsWith('2026-')));
  const empresas = await prisma.empresa.findMany({ include: {
    planillasSalarios: { select: { periodoGestion: true, periodoMes: true, fechaPresentacion: true } },
    matrizAportes: { select: { periodoGestion: true, periodoMes: true, fechaPago: true } },
    declaracionesGestion: { select: { periodo: true, recibidoEn: true,
      decision: { select: { fecha: true, recibo: { select: { fecha: true } } } } } },
    notasAviso: { select: { fechaEmision: true, periodosDeudores: true } },
    notasCargo: { select: { fechaEmision: true, periodoMora: true, notaAviso: { select: { fechaVencimiento: true } } } },
    informesCoactivos: { select: { fechaEmision: true, notaCargo: { select: { fechaEmision: true } } } },
    conveniosPago: { select: { fechaSuscripcion: true } },
    congelamientosMora: { select: { fecha: true, registrado: true, total: true, informeCoactivo: { select: { fechaEmision: true } },
      periodos: { select: { periodo: true, periodoCorte: { select: { total: true } } } } } },
  } });
  const dia = fecha => fecha.toISOString().slice(0, 10);
  const { fechaIngresoMora, plazoNotaCargo } = require('../src/modules/cotizaciones/mora-periodos');
  for (const e of empresas) {
    const afiliacion = dia(e.fechaAfiliacion);
    const validarFecha = fecha => !fecha || dia(fecha) >= afiliacion && dia(fecha) <= resumen.fechaCorte;
    const validarPeriodo = periodo => periodo >= afiliacion.slice(0, 7) && periodo <= resumen.fechaCorte.slice(0, 7);
    assert([...e.planillasSalarios, ...e.matrizAportes].every(p =>
      validarPeriodo(fecha(p.periodoMes, 1).slice(0, 7)) && p.periodoGestion === 2026 && validarFecha(p.fechaPresentacion || p.fechaPago)));
    assert(e.declaracionesGestion.every(d => validarPeriodo(d.periodo) && validarFecha(d.recibidoEn) &&
      validarFecha(d.decision?.fecha) && validarFecha(d.decision?.recibo?.fecha)));
    assert(e.notasAviso.every(n => validarFecha(n.fechaEmision) && JSON.parse(n.periodosDeudores).every(periodo => {
      const [gestion, mes] = periodo.split('-').map(Number);
      return validarPeriodo(periodo) && dia(n.fechaEmision) >= fechaIngresoMora(gestion, mes);
    })));
    assert(e.notasCargo.every(n => validarFecha(n.fechaEmision) && validarPeriodo(n.periodoMora) && n.fechaEmision >= n.notaAviso.fechaVencimiento));
    assert(e.informesCoactivos.every(i => validarFecha(i.fechaEmision) && dia(i.fechaEmision) >= plazoNotaCargo(i.notaCargo.fechaEmision)));
    assert(e.conveniosPago.every(c => validarFecha(c.fechaSuscripcion)));
    assert(e.congelamientosMora.every(c => validarFecha(c.fecha) && validarFecha(c.registrado) &&
      c.fecha >= c.informeCoactivo.fechaEmision && c.fecha <= c.registrado &&
      c.periodos.every(p => validarPeriodo(p.periodo)) &&
      c.total.eq(c.periodos.reduce((total, p) => total.plus(p.periodoCorte.total), new Prisma.Decimal(0)))));
  }
  const regularizada = obtener('regularizada');
  assert.equal(regularizada.principal, null);
  assert((await mora.buscarHistorico(regularizada.patronal)).some(e => e.empresaId === regularizada.empresaId));
}

generar().then(r => console.log(JSON.stringify({ ...r, escenarios: r.escenarios.map(({ caso, mora, pendientes, etapas, convenios }) =>
  ({ caso, mora, pendientes, etapas, convenios })) })))
  .catch(e => { console.error(e.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
