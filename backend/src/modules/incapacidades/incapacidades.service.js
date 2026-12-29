const prisma = require('../../config/prisma-client');
const ExcelJS = require('exceljs');
const ApiError = require('../../utils/api-error');
const { TRANSICIONES, soloFecha, diasInclusive, accionesPosibles } = require('../../utils/incapacidad');

const clinico = ['admin', 'medico', 'enfermeria', 'asuss'];
const tramite = [...clinico, 'recepcionista'];
const codigosCertificado = ['RIESGO_PROFESIONAL', 'MATERNIDAD', 'ENFERMEDAD_COMUN', 'RIESGO_EXTRAORDINARIO'];
const actor = (req) => ({ id: req?.usuario?.id ?? null, rol: req?.usuario?.rolCodigo ?? null, nombre: req?.usuario?.nombre ?? 'Usuario del sistema', ip: req?.ip ?? null });
const id = (v, campo = 'El identificador') => { const n = Number(v); if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, 'datos_invalidos', `${campo} no es válido`); return n; };

const include = {
  persona: { select: { id: true, nombres: true, primerApellido: true, segundoApellido: true, numeroDocumento: true, matricula: true } },
  empresa: { select: { id: true, razonSocial: true, nit: true, numeroPatronal: true } },
  medico: { select: { id: true, nombre: true, apellidoPaterno: true, apellidoMaterno: true, registroProfesional: true } },
  tipoContingencia: true, diagnostico: true, altaMedica: true,
  calculos: { where: { reemplazadoPorId: null }, orderBy: { id: 'desc' }, take: 1 },
  observaciones: { orderBy: { id: 'desc' } },
};
function nombre(p) { return p ? `${[p.primerApellido, p.segundoApellido].filter(Boolean).join(' ')}, ${p.nombres}` : null; }
function mapear(c, restringido = false) {
  const salida = {
    id: c.id, numeroCertificado: c.numeroCertificado, numeroFormulario: c.numeroFormulario,
    personaId: c.personaId, asegurado: c.persona ? { id: c.persona.id, nombreCompleto: nombre(c.persona), nombres: c.persona.nombres, apellidoPaterno: c.persona.primerApellido, apellidoMaterno: c.persona.segundoApellido, documento: c.persona.numeroDocumento, matricula: c.persona.matricula } : null,
    tipoBaja: c.tipoBaja, etapaMaternidad: c.etapaMaternidad,
    empresa: c.empresa, medico: c.medico, contingencia: c.tipoContingencia,
    fechaEmision: c.fechaEmision, fechaInicio: c.fechaInicio, fechaFin: c.fechaFin, cantidadDias: c.cantidadDias,
    fechaPresentacionVigencia: c.fechaPresentacionVigencia, fechaPresentacionEmpleador: c.fechaPresentacionEmpleador,
    estado: c.estado, observacion: c.observacion, accionesPosibles: accionesPosibles(c.estado),
    altaMedica: c.altaMedica, calculoVigente: c.calculos?.[0] ?? null,
  };
  if (!restringido) { salida.diagnostico = c.diagnostico; salida.diagnosticoTexto = c.diagnosticoTexto; salida.observaciones = c.observaciones; }
  return salida;
}

async function catalogo(soloContingencias = false) {
  if (soloContingencias) return { contingencias: await prisma.tipoContingencia.findMany({
    where: { activo: true, codigo: { in: codigosCertificado } }, select: { id: true, nombre: true, codigo: true }, orderBy: { orden: 'asc' },
  }) };
  const [contingencias, medicos, empresas] = await Promise.all([
    prisma.tipoContingencia.findMany({ where: { activo: true, codigo: { in: codigosCertificado } }, orderBy: { orden: 'asc' } }),
    prisma.medico.findMany({ where: { estado: 'activo' }, select: { id: true, nombre: true, apellidoPaterno: true, apellidoMaterno: true, registroProfesional: true } }),
    prisma.empresa.findMany({ where: { estado: 'alta' }, select: { id: true, razonSocial: true, nit: true } }),
  ]);
  return { contingencias, medicos, empresas };
}

