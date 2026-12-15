const { createHash, randomUUID } = require('node:crypto');
const { Prisma } = require('.prisma/integra-app-client');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { CAMPOS, ETIQUETAS_CAMPOS, CAMPOS_SUBSANACION_SIGEP, CLAVES, validarArchivo, leerArchivoDetallado, generarExcel, normalizar } = require('./excel');
const { generarExcelSigep, aCentavos, deCentavos } = require('./sigep');
const { limitesPeriodo, consultarPadron } = require('./afiliaciones');
const { conciliar } = require('./conciliacion');

const selectFicha = {
  id: true, periodo: true, nombreArchivo: true, tamanoArchivo: true, version: true, estado: true,
  formato: true, metadatos: true, creadoEn: true, actualizadoEn: true, resultado: true, filas: true,
};
const selectListado = {
  id: true, periodo: true, nombreArchivo: true, version: true, estado: true, formato: true, actualizadoEn: true,
};
const alcance = (portal) => ({ empresaId: portal.empresaId, numeroPatronal: portal.numeroPatronal });
const actor = (portal) => `empleador-${portal.empresaId}`;
const conflicto = () => new ApiError(409, 'version_desactualizada', 'El borrador cambió. Actualice la vista y genere una hoja de subsanación nueva.');
const error = (mensaje) => new ApiError(422, 'subsanacion_invalida', mensaje);
const paginas = (total, pagina = 1, tamano = 50) => ({ total, pagina, tamano });

function paginaSolicitada(consulta) {
  const numero = Number(consulta.pagina);
  return Number.isSafeInteger(numero) && numero > 0 && numero <= 10000 ? numero : 1;
}

function datosParaInterfaz(borrador) {
  const { filas, resultado, ...ficha } = borrador;
  return { ...ficha, resumen: resultado.resumen, registrosArchivo: filas.filter(f => f.fila !== null).length };
}

async function buscar(db, portal, id, select = selectFicha) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
    throw new ApiError(404, 'borrador_no_encontrado', 'No se encontró el borrador.');
  }
  const borrador = await db.portalPlanillaValidacion.findFirst({ where: { id, ...alcance(portal) }, select });
  if (!borrador) throw new ApiError(404, 'borrador_no_encontrado', 'No se encontró el borrador.');
  return borrador;
}

async function listar(portal, consulta) {
  const pagina = paginaSolicitada(consulta);
  const where = alcance(portal);
  const [total, items] = await prisma.$transaction([
    prisma.portalPlanillaValidacion.count({ where }),
    prisma.portalPlanillaValidacion.findMany({
      where, select: selectListado, orderBy: [{ actualizadoEn: 'desc' }, { id: 'desc' }], take: 50, skip: (pagina - 1) * 50,
    }),
  ]);
  return { items, ...paginas(total, pagina) };
}

async function evaluar(db, portal, periodo, filas, metadatos = null) {
  return conciliar(filas, await consultarPadron(db, portal, periodo), metadatos);
}

function evidencia(resultado) {
  return { estado: resultado.estado, resumen: resultado.resumen, observaciones: resultado.pendientes };
}