const sinTildes = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Busca en el catálogo CIE-10 por código (con o sin punto) o por nombre, sin importar tildes ni mayúsculas. */
async function buscarDiagnosticos(q, take) {
  const palabras = sinTildes(q).split(/\s+/);
  const catalogo = await prisma.diagnostico.findMany({ where: { activo: true }, orderBy: [{ codigoCie10: 'asc' }, { id: 'asc' }],
    select: { id: true, codigoCie10: true, nombre: true } });
  const unicos = [...new Map(catalogo.map(d => [d.codigoCie10, d]).reverse()).values()].reverse();
  const textos = new Map(unicos.map(d => [d, sinTildes(`${d.codigoCie10} ${d.codigoCie10.replace('.', '')} ${d.nombre}`)]));
  // Primero el código, luego las palabras que empiezan con lo escrito y al final las que solo lo contienen.
  const cercania = (texto) => (texto.startsWith(palabras[0]) ? 2 : palabras.every(p => ` ${texto.replace(/[^a-z0-9.]+/g, ' ')}`.includes(` ${p}`)) ? 1 : 0);
  return unicos.filter(d => palabras.every(p => textos.get(d).includes(p)))
    .sort((x, y) => cercania(textos.get(y)) - cercania(textos.get(x)))
    .slice(0, take).map(d => ({ id: d.id, nombre: d.nombre, detalle: d.codigoCie10 }));
}
/** El texto guardado sale del catálogo cuando se eligió un código; si no, es lo que escribió la persona. */
async function resolverDiagnostico(datos) {
  if (!datos.diagnosticoId) return { diagnosticoId: null, diagnosticoTexto: String(datos.diagnosticoTexto ?? '').trim() || null };
  const d = await prisma.diagnostico.findUnique({ where: { id: id(datos.diagnosticoId, 'El diagnóstico') } });
  if (!d?.activo) throw new ApiError(400, 'diagnostico_invalido', 'Seleccione un diagnóstico de la lista CIE-10');
  return { diagnosticoId: d.id, diagnosticoTexto: `${d.codigoCie10} · ${d.nombre}` };
}

async function buscarOpciones(tipo, valor) {
  if (!['empresa', 'medico', 'asegurado', 'diagnostico'].includes(tipo)) throw new ApiError(400, 'tipo_invalido', 'Selector desconocido');
  const q = typeof valor === 'string' ? valor.trim().slice(0, 100) : '';
  if (q.length < 2) return [];
  const take = 8;
  if (tipo === 'diagnostico') return buscarDiagnosticos(q, take);
  if (tipo === 'asegurado') {
    const personas = await require('../personas/personas.service').listar({ q, limit: take }, true);
    return personas.map(p => ({ id: p.id, nombre: nombre(p), detalle: [
      [p.numeroDocumento, p.complemento].filter(Boolean).join('-'), p.matricula || p.padronLegado?.matriculaLegada,
    ].filter(Boolean).join(' · ') }));
  }
  const campos = tipo === 'empresa' ? ['razonSocial', 'nit', 'numeroPatronal']
    : ['nombre', 'apellidoPaterno', 'apellidoMaterno', 'registroProfesional'];
  const AND = q.split(/\s+/).map(contains => ({
    OR: campos.map(campo => ({ [campo]: { contains, mode: 'insensitive' } })),
  }));
  if (tipo === 'empresa') {
    const empresas = await prisma.empresa.findMany({ where: { estado: 'alta', AND }, take,
      orderBy: [{ razonSocial: 'asc' }, { id: 'asc' }], select: { id: true, razonSocial: true, nit: true } });
    return empresas.map(e => ({ id: e.id, nombre: e.razonSocial, detalle: e.nit }));
  }
  const medicos = await prisma.medico.findMany({ where: { estado: 'activo', AND }, take,
    orderBy: [{ apellidoPaterno: 'asc' }, { nombre: 'asc' }, { id: 'asc' }], select: include.medico.select });
  return medicos.map(m => ({ id: m.id, nombre: [m.nombre,m.apellidoPaterno,m.apellidoMaterno].filter(Boolean).join(' '),
    detalle: m.registroProfesional }));
}

async function empresaRegistrada(personaId, db = prisma) {
  const afiliaciones = { where: { empleadorId: { not: null }, fechaFin: null, estado: 'ACTIVA' },
    orderBy: [{ fechaInicio: 'desc' }, { id: 'desc' }], take: 1,
    select: { empleador: { select: { id: true, razonSocial: true } } } };
  const ficha = { afiliaciones, padronLegado: { select: { datos: true } } };
  const persona = await db.persona.findUnique({ where: { id: id(personaId) }, select: {
    ...ficha, relacionComoBeneficiario: { where: { estado: 'VALIDADA', fechaFin: null }, orderBy: [{ fechaInicio: 'desc' }, { id: 'desc' }], take: 1,
      select: { titular: { select: ficha }, estado: true, fechaFin: true } },
  } });
  if (!persona) throw new ApiError(404, 'persona_no_encontrada', 'Asegurado no encontrado');
  const propia = persona.afiliaciones[0]?.empleador;
  if (propia) return { ...propia, origen: 'Afiliación del asegurado' };
  const vinculo = persona.relacionComoBeneficiario[0];
  const vigente = vinculo?.estado === 'VALIDADA' && !vinculo.fechaFin;
  const titular = vinculo?.titular;
  if (vigente && titular?.afiliaciones[0]?.empleador) return { ...titular.afiliaciones[0].empleador, origen: 'Afiliación del titular' };
  for (const [registro, origen] of [[persona, 'Padrón histórico del asegurado'], [titular, 'Padrón histórico del titular']]) {
    const valor = String(registro?.padronLegado?.datos?.codempr ?? '').trim();
    if (!valor) continue;
    const matches = await db.empresa.findMany({ where: { OR: [{ numeroPatronal: valor }, { nit: valor },
      { razonSocial: { equals: valor, mode: 'insensitive' } }] }, select: { id: true, razonSocial: true }, take: 2 });
    return matches.length === 1 ? { ...matches[0], origen } : { id: null, razonSocial: valor, origen };
  }
  return null;
}