function recalcularFilaSigep(datos) {
  const num = v => {
    const n = Number(String(v ?? 0).replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  };
  const hb = num(datos.haberBasico);
  const bAnt = num(datos.bonoAntiguedad);
  const oIng = num(datos.otrosIngresos ?? datos.otrosBonos);
  const rcIva = num(datos.rcIva);
  const afp = num(datos.afp);
  const oDesc = num(datos.otrosDescuentos);
  const totalIng = deCentavos(aCentavos(hb) + aCentavos(bAnt) + aCentavos(oIng));
  const totalDesc = deCentavos(aCentavos(rcIva) + aCentavos(afp) + aCentavos(oDesc));
  const liquido = deCentavos(aCentavos(totalIng) - aCentavos(totalDesc));
  return {
    ...datos,
    formato: 'SIGEP',
    otrosIngresos: oIng,
    otrosBonos: oIng,
    totalIngresos: totalIng,
    totalDescuentos: totalDesc,
    liquidoPagable: liquido,
    erroresAritmeticos: liquido < 0
      ? [{ campo: 'liquidoPagable', detalle: `Líquido Pagable negativo (${liquido.toFixed(2)}): los descuentos superan los ingresos.` }]
      : [],
  };
}

function recalcularTotalesSigep(filas, metadatos) {
  if (!metadatos || metadatos.formato !== 'SIGEP') return metadatos;
  const activas = filas.filter(f => !f.retirada && !f.invalidas?.length);
  const campos = ['haberBasico', 'bonoAntiguedad', 'otrosIngresos', 'totalIngresos', 'rcIva', 'afp', 'otrosDescuentos', 'totalDescuentos', 'liquidoPagable'];
  const totalesCalculados = {};
  for (const c of campos) {
    totalesCalculados[c] = deCentavos(activas.reduce((acc, f) => acc + (aCentavos(f.datos?.[c] ?? 0) || 0), 0));
  }
  return {
    ...metadatos,
    totalesCalculados,
    totalFuncionariosCalculado: filas.filter(f => !f.retirada).length,
  };
}

async function crear(portal, periodo, archivo, nombreOriginal) {
  limitesPeriodo(periodo);
  validarArchivo(archivo);
  const hashArchivo = createHash('sha256').update(archivo.buffer).digest('hex');
  const where = { ...alcance(portal), periodo, hashArchivo };
  const existente = () => prisma.portalPlanillaValidacion.findFirst({ where, select: selectFicha });
  const previo = await existente();
  if (previo) return actualizar(portal, previo.id, previo.version, 'REVALIDACION', () => []);
  const { formato, filas, metadatos } = await leerArchivoDetallado(archivo, { periodo });
  const nombreArchivo = String(nombreOriginal || archivo.originalname).replace(/[\p{C}/\\]/gu, '').slice(0, 200) || 'planilla.xlsx';
  try {
    return await prisma.$transaction(async db => {
      const resultado = await evaluar(db, portal, periodo, filas, metadatos);
      const borrador = await db.portalPlanillaValidacion.create({
        data: {
          ...where, nombreArchivo, tamanoArchivo: archivo.buffer.length, archivoOriginal: archivo.buffer,
          formato, ...(metadatos && { metadatos }), filas, resultado, estado: resultado.estado,
          eventos: { create: { actor: actor(portal), accion: 'CARGA_INICIAL', version: 1,
            detalle: { hashArchivo, formato, estados: ['BORRADOR', 'EN_VALIDACION', resultado.estado], ...evidencia(resultado) } } },
        },
        select: selectFicha,
      });
      return datosParaInterfaz(borrador);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 12000 });
  } catch (err) {
    if (err.code === 'P2002') {
      const repetido = await existente();
      if (repetido) return datosParaInterfaz(repetido);
    }
    throw err;
  }
}

function hojaSubsanacion(borrador) {
  const { resultado } = borrador;
  const esSigep = borrador.formato === 'SIGEP';
  const camposEtiquetas = esSigep ? CAMPOS_SUBSANACION_SIGEP : CAMPOS;
  const porId = new Map(resultado.pendientes.map(obs => [obs.id, obs]));
  const subsanables = Object.values(resultado.subsanables).filter(fila => fila.campos.length);
  subsanables.sort((a, b) => Number(a.omitida) - Number(b.omitida)
    || (a.hoja || '').localeCompare(b.hoja || '', 'es')
    || (a.fila ?? 0) - (b.fila ?? 0)
    || a.id.localeCompare(b.id));
  return subsanables.map(fila => ({
    borrador: borrador.id, version: borrador.version, periodo: borrador.periodo, id: fila.id,
    observaciones: fila.observaciones.join(' | '), hoja: fila.hoja, fila: fila.fila,
    errores: fila.observaciones.map(id => porId.get(id)?.detalle || '').join(' | ').slice(0, 2400),
    acciones: [...new Set(fila.observaciones.map(id => porId.get(id)?.accion || ''))].join(' | ').slice(0, 2400),
    editables: fila.campos.map(c => camposEtiquetas[c] || ETIQUETAS_CAMPOS[c] || c).join(' | '),
    ...fila.datos,
  }));
}

async function descargar(portal, id) {
  const borrador = await buscar(prisma, portal, id);
  const registros = hojaSubsanacion(borrador);
  if (!registros.length) throw error('El borrador no tiene registros subsanables por Excel.');
  const buffer = await generarExcel(registros, { formato: borrador.formato });
  await prisma.portalPlanillaValidacionEvento.create({ data: {
    borradorId: borrador.id, actor: actor(portal), accion: 'DESCARGA_SUBSANACION', version: borrador.version,
    detalle: { registros: registros.length },
  } });
  return buffer;
}

function validarEdicion(edicion, resultado) {
  const autorizada = resultado.subsanables[edicion.id];
  if (!autorizada || !Object.hasOwn(resultado.subsanables, edicion.id)) throw error('El registro no corresponde a una observación pendiente del borrador.');
  const datos = edicion.datos ?? {};
  if (typeof datos !== 'object' || Array.isArray(datos)) throw error('Los datos de corrección no son válidos.');
  for (const [campo, valor] of Object.entries(datos)) {
    if (!autorizada.campos.includes(campo) || (valor !== null && typeof valor !== 'string' && typeof valor !== 'number')
      || (typeof valor === 'string' && valor.length > 2400) || (typeof valor === 'number' && !Number.isFinite(valor))) {
      throw error('La corrección contiene un campo no autorizado o un valor inválido.');
    }
  }
  if (edicion.retirar && (autorizada.omitida || edicion.id === 'planilla' || Object.keys(datos).length)) throw error('Solo puede retirar una fila declarada sin enviar más cambios en esa operación.');
  if (!edicion.retirar && !Object.keys(datos).length) throw error('Ingrese al menos un cambio.');
  return autorizada;
}

function leerCorrecciones(borrador, filasExcel) {
  const base = new Map(hojaSubsanacion(borrador).map(f => [f.id, f]));
  const ids = new Set();
  const ediciones = [];
  for (const fila of filasExcel) {
    const entrada = fila.datos;
    if (entrada.borrador !== borrador.id || entrada.periodo !== borrador.periodo) {
      throw error('El Excel no corresponde a esta empresa, período o borrador.');
    }
    if (String(entrada.version) !== String(borrador.version)) throw conflicto();
    const original = base.get(entrada.id);
    if (!original || ids.has(entrada.id) || fila.invalidas.length) throw error(`Registro no autorizado, repetido o con valores no admitidos en la fila ${fila.fila}.`);
    ids.add(entrada.id);
    for (const meta of ['observaciones', 'hoja', 'fila', 'errores', 'acciones', 'editables']) {
      if (String(entrada[meta] ?? '') !== String(original[meta] ?? '')) throw error(`Se modificaron los metadatos protegidos de la fila ${fila.fila}.`);
    }
    const clavesComparar = borrador.formato === 'SIGEP' ? Object.keys(CAMPOS_SUBSANACION_SIGEP) : CLAVES;
    const datos = Object.fromEntries(clavesComparar.filter(c => (entrada[c] ?? '') !== (original[c] ?? '')).map(c => [c, entrada[c]]));
    if (Object.keys(datos).length) ediciones.push({ id: entrada.id, datos });
  }
  if (!ediciones.length) throw error('El Excel no contiene correcciones.');
  return ediciones;
}

async function actualizar(portal, id, version, accion, preparar) {
  if (!Number.isSafeInteger(version) || version < 1) throw conflicto();
  try {
    return await prisma.$transaction(async db => {
      const borrador = await buscar(db, portal, id);
      if (borrador.version !== version) throw conflicto();
      // Vuelve a verificar el padrón antes de autorizar omisiones o campos de corrección.
      const padron = await consultarPadron(db, portal, borrador.periodo);
      const vigente = conciliar(borrador.filas, padron, borrador.metadatos);
      const ediciones = preparar(borrador);
      const filas = new Map(borrador.filas.map(f => [f.id, f]));
      const cambios = [];
      for (const edicion of ediciones) {
        validarEdicion(edicion, borrador.resultado);
        const autorizada = validarEdicion(edicion, vigente);
        const anterior = filas.get(edicion.id);
        const datos = Object.fromEntries(Object.entries(edicion.datos ?? {}).map(([c, v]) => [c, typeof v === 'string' ? v.trim() : v]));
        let combinados = anterior ? { ...anterior.datos, ...datos } : { ...autorizada.datos, ...datos };
        if (borrador.formato === 'SIGEP' || combinados.formato === 'SIGEP') {
          combinados = recalcularFilaSigep(combinados);
        }
        const fila = anterior
          ? { ...anterior, datos: combinados, invalidas: anterior.invalidas.filter(c => !Object.hasOwn(datos, c)) }
          : { id: randomUUID(), hoja: null, fila: null, origenPadron: true, celdas: {}, datos: combinados, invalidas: [] };
        filas.set(fila.id, { ...fila, subsanada: true, retirada: !!edicion.retirar });
        cambios.push({ id: fila.id, registroObservado: edicion.id, retirado: !!edicion.retirar, campos: Object.keys(datos), antes: anterior ?? null, despues: filas.get(fila.id) });
      }
      const todas = [...filas.values()];
      const metadatosActualizados = recalcularTotalesSigep(todas, borrador.metadatos);
      const resultado = conciliar(todas, padron, metadatosActualizados);
      const guardado = await db.portalPlanillaValidacion.updateMany({
        where: { id, version, ...alcance(portal) },
        data: {
          filas: todas,
          resultado,
          ...(metadatosActualizados && { metadatos: metadatosActualizados }),
          estado: resultado.estado,
          version: { increment: 1 },
          actualizadoEn: new Date(),
        },
      });
      if (!guardado.count) throw conflicto();
      const nuevas = new Set(resultado.pendientes.map(o => o.id));
      await db.portalPlanillaValidacionEvento.create({ data: {
        borradorId: id, actor: actor(portal), accion, version: version + 1,
        detalle: {
          cambios, resueltas: borrador.resultado.pendientes.filter(o => !nuevas.has(o.id)).map(o => o.id),
          estados: [borrador.estado, ...(ediciones.length ? ['EN_SUBSANACION'] : []), 'EN_VALIDACION', resultado.estado],
          ...evidencia(resultado),
        },
      } });
      return datosParaInterfaz(await buscar(db, portal, id));
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 12000 });
  } catch (err) {
    if (err.code === 'P2034') throw conflicto();
    throw err;
  }
}

async function resultados(portal, id, consulta) {
  const borrador = await buscar(prisma, portal, id);
  const { resultado } = borrador;
  const pagina = paginaSolicitada(consulta);
  const inicio = (pagina - 1) * 50;
  if (consulta.vista === 'historial') {
    const where = { borradorId: id };
    const [total, eventos] = await prisma.$transaction([
      prisma.portalPlanillaValidacionEvento.count({ where }),
      prisma.portalPlanillaValidacionEvento.findMany({ where, orderBy: { id: 'desc' }, skip: inicio, take: 50 }),
    ]);
    const items = eventos.map(e => ({
      id: e.id.toString(), actor: e.actor, accion: e.accion, version: e.version, creadoEn: e.creadoEn,
      cambios: e.detalle.cambios?.map(c => ({ id: c.id, retirado: c.retirado, campos: c.campos.map(k => ETIQUETAS_CAMPOS[k] || CAMPOS[k] || k) })) ?? [],
      resueltas: e.detalle.resueltas?.length ?? 0, estados: e.detalle.estados ?? [], registros: e.detalle.registros ?? null,
    }));
    return { items, ...paginas(total, pagina) };
  }
  const busqueda = normalizar(String(consulta.buscar ?? '').slice(0, 150));
  const validas = new Set(resultado.validadas);
  const declaradas = new Set(borrador.filas.filter(f => !f.retirada).map(f => f.id));
  const registros = consulta.vista === 'validadas'
    ? borrador.filas.filter(f => consulta.filtro === 'declaradas' ? !f.retirada
      : validas.has(f.id) && (consulta.filtro !== 'subsanadas' || f.subsanada))
      .map(f => ({ id: f.id, datos: f.datos, fila: f.fila, hoja: f.hoja, subsanada: !!f.subsanada, validada: validas.has(f.id) }))
    : resultado.pendientes.filter(o => !consulta.filtro || o.codigo === consulta.filtro
      || (consulta.filtro === 'incorrectas' && declaradas.has(o.registroId)));
  const filtrados = registros.filter(r => !busqueda || normalizar(r.datos
    ? [r.datos.numeroDocumento, r.datos.nombreCompleto, r.datos.nombres, r.datos.primerApellido, r.datos.segundoApellido, r.datos.cargo, r.datos.itemBaja].join(' ')
    : [r.documento, r.nombre, r.codigo, r.celda, r.detalle].join(' ')).includes(busqueda));
  if (consulta.orden === 'desc') filtrados.reverse();
  const items = filtrados.slice(inicio, inicio + 50).map(r => ({
    ...r, camposEditables: resultado.subsanables[r.registroId]?.campos ?? [],
  }));
  return { items, ...paginas(filtrados.length, pagina) };
}

async function plantillaPublica(portal, periodoSolicitado = null) {
  const periodoValido = /^\d{4}-(0[1-9]|1[0-2])$/.test(periodoSolicitado || '') ? periodoSolicitado : new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date()).slice(0, 7);
  limitesPeriodo(periodoValido);
  const [empresa, padron] = await Promise.all([
    prisma.empresa.findUnique({ where: { id: portal.empresaId }, select: { razonSocial: true, nit: true } }),
    consultarPadron(prisma, portal, periodoValido).catch(() => []),
  ]);
  const filasPadron = padron
    .filter(a => a.verificada && a.identidad?.numeroDocumento)
    .map((a, idx) => ({
      nombreCompleto: [a.identidad.primerApellido, a.identidad.segundoApellido, a.identidad.nombres].filter(Boolean).join(' '),
      documentoOriginal: [a.identidad.numeroDocumento, a.identidad.complemento].filter(Boolean).join('-'),
      nac: a.identidad.nacionalidad || 'BO',
      fechaNacimiento: a.identidad.fechaNacimiento ? new Date(a.identidad.fechaNacimiento).toISOString().slice(0, 10).split('-').reverse().join('/') : '',
      itemBaja: String(idx + 1),
      diasPagados: 30,
      cuentaBancariaEnmascarada: '',
      cargo: a.cargo || 'SERVIDOR PUBLICO',
      haberBasico: 0,
      bonoAntiguedad: 0,
      otrosIngresos: 0,
      rcIva: 0,
      afp: 0,
      otrosDescuentos: 0,
    }));
  return generarExcelSigep({
    empresa: { razonSocial: empresa?.razonSocial, numeroPatronal: portal.numeroPatronal, nit: empresa?.nit },
    periodo: periodoValido,
    filas: filasPadron,
    modo: 'PLANTILLA',
  });
}