async function kardex(personaId) {
  return prisma.certificadoIncapacidad.findMany({
    where: { personaId: id(personaId) }, orderBy: [{ fechaInicio: 'desc' }, { id: 'desc' }],
    select: { numeroCertificado: true, fechaInicio: true, fechaFin: true, cantidadDias: true, estado: true,
      tipoBaja: true, etapaMaternidad: true, tipoContingencia: { select: { nombre:true } } },
  });
}
async function listar(filtro = {}) {
  const where = {};
  if (filtro.estado) where.estado = String(filtro.estado);
  if (filtro.personaId) where.personaId = id(filtro.personaId, 'La persona');
  if (filtro.empresaId) where.empresaId = id(filtro.empresaId, 'La empresa');
  const solicitaPeriodo = filtro.gestion !== undefined || filtro.mes !== undefined;
  if (solicitaPeriodo) {
    const gestion = Number(filtro.gestion), mes = Number(filtro.mes);
    if (!/^\d{4}$/.test(String(filtro.gestion ?? '')) || !Number.isInteger(gestion) || gestion < 1900 || gestion > 2100 ||
        !Number.isInteger(mes) || mes < 1 || mes > 12) {
      throw new ApiError(400, 'periodo_invalido', 'Seleccione una gestión y un mes válidos');
    }
    where.fechaEmision = { gte: new Date(Date.UTC(gestion, mes - 1, 1)), lt: new Date(Date.UTC(gestion, mes, 1)) };
  }
  const filas = await prisma.certificadoIncapacidad.findMany({
    where, include, orderBy: { id: 'desc' }, ...(solicitaPeriodo ? {} : { take: 200 }),
  });
  // Regional propietaria de cada certificado, para el encabezado impreso.
  const sedes = [...new Set(filas.map(f => f.sedeId).filter(Boolean))];
  const regionales = new Map((sedes.length ? await prisma.establecimiento.findMany({
    where: { id: { in: sedes } }, select: { id: true, nombre: true },
  }) : []).map(e => [e.id, e.nombre]));
  return filas.map(mapear).map((c, i) => ({ ...c, regional: regionales.get(filas[i].sedeId) ?? null }));
}
async function obtener(certificadoId, restringido = false) {
  const fila = await prisma.certificadoIncapacidad.findUnique({ where: { id: id(certificadoId) }, include });
  if (!fila) throw new ApiError(404, 'incapacidad_no_encontrada', 'No se encontró el certificado de incapacidad');
  return mapear(fila, restringido);
}
async function crear(datos, req) {
  if (!clinico.includes(actor(req).rol)) throw new ApiError(403, 'no_autorizado', 'No tiene permiso clínico para emitir incapacidades');
  const personaId = id(datos.personaId, 'La persona'); const medicoId = id(datos.medicoId, 'El médico'); const tipoContingenciaId = id(datos.tipoContingenciaId, 'La contingencia');
  const inicio = soloFecha(datos.fechaInicio); const fin = soloFecha(datos.fechaFin); const dias = diasInclusive(inicio, fin);
  if (!dias) throw new ApiError(400, 'periodo_invalido', 'La fecha final debe ser igual o posterior a la fecha inicial');
  const [persona, medico, contingencia] = await Promise.all([prisma.persona.findUnique({ where: { id: personaId } }), prisma.medico.findUnique({ where: { id: medicoId } }), prisma.tipoContingencia.findUnique({ where: { id: tipoContingenciaId } })]);
  if (!persona || !medico || !contingencia?.activo || !codigosCertificado.includes(contingencia.codigo)) throw new ApiError(400, 'datos_invalidos', 'Persona, médico o contingencia no válidos');
  if (!['PRIMERA','CONTINUA'].includes(datos.tipoBaja)) throw new ApiError(400,'tipo_invalido','Seleccione el tipo de baja');
  const maternidad = contingencia.codigo === 'MATERNIDAD';
  if (maternidad && !['PRENATAL','POSNATAL'].includes(datos.etapaMaternidad)) throw new ApiError(400,'etapa_invalida','Seleccione prenatal o posnatal');
  const empresaId = (await empresaRegistrada(personaId))?.id ?? null;
  const diagnostico = await resolverDiagnostico(datos);
  const fechaEmision = datos.fechaEmision ? new Date(datos.fechaEmision) : new Date();
  const creado = await prisma.$transaction(async (tx) => {
    const certificado = await tx.certificadoIncapacidad.create({ data: {
      personaId, medicoId, empresaId, tipoContingenciaId, tipoBaja: datos.tipoBaja, etapaMaternidad: maternidad ? datos.etapaMaternidad : null,
      ...diagnostico,
      fechaEmision, fechaInicio: inicio, fechaFin: fin, cantidadDias: dias,
      fechaPresentacionVigencia: datos.fechaPresentacionVigencia ? new Date(datos.fechaPresentacionVigencia) : null,
      observacion: datos.observacion?.trim() || null, usuarioRegistro: actor(req).id,
    }, include });
    await tx.transicionIncapacidad.create({ data: { certificadoId: certificado.id, accion: 'crear', estadoNuevo: 'BORRADOR', usuarioId: actor(req).id, usuario: actor(req).nombre, rol: actor(req).rol, ip: actor(req).ip } });
    return certificado;
  });
  return mapear(creado);
}
async function transicionar(certificadoId, accion, datos, req) {
  if (!tramite.includes(actor(req).rol)) throw new ApiError(403, 'no_autorizado', 'No tiene permiso para gestionar incapacidades');
  const regla = TRANSICIONES[accion]; if (!regla) throw new ApiError(404, 'accion_no_encontrada', 'La acción solicitada no existe');
  if (regla.roles && !regla.roles.includes(actor(req).rol)) throw new ApiError(403, 'no_autorizado', 'Su rol no puede realizar esta acción');
  const resultado = await prisma.$transaction(async (tx) => {
    const actual = await tx.certificadoIncapacidad.findUnique({ where: { id: id(certificadoId) } });
    if (!actual) throw new ApiError(404, 'incapacidad_no_encontrada', 'No se encontró el certificado de incapacidad');
    if (!regla.desde.includes(actual.estado)) throw new ApiError(409, 'transicion_invalida', `No se puede ${accion} un certificado en estado ${actual.estado}`);
    const motivo = String(datos.observacion ?? '').trim(); if (regla.motivo && !motivo) throw new ApiError(400, 'observacion_requerida', 'Debe registrar el motivo de esta acción');
    const actualizado = await tx.certificadoIncapacidad.update({ where: { id: actual.id }, data: { estado: regla.hasta, ...(accion === 'comunicar' ? { fechaPresentacionEmpleador: new Date() } : {}) }, include });
    await tx.transicionIncapacidad.create({ data: { certificadoId: actual.id, accion, estadoAnterior: actual.estado, estadoNuevo: regla.hasta, usuarioId: actor(req).id, usuario: actor(req).nombre, rol: actor(req).rol, ip: actor(req).ip, observacion: motivo || null } });
    if (accion === 'observar') await tx.observacionIncapacidad.create({ data: { certificadoId: actual.id, tipo: 'OBSERVACION', descripcion: motivo, usuario: actor(req).nombre, usuarioId: actor(req).id } });
    return actualizado;
  });
  return mapear(resultado);
}
async function calcularSubsidio(certificadoId, req) {
  if (!['admin', 'asuss'].includes(actor(req).rol)) throw new ApiError(403, 'no_autorizado', 'El cálculo de subsidio requiere autorización administrativa');
  const certificado = await prisma.certificadoIncapacidad.findUnique({ where: { id: id(certificadoId) }, include: { empresa: true } });
  if (!certificado) throw new ApiError(404, 'incapacidad_no_encontrada', 'No se encontró el certificado de incapacidad');
  const regla = await prisma.reglaSubsidio.findFirst({ where: { tipoContingenciaId: certificado.tipoContingenciaId, activa: true, vigenteDesde: { lte: certificado.fechaInicio }, OR: [{ vigenteHasta: null }, { vigenteHasta: { gte: certificado.fechaInicio } }] }, orderBy: { vigenteDesde: 'desc' } });
  if (!regla) throw new ApiError(409, 'regla_no_configurada', 'No existe una regla de subsidio vigente para esta contingencia');
  const afiliacion = await prisma.afiliacion.findFirst({ where: { personaId: certificado.personaId, estado: 'ACTIVA' }, orderBy: { fechaInicio: 'desc' } });
  const salario = Number(afiliacion?.totalGanado ?? 0); if (salario <= 0) throw new ApiError(409, 'salario_no_declarado', 'La afiliación no tiene salario cotizable para el cálculo');
  const base = regla.topeSalarial ? Math.min(salario, Number(regla.topeSalarial)) : salario;
  const diario = (base * Number(regla.porcentajeSubsidio) / 100) / 30;
  const diasEmpleador = Math.min(certificado.cantidadDias, regla.diasACargoEmpleador); const diasEnte = Math.max(0, certificado.cantidadDias - diasEmpleador);
  const creado = await prisma.$transaction(async (tx) => {
    const anterior = await tx.calculoSubsidio.findFirst({ where: { certificadoId: certificado.id, reemplazadoPorId: null }, orderBy: { id: 'desc' } });
    const nuevo = await tx.calculoSubsidio.create({ data: { certificadoId: certificado.id, reglaSubsidioId: regla.id, salarioBase: salario, baseCalculo: base, topeAplicado: base !== salario, porcentajeAplicado: regla.porcentajeSubsidio, diasTotales: certificado.cantidadDias, diasEmpleador, diasEnteGestor: diasEnte, montoDiario: diario, montoEmpleador: diario * diasEmpleador, montoEnteGestor: diario * diasEnte, montoTotal: diario * certificado.cantidadDias, usuarioId: actor(req).id, usuario: actor(req).nombre } });
    if (anterior) await tx.calculoSubsidio.update({ where: { id: anterior.id }, data: { reemplazadoPorId: nuevo.id } });
    await tx.certificadoIncapacidad.update({ where: { id: certificado.id }, data: { estado: 'CALCULADA' } });
    return nuevo;
  });
  return creado;
}
async function reglasSubsidio() { return prisma.reglaSubsidio.findMany({ include: { tipoContingencia: true }, orderBy: [{ tipoContingenciaId: 'asc' }, { vigenteDesde: 'desc' }] }); }

async function registrarAusencia(certificadoId, datos, req) {
  const certificado = await prisma.certificadoIncapacidad.findUnique({ where: { id: id(certificadoId) } });
  if (!certificado) throw new ApiError(404, 'incapacidad_no_encontrada', 'No se encontró el certificado');
  const desde = soloFecha(datos.fechaDesde); const hasta = soloFecha(datos.fechaHasta); const dias = diasInclusive(desde, hasta);
  if (!dias) throw new ApiError(400, 'periodo_invalido', 'El período de ausencia no es válido');
  return prisma.ausenciaLaboral.upsert({ where: { certificadoId: certificado.id }, create: { certificadoId: certificado.id, empresaId: certificado.empresaId, fechaDesde: desde, fechaHasta: hasta, diasAusencia: dias, observacion: String(datos.observacion ?? '').trim() || null, usuarioId: actor(req).id, usuario: actor(req).nombre }, update: { fechaDesde: desde, fechaHasta: hasta, diasAusencia: dias, observacion: String(datos.observacion ?? '').trim() || null, usuarioId: actor(req).id, usuario: actor(req).nombre } });
}
async function registrarPago(certificadoId, datos, req) {
  if (!['admin', 'asuss'].includes(actor(req).rol)) throw new ApiError(403, 'no_autorizado', 'El pago requiere autorización administrativa');
  const certificado = await prisma.certificadoIncapacidad.findUnique({ where: { id: id(certificadoId) } });
  if (!certificado) throw new ApiError(404, 'incapacidad_no_encontrada', 'No se encontró el certificado');
  const calculo = await prisma.calculoSubsidio.findFirst({ where: { certificadoId: certificado.id, reemplazadoPorId: null }, orderBy: { id: 'desc' } });
  if (!calculo) throw new ApiError(409, 'calculo_requerido', 'Calcule el subsidio antes de registrar el pago');
  const montoPagado = Number(datos.montoPagado ?? calculo.montoTotal); if (!Number.isFinite(montoPagado) || montoPagado < 0) throw new ApiError(400, 'monto_invalido', 'El monto pagado no es válido');
  return prisma.$transaction(async (tx) => {
    const pago = await tx.pagoSubsidio.upsert({ where: { certificadoId: certificado.id }, create: { certificadoId: certificado.id, calculoSubsidioId: calculo.id, fechaPago: soloFecha(datos.fechaPago) || new Date(), montoPagado, montoReconocible: calculo.montoEnteGestor, medioPago: String(datos.medioPago ?? '').trim() || null, numeroComprobante: String(datos.numeroComprobante ?? '').trim() || null, observacion: String(datos.observacion ?? '').trim() || null, usuarioId: actor(req).id, usuario: actor(req).nombre }, update: { calculoSubsidioId: calculo.id, fechaPago: soloFecha(datos.fechaPago) || new Date(), montoPagado, montoReconocible: calculo.montoEnteGestor, medioPago: String(datos.medioPago ?? '').trim() || null, numeroComprobante: String(datos.numeroComprobante ?? '').trim() || null, observacion: String(datos.observacion ?? '').trim() || null, usuarioId: actor(req).id, usuario: actor(req).nombre } });
    await tx.certificadoIncapacidad.update({ where: { id: certificado.id }, data: { estado: 'PAGADA' } });
    return pago;
  });
}
async function solicitarReconocimiento(certificadoId, req) {
  if (!['admin', 'asuss'].includes(actor(req).rol)) throw new ApiError(403, 'no_autorizado', 'La solicitud requiere autorización administrativa');
  const certificado = await prisma.certificadoIncapacidad.findUnique({ where: { id: id(certificadoId) }, include: { pago: true } });
  if (!certificado?.pago) throw new ApiError(409, 'pago_requerido', 'Registre el pago antes de solicitar reconocimiento');
  const creado = await prisma.$transaction(async (tx) => {
    const existe = await tx.solicitudReconocimiento.findUnique({ where: { certificadoId: certificado.id } }); if (existe) return existe;
    const numero = `REC-${new Date().getFullYear()}-${String((await tx.solicitudReconocimiento.count()) + 1).padStart(6, '0')}`;
    const solicitud = await tx.solicitudReconocimiento.create({ data: { numero, certificadoId: certificado.id, pagoSubsidioId: certificado.pago.id, empresaId: certificado.empresaId, montoSolicitado: certificado.pago.montoReconocible, estado: 'PRESENTADA', fechaPresentacion: new Date(), usuarioId: actor(req).id, usuario: actor(req).nombre } });
    await tx.certificadoIncapacidad.update({ where: { id: certificado.id }, data: { estado: 'SOLICITUD_RECONOCIMIENTO' } }); return solicitud;
  }); return creado;
}
async function listarReconocimientos() { return prisma.solicitudReconocimiento.findMany({ include: { empresa: true, certificado: { include: { persona: true } }, compensacion: true }, orderBy: { id: 'desc' }, take: 200 }); }