async function exportarConvalidada(portal, id) {
  const [borrador, empresa] = await Promise.all([
    buscar(prisma, portal, id),
    prisma.empresa.findUnique({ where: { id: portal.empresaId }, select: { razonSocial: true, nit: true } }),
  ]);
  if (borrador.formato !== 'SIGEP') {
    throw error('Este borrador corresponde al formato estándar y no cuenta con exportación SIGEP.');
  }
  return generarExcelSigep({
    empresa: { razonSocial: empresa?.razonSocial, numeroPatronal: portal.numeroPatronal, nit: empresa?.nit },
    periodo: borrador.periodo,
    filas: borrador.filas.filter(f => !f.retirada),
    metadatos: borrador.metadatos || {},
    modo: 'CONVALIDADA',
  });
}

module.exports = {
  listar, crear, descargar, resultados, plantillaPublica, exportarConvalidada,
  obtener: async (portal, id) => datosParaInterfaz(await buscar(prisma, portal, id)),
  registro: async (portal, id, registroId) => {
    const { resultado } = await buscar(prisma, portal, id);
    if (!Object.hasOwn(resultado.subsanables, registroId)) throw error('El registro no tiene observaciones pendientes.');
    return resultado.subsanables[registroId];
  },
  corregir: (portal, id, version, edicion) => actualizar(portal, id, version,
    edicion.retirar ? 'RETIRO_REGISTRO' : 'CORRECCION_INDIVIDUAL', () => [edicion]),
  subsanar: async (portal, id, version, archivo) => {
    const b = await buscar(prisma, portal, id, { id: true, formato: true });
    const res = await leerArchivoDetallado(archivo, { subsanacion: true, formato: b.formato });
    return actualizar(portal, id, version, 'SUBSANACION_EXCEL', borrador => leerCorrecciones(borrador, res.filas));
  },
  validar: (portal, id, version) => actualizar(portal, id, version, 'REVALIDACION', () => []),
};