async function reporteMensual({ gestion, mes }) {
  const anio = Number(gestion), mesCorte = Number(mes);
  if (!/^\d{4}$/.test(String(gestion)) || !Number.isInteger(anio) || anio < 1900 || anio > 2100 ||
      !Number.isInteger(mesCorte) || mesCorte < 1 || mesCorte > 12) {
    throw new ApiError(400, 'periodo_invalido', 'Seleccione una gestión y un mes válidos');
  }
  const certificados = await prisma.certificadoIncapacidad.findMany({
    where: { fechaEmision: { gte: new Date(Date.UTC(anio, mesCorte - 1, 1)), lt: new Date(Date.UTC(anio, mesCorte, 1)) } },
    include, orderBy: [{ fechaEmision: 'asc' }, { id: 'asc' }],
  });
  const libro = new ExcelJS.Workbook();
  const resumen = libro.addWorksheet('Resumen mensual');
  resumen.addRow(['Contingencia', 'Estado', 'Certificados', 'Días de reposo']);
  const grupos = new Map();
  for (const c of certificados) {
    const llave = JSON.stringify([c.tipoContingencia.nombre, c.estado]);
    const fila = grupos.get(llave) || { nombre: c.tipoContingencia.nombre, estado: c.estado, cantidad: 0, dias: 0 };
    fila.cantidad++;
    fila.dias += c.cantidadDias;
    grupos.set(llave, fila);
  }
  for (const fila of grupos.values()) resumen.addRow([fila.nombre, fila.estado, fila.cantidad, fila.dias]);
  const detalle = libro.addWorksheet('Certificados');
  detalle.addRow(['Correlativo CIT', 'Fecha emisión', 'Afiliado', 'Documento', 'Matrícula', 'Empresa', 'Contingencia', 'Etapa', 'Tipo de baja', 'Inicio', 'Fin', 'Días', 'Médico', 'Estado']);
  for (const c of certificados) {
    detalle.addRow([c.numeroCertificado, c.fechaEmision.toISOString().slice(0, 10), nombre(c.persona),
      c.persona.numeroDocumento, c.persona.matricula, c.empresa?.razonSocial, c.tipoContingencia.nombre,
      c.etapaMaternidad, c.tipoBaja, c.fechaInicio.toISOString().slice(0, 10), c.fechaFin.toISOString().slice(0, 10),
      c.cantidadDias, [c.medico.nombre, c.medico.apellidoPaterno, c.medico.apellidoMaterno].filter(Boolean).join(' '), c.estado]);
  }
  for (const hoja of libro.worksheets) {
    hoja.getRow(1).font = { bold: true };
    hoja.views = [{ state: 'frozen', ySplit: 1 }];
    hoja.columns.forEach(col => { col.width = Math.min(55, Math.max(14, ...col.values.slice(1, 80).map(v => String(v ?? '').length + 2))); });
    hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: hoja.columnCount } };
  }
  return libro.xlsx.writeBuffer();
}

async function corregirConJustificacion(certificadoId, datos, req) {
  if (!['admin', 'recepcionista'].includes(actor(req).rol)) {
    throw new ApiError(403, 'no_autorizado', 'Sólo Afiliaciones puede corregir un certificado con justificación');
  }
  const certificadoIdValidado = id(certificadoId, 'El certificado');
  const justificacion = typeof datos.justificacion === 'string' ? datos.justificacion.trim() : '';
  if (justificacion.length < 10 || justificacion.length > 1000) {
    throw new ApiError(400, 'justificacion_invalida', 'Explique la corrección en 10 a 1000 caracteres');
  }
  const actual = await prisma.certificadoIncapacidad.findUnique({
    where: { id: certificadoIdValidado },
    select: { id: true, estado: true, actualizadoEn: true, tipoBaja: true, etapaMaternidad: true, cantidadDias: true,
      tipoContingenciaId: true, medicoId: true, fechaInicio: true, fechaFin: true,
      diagnosticoId: true, diagnosticoTexto: true, observacion: true },
  });
  if (!actual || actual.estado === 'ANULADA') throw new ApiError(409, 'certificado_no_editable', 'El certificado no está disponible para corrección');
  const inicio = datos.fechaInicio === undefined ? actual.fechaInicio : soloFecha(datos.fechaInicio);
  const fin = datos.fechaFin === undefined ? actual.fechaFin : soloFecha(datos.fechaFin);
  const dias = diasInclusive(inicio, fin);
  if (!dias) throw new ApiError(400, 'periodo_invalido', 'La fecha final debe ser igual o posterior a la inicial');
  const tipoBaja = datos.tipoBaja === undefined ? actual.tipoBaja : String(datos.tipoBaja);
  if (!['PRIMERA', 'CONTINUA'].includes(tipoBaja)) throw new ApiError(400, 'tipo_invalido', 'Seleccione primera baja o baja continua');
  const contingenciaId = datos.tipoContingenciaId === undefined ? actual.tipoContingenciaId : id(datos.tipoContingenciaId, 'La contingencia');
  const contingencia = await prisma.tipoContingencia.findUnique({ where: { id: contingenciaId }, select: { id: true, codigo: true, activo: true } });
  if (!contingencia?.activo || !codigosCertificado.includes(contingencia.codigo)) throw new ApiError(400, 'datos_invalidos', 'Seleccione una contingencia válida');
  const etapa = contingencia.codigo === 'MATERNIDAD' ? (datos.etapaMaternidad ?? actual.etapaMaternidad) : null;
  if (contingencia.codigo === 'MATERNIDAD' && !['PRENATAL', 'POSNATAL'].includes(etapa)) {
    throw new ApiError(400, 'etapa_invalida', 'Seleccione prenatal o posnatal');
  }
  const medicoId = datos.medicoId === undefined ? actual.medicoId : id(datos.medicoId, 'El médico');
  if (datos.medicoId !== undefined && !await prisma.medico.findFirst({ where: { id: medicoId, estado: 'activo' }, select: { id: true } })) {
    throw new ApiError(400, 'medico_invalido', 'Seleccione un médico activo');
  }
  const mismoTexto = !datos.diagnosticoId && (datos.diagnosticoTexto === undefined ||
    (String(datos.diagnosticoTexto ?? '').trim() || null) === actual.diagnosticoTexto);
  const diagnostico = mismoTexto
    ? { diagnosticoId: actual.diagnosticoId, diagnosticoTexto: actual.diagnosticoTexto } : await resolverDiagnostico(datos);
  const observacion = datos.observacion === undefined ? actual.observacion : String(datos.observacion ?? '').trim() || null;
  const cambios = { tipoBaja, etapaMaternidad: etapa, tipoContingenciaId: contingenciaId, medicoId,
    fechaInicio: inicio, fechaFin: fin, cantidadDias: dias, ...diagnostico, observacion };
  return prisma.$transaction(async tx => {
    const actualizado = await tx.certificadoIncapacidad.updateMany({
      where: { id: actual.id, actualizadoEn: actual.actualizadoEn },
      data: cambios,
    });
    if (!actualizado.count) throw new ApiError(409, 'certificado_modificado', 'El certificado cambió. Actualice la pantalla antes de corregirlo.');
    const nuevo = await tx.certificadoIncapacidad.findUnique({ where: { id: actual.id }, include });
    const antes = Object.fromEntries(Object.keys(cambios).map(campo => [campo, actual[campo] ?? null]));
    const despues = Object.fromEntries(Object.keys(cambios).map(campo => [campo, nuevo[campo] ?? null]));
    await tx.transicionIncapacidad.create({ data: {
      certificadoId: actual.id, accion: 'CORRECCION_JUSTIFICADA',
      estadoAnterior: actual.estado, estadoNuevo: actual.estado,
      usuarioId: actor(req).id, usuario: actor(req).nombre, rol: actor(req).rol, ip: actor(req).ip,
      observacion: JSON.stringify({ justificacion, antes, despues }),
    } });
    return mapear(nuevo);
  });
}

module.exports = { kardex, catalogo, buscarOpciones, empresaRegistrada, listar, obtener, crear, transicionar, calcularSubsidio, reglasSubsidio, registrarAusencia, registrarPago, solicitarReconocimiento, listarReconocimientos, reporteMensual, corregirConJustificacion };
