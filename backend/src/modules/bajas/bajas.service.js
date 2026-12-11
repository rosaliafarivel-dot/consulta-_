const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const auditoria = require('../../utils/auditoria-afiliacion');
const reglas = require('../../utils/baja');
const ExcelJS = require('exceljs');

/**
 * Trámite de baja.
 *
 * Registrar una baja hace tres cosas en una sola transacción: deja constancia
 * del trámite, cierra lo que corresponda (la afiliación del titular o la
 * relación del beneficiario) y, si el titular tenía beneficiarios, los arrastra
 * con su propia fila cada uno.
 *
 * La cesantía se escribe en la **afiliación cerrada**, no sólo acá: es lo que
 * mira el cálculo de derechos, y los beneficiarios la heredan porque leen la
 * afiliación de su titular. Ver `personas/paciente.mapper.js`.
 */

const ESTADOS = ['REGISTRADA', 'ANULADA'];

const soloFecha = (v) => new Date(`${String(v).slice(0, 10)}T00:00:00.000Z`);
const texto = (v) => {
  const t = String(v ?? '').trim();
  return t === '' ? null : t;
};

// ── Lectura ──────────────────────────────────────────────────────────────────

const INCLUDE_BAJA = {
  persona: { select: { id: true, nombres: true, primerApellido: true, segundoApellido: true, numeroDocumento: true, matricula: true } },
  empresa: { select: { id: true, razonSocial: true, nit: true } },
  documentos: true,
  arrastradas: { select: { id: true, personaId: true } },
};

async function listar({ estado, tipo, q } = {}) {
  const where = {};
  if (estado) where.estado = estado;
  if (tipo) where.tipo = tipo;
  if (q && String(q).trim().length >= 3) {
    const termino = String(q).trim();
    where.persona = {
      OR: [
        { nombres: { contains: termino, mode: 'insensitive' } },
        { primerApellido: { contains: termino, mode: 'insensitive' } },
        { numeroDocumento: { contains: termino } },
        { matricula: { contains: termino, mode: 'insensitive' } },
      ],
    };
  }
  const filas = await prisma.baja.findMany({
    where, include: INCLUDE_BAJA, orderBy: { id: 'desc' }, take: 200,
  });
  return filas.map(mapBaja);
}

async function obtener(id) {
  const fila = await prisma.baja.findUnique({ where: { id: Number(id) }, include: INCLUDE_BAJA });
  if (!fila) throw new ApiError(404, 'baja_no_encontrada', 'La baja no existe');
  return mapBaja(fila);
}

/** El catálogo que necesita el formulario: causales, documentos y plazos. */
function catalogo() {
  return {
    tipos: reglas.TIPOS,
    causales: reglas.CAUSALES_ELEGIBLES.map((clave) => ({
      valor: clave,
      etiqueta: reglas.CAUSALES[clave].etiqueta,
      tipo: reglas.CAUSALES[clave].tipo,
      documentos: reglas.CAUSALES[clave].documentos,
      obligatorios: reglas.CAUSALES[clave].obligatorios,
      exigeDetalle: !!reglas.CAUSALES[clave].exigeDetalle,
    })),
    plazoReporteDias: reglas.PLAZO_REPORTE_DIAS,
    mesesCesantia: reglas.MESES_CESANTIA,
    mesesCotizadosMinimos: reglas.MESES_COTIZADOS_MINIMOS,
    edadLimiteHijo: reglas.EDAD_LIMITE_HIJO,
    edadLimiteHijoConEstudios: reglas.EDAD_LIMITE_HIJO_CON_ESTUDIOS,
  };
}

// ── Entrada ──────────────────────────────────────────────────────────────────

function validar(d) {
  if (!d.personaId) throw new ApiError(400, 'datos_invalidos', 'personaId es requerido');

  const definicion = reglas.CAUSALES[d.causal];
  if (!definicion || definicion.automatica) {
    throw new ApiError(400, 'causal_invalida',
      `causal debe ser una de: ${reglas.CAUSALES_ELEGIBLES.join(', ')}`);
  }
  if (definicion.exigeDetalle && !texto(d.causalDetalle)) {
    throw new ApiError(400, 'detalle_requerido', 'Describa el motivo de esta baja');
  }
  if (!d.fechaHechoGenerador) {
    throw new ApiError(400, 'datos_invalidos', 'La fecha del hecho que origina la baja es requerida');
  }
  if (Number.isNaN(soloFecha(d.fechaHechoGenerador).getTime())) {
    throw new ApiError(400, 'datos_invalidos', 'La fecha del hecho que origina la baja no es válida');
  }
  if (d.mesesCotizados !== undefined && d.mesesCotizados !== null && d.mesesCotizados !== '') {
    const m = Number(d.mesesCotizados);
    if (!Number.isInteger(m) || m < 0) {
      throw new ApiError(400, 'datos_invalidos', 'mesesCotizados debe ser un entero mayor o igual a cero');
    }
  }
  return definicion;
}

/**
 * Registra la baja. `documentos` es la lista de tipos presentados en
 * ventanilla; los obligatorios que falten impiden registrarla, porque una baja
 * sin su AVC-04 no es un trámite, es una nota.
 */
async function crear(datos, req) {
  const definicion = validar(datos);
  const personaId = Number(datos.personaId);

  const persona = await prisma.persona.findUnique({ where: { id: personaId } });
  if (!persona) throw new ApiError(404, 'persona_no_encontrada', 'La persona no existe');

  const documentos = Array.isArray(datos.documentos) ? datos.documentos : [];
  const faltantes = reglas.requisitosFaltantes(datos.causal, documentos.map((x) => x.tipoDocumento));
  if (faltantes.length) {
    throw new ApiError(400, 'requisitos_incompletos',
      `Faltan documentos obligatorios: ${faltantes.join(', ')}`);
  }

  const hecho = soloFecha(datos.fechaHechoGenerador);
  const presentacion = datos.fechaPresentacion
    ? soloFecha(datos.fechaPresentacion)
    : soloFecha(new Date().toISOString());

  return definicion.tipo === 'TITULAR'
    ? crearDeTitular({ datos, personaId, hecho, presentacion, documentos }, req)
    : crearDeBeneficiario({ datos, personaId, hecho, presentacion, documentos }, req);
}

/** Baja de titular: cierra su afiliación, fija cesantía y arrastra beneficiarios. */
async function crearDeTitular({ datos, personaId, hecho, presentacion, documentos }, req) {
  const afiliacion = await prisma.afiliacion.findFirst({
    where: { personaId, fechaFin: null },
  });
  if (!afiliacion) {
    throw new ApiError(409, 'sin_afiliacion_vigente',
      'La persona no tiene una afiliación vigente que dar de baja');
  }
  if (hecho < afiliacion.fechaInicio) {
    throw new ApiError(400, 'fecha_invalida',
      'La baja no puede ser anterior al inicio de la afiliación');
  }

  const cesantiaHasta = reglas.calcularCesantia(hecho, datos.mesesCotizados);
  const relaciones = await prisma.relacionFamiliar.findMany({
    where: { titularPersonaId: personaId, fechaFin: null },
  });

  const baja = await prisma.$transaction(async (tx) => {
    const creada = await tx.baja.create({
      data: {
        personaId,
        tipo: 'TITULAR',
        causal: datos.causal,
        causalDetalle: texto(datos.causalDetalle),
        fechaHechoGenerador: hecho,
        fechaPresentacion: presentacion,
        empresaId: afiliacion.empleadorId ?? null,
        afiliacionId: afiliacion.id,
        mesesCotizados: datos.mesesCotizados === '' || datos.mesesCotizados === undefined
          ? null : Number(datos.mesesCotizados),
        cesantiaHasta,
        observacion: texto(datos.observacion),
        usuarioId: req?.usuario?.id ?? null,
        documentos: { create: documentos.map((d) => documentoDesde(d, personaId)) },
      },
    });

    await tx.afiliacion.update({
      where: { id: afiliacion.id },
      data: {
        fechaFin: hecho,
        estado: 'DESAFILIADA',
        cesantiaHasta,
        motivo: motivoDesde(datos),
      },
    });

    // El derecho del beneficiario depende de la vigencia laboral del titular:
    // se cierran sus relaciones y cada uno queda con su propia constancia.
    for (const relacion of relaciones) {
      await tx.relacionFamiliar.update({
        where: { id: relacion.id },
        data: { fechaFin: hecho, estado: 'BAJA' },
      });
      await tx.baja.create({
        data: {
          personaId: relacion.beneficiarioPersonaId,
          tipo: 'BENEFICIARIO',
          causal: 'ARRASTRE_TITULAR',
          fechaHechoGenerador: hecho,
          fechaPresentacion: presentacion,
          relacionId: relacion.id,
          cesantiaHasta,
          bajaOrigenId: creada.id,
          observacion: 'Baja por desvinculación del titular',
          usuarioId: req?.usuario?.id ?? null,
        },
      });
    }
    return creada;
  });

  await auditoria.registrar(req, {
    operacion: 'DESAFILIACION',
    entidad: 'afiliacion',
    entidadId: afiliacion.id,
    campo: 'estado',
    valorAnterior: afiliacion.estado,
    valorNuevo: 'DESAFILIADA',
    motivo: motivoDesde(datos),
  });

  return obtener(baja.id);
}

/** Baja de un beneficiario con el titular todavía activo. */
async function crearDeBeneficiario({ datos, personaId, hecho, presentacion, documentos }, req) {
  const relacion = await prisma.relacionFamiliar.findFirst({
    where: { beneficiarioPersonaId: personaId, fechaFin: null },
  });
  if (!relacion) {
    throw new ApiError(409, 'sin_relacion_vigente',
      'La persona no figura como beneficiaria vigente de ningún titular');
  }

  const baja = await prisma.$transaction(async (tx) => {
    const creada = await tx.baja.create({
      data: {
        personaId,
        tipo: 'BENEFICIARIO',
        causal: datos.causal,
        causalDetalle: texto(datos.causalDetalle),
        fechaHechoGenerador: hecho,
        fechaPresentacion: presentacion,
        relacionId: relacion.id,
        observacion: texto(datos.observacion),
        usuarioId: req?.usuario?.id ?? null,
        documentos: { create: documentos.map((d) => documentoDesde(d, personaId)) },
      },
    });
    await tx.relacionFamiliar.update({
      where: { id: relacion.id },
      data: { fechaFin: hecho, estado: 'BAJA' },
    });
    return creada;
  });

  await auditoria.registrar(req, {
    operacion: 'BAJA',
    entidad: 'relacion_familiar',
    entidadId: relacion.id,
    campo: 'estado',
    valorAnterior: relacion.estado,
    valorNuevo: 'BAJA',
    motivo: motivoDesde(datos),
  });

  return obtener(baja.id);
}

/**
 * Anula una baja mal registrada y reabre lo que había cerrado.
 *
 * Es lo contrario de borrarla: la fila queda como ANULADA con su motivo, que es
 * lo que exige un trámite auditable. Una baja de titular reabre también las
 * relaciones de los beneficiarios que arrastró.
 */
async function anular(id, { motivo }, req) {
  if (!texto(motivo)) {
    throw new ApiError(400, 'motivo_requerido', 'Anular una baja requiere un motivo');
  }
  const baja = await prisma.baja.findUnique({
    where: { id: Number(id) },
    include: { arrastradas: true },
  });
  if (!baja) throw new ApiError(404, 'baja_no_encontrada', 'La baja no existe');
  if (baja.estado === 'ANULADA') {
    throw new ApiError(409, 'baja_anulada', 'La baja ya está anulada');
  }
  if (baja.causal === 'ARRASTRE_TITULAR') {
    throw new ApiError(409, 'baja_arrastrada',
      'Esta baja la generó la del titular: anule esa y ésta se reabre con ella');
  }

  await prisma.$transaction(async (tx) => {
    await tx.baja.update({
      where: { id: baja.id },
      data: { estado: 'ANULADA', observacion: texto(motivo) },
    });

    if (baja.afiliacionId) {
      await tx.afiliacion.update({
        where: { id: baja.afiliacionId },
        data: { fechaFin: null, estado: 'ACTIVA', cesantiaHasta: null, motivo: `Baja anulada: ${texto(motivo)}` },
      });
    }
    if (baja.relacionId) {
      await tx.relacionFamiliar.update({
        where: { id: baja.relacionId },
        data: { fechaFin: null, estado: 'VALIDADA' },
      });
    }
    for (const arrastrada of baja.arrastradas) {
      await tx.baja.update({
        where: { id: arrastrada.id },
        data: { estado: 'ANULADA', observacion: 'Anulada junto con la baja del titular' },
      });
      if (arrastrada.relacionId) {
        await tx.relacionFamiliar.update({
          where: { id: arrastrada.relacionId },
          data: { fechaFin: null, estado: 'VALIDADA' },
        });
      }
    }
  });

  await auditoria.registrar(req, {
    operacion: 'ANULACION',
    entidad: 'baja',
    entidadId: baja.id,
    campo: 'estado',
    valorAnterior: baja.estado,
    valorNuevo: 'ANULADA',
    motivo: texto(motivo),
  });
  return obtener(baja.id);
}

function documentoDesde(d, personaId) {
  return {
    personaId,
    tipoDocumento: String(d.tipoDocumento),
    numeroDocumento: texto(d.numeroDocumento),
    fechaEmision: d.fechaEmision ? soloFecha(d.fechaEmision) : null,
    entidadEmisora: texto(d.entidadEmisora),
    estadoValidacion: d.estadoValidacion ?? 'PENDIENTE',
    observacion: texto(d.observacion),
  };
}

const motivoDesde = (d) => {
  const etiqueta = reglas.CAUSALES[d.causal]?.etiqueta ?? d.causal;
  const detalle = texto(d.causalDetalle);
  return detalle ? `${etiqueta}: ${detalle}` : etiqueta;
};

// ── Salida ───────────────────────────────────────────────────────────────────

const aISO = (d) => (d ? d.toISOString().slice(0, 10) : null);

function mapBaja(b) {
  const plazo = reglas.evaluarPlazo(b.fechaHechoGenerador, b.fechaPresentacion);
  const definicion = reglas.CAUSALES[b.causal] ?? {};
  const presentados = (b.documentos ?? []).map((d) => d.tipoDocumento);

  return {
    baj_id: b.id,
    baj_persona_id: b.personaId,
    persona: b.persona ? {
      id: b.persona.id,
      nombreCompleto: [b.persona.primerApellido, b.persona.segundoApellido].filter(Boolean).join(' ')
        + `, ${b.persona.nombres}`,
      numeroDocumento: b.persona.numeroDocumento,
      matricula: b.persona.matricula,
    } : null,
    baj_tipo: b.tipo,
    baj_causal: b.causal,
    causalEtiqueta: definicion.etiqueta ?? b.causal,
    baj_causal_detalle: b.causalDetalle ?? null,
    baj_fecha_hecho_generador: aISO(b.fechaHechoGenerador),
    baj_fecha_presentacion: aISO(b.fechaPresentacion),
    empresa: b.empresa ? { id: b.empresa.id, razonSocial: b.empresa.razonSocial, nit: b.empresa.nit } : null,
    baj_afiliacion_id: b.afiliacionId ?? null,
    baj_relacion_id: b.relacionId ?? null,
    baj_meses_cotizados: b.mesesCotizados ?? null,
    baj_cesantia_hasta: aISO(b.cesantiaHasta),
    enCesantia: reglas.enCesantia(b.cesantiaHasta),
    baj_baja_origen_id: b.bajaOrigenId ?? null,
    baj_estado: b.estado,
    baj_observacion: b.observacion ?? null,
    // Calculados: el plazo de 30 días y qué documentos faltan.
    plazo,
    documentos: (b.documentos ?? []).map((d) => ({
      dcr_id: d.id,
      dcr_tipo_documento: d.tipoDocumento,
      dcr_numero_documento: d.numeroDocumento ?? null,
      dcr_fecha_emision: aISO(d.fechaEmision),
      dcr_entidad_emisora: d.entidadEmisora ?? null,
      dcr_estado_validacion: d.estadoValidacion,
    })),
    documentosEsperados: definicion.documentos ?? [],
    documentosFaltantes: reglas.requisitosFaltantes(b.causal, presentados),
    beneficiariosArrastrados: (b.arrastradas ?? []).length,
  };
}

// ── Bandeja de vencimientos por edad ─────────────────────────────────────────

/**
 * Hijos beneficiarios que ya superaron el límite de edad o están por hacerlo.
 *
 * No da de baja a nadie: lista para que un operador confirme. La baja
 * automática de la que habla el reglamento se resuelve así a propósito —
 * cerrar derechos de salud sin que nadie mire es la clase de automatismo que
 * se descubre cuando el afiliado llega a atenderse y no puede.
 *
 * El mismo cálculo lo reusa `scripts/dar-de-baja-por-edad.js` para cuando se
 * quiera automatizar de verdad.
 */
async function vencimientos({ incluirPorVencer = true } = {}) {
  const relaciones = await prisma.relacionFamiliar.findMany({
    where: { fechaFin: null, parentesco: { in: reglas.parentescosHijo, mode: 'insensitive' } },
    include: {
      beneficiario: { select: { id: true, nombres: true, primerApellido: true, segundoApellido: true, fechaNacimiento: true, numeroDocumento: true, matricula: true } },
      titular: { select: { id: true, nombres: true, primerApellido: true, segundoApellido: true } },
    },
  });

  const filas = relaciones.map((r) => {
    const evaluacion = reglas.evaluarLimiteEdad({
      parentesco: r.parentesco,
      fechaNacimiento: r.beneficiario.fechaNacimiento,
      prorrogaEstudiosHasta: r.prorrogaEstudiosHasta,
    });
    return {
      rlf_id: r.id,
      beneficiarioPersonaId: r.beneficiarioPersonaId,
      beneficiario: nombreDe(r.beneficiario),
      numeroDocumento: r.beneficiario.numeroDocumento,
      matricula: r.beneficiario.matricula,
      fechaNacimiento: aISO(r.beneficiario.fechaNacimiento),
      titularPersonaId: r.titularPersonaId,
      titular: nombreDe(r.titular),
      prorrogaEstudiosHasta: aISO(r.prorrogaEstudiosHasta),
      ...evaluacion,
    };
  });

  const vencidos = filas.filter((f) => f.vencido);
  const porVencer = incluirPorVencer ? filas.filter((f) => f.porVencer) : [];
  // Lo más urgente primero: el que hace más tiempo que venció.
  vencidos.sort((a, b) => a.diasParaVencer - b.diasParaVencer);
  porVencer.sort((a, b) => a.diasParaVencer - b.diasParaVencer);
  return { vencidos, porVencer };
}

/**
 * Registra la prórroga por estudios de un hijo mayor de edad. Con ella el
 * beneficio se extiende hasta la fecha indicada, con tope a los 25 años que
 * aplica `evaluarLimiteEdad`.
 */
async function prorrogarPorEstudios(relacionId, { institucion, tipoRespaldo, archivoId, observacion }, req) {
  const meses = new Map([['INSTITUTO', 3], ['PRIVADA', 6], ['PUBLICA', 12]]).get(institucion);
  if (!meses || !(tipoRespaldo === 'CERTIFICADO' || (institucion === 'PUBLICA' && tipoRespaldo === 'MATRICULA'))) {
    throw new ApiError(400, 'respaldo_invalido', 'Seleccione la institución y el respaldo correspondiente');
  }
  if (!Number.isSafeInteger(archivoId) || !await prisma.archivoAdjunto.findFirst({ where: {
    id: archivoId, entidadTipo: 'relacion_familiar', entidadId: Number(relacionId), tamano: { gt: 0 },
  }})) throw new ApiError(400, 'respaldo_invalido', 'Adjunte el respaldo del beneficiario');
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year:'numeric', month:'2-digit', day:'2-digit' }).format(new Date());
  const relacion = await prisma.relacionFamiliar.findUnique({
    where: { id: Number(relacionId) }, include: { beneficiario: { select: { fechaNacimiento: true } } },
  });
  if (!relacion) throw new ApiError(404, 'relacion_no_encontrada', 'La relación familiar no existe');
  if (relacion.fechaFin !== null) {
    throw new ApiError(409, 'relacion_cerrada', 'La relación ya está cerrada: no se puede prorrogar');
  }
  if (!reglas.parentescosHijo.includes(relacion.parentesco.trim().toUpperCase())) {
    throw new ApiError(400, 'datos_invalidos', 'La prórroga por estudios sólo aplica a los hijos');
  }

  const tope = reglas.sumarMeses(relacion.beneficiario.fechaNacimiento, 12 * reglas.EDAD_LIMITE_HIJO_CON_ESTUDIOS);
  if (aISO(tope) <= hoy) throw new ApiError(409, 'edad_limite', 'El beneficiario alcanzó el límite de edad para la ampliación');
  const fecha = new Date(Math.min(tope, reglas.sumarMeses(hoy, meses)));
  if (relacion.prorrogaEstudiosHasta > fecha) throw new ApiError(409, 'ampliacion_vigente', 'Ya existe una ampliación con fecha posterior');
  return prisma.$transaction(async tx => {
    const cambio = await tx.relacionFamiliar.updateMany({
      where: { id: relacion.id, fechaFin: null, prorrogaEstudiosHasta: relacion.prorrogaEstudiosHasta },
      data: { prorrogaEstudiosHasta: fecha, observacion: texto(observacion) ?? relacion.observacion },
    });
    if (!cambio.count) throw new ApiError(409,'relacion_modificada','La relación cambió. Actualice la bandeja.');
    await auditoria.registrar(req, {
      operacion: 'ACTUALIZACION', entidad: 'relacion_familiar', entidadId: relacion.id,
      campo: 'prorrogaEstudiosHasta', valorAnterior: aISO(relacion.prorrogaEstudiosHasta), valorNuevo: aISO(fecha),
      motivo: [institucion, tipoRespaldo, 'Adjunto ' + archivoId, texto(observacion)].filter(Boolean).join(' · '),
    }, tx);
    return { rlf_id: relacion.id, prorrogaEstudiosHasta: aISO(fecha) };
  });
}

const nombreDe = (p) => (p
  ? `${[p.primerApellido, p.segundoApellido].filter(Boolean).join(' ')}, ${p.nombres}`
  : null);

async function reporteCorrelativos({ gestion, mes }) {
  const anio = Number(gestion), mesCorte = Number(mes);
  if (!/^\d{4}$/.test(String(gestion)) || !Number.isInteger(anio) || anio < 1900 || anio > 2100 ||
      !Number.isInteger(mesCorte) || mesCorte < 1 || mesCorte > 12) {
    throw new ApiError(400, 'periodo_invalido', 'Seleccione una gestión y un mes válidos');
  }
  const filas = await prisma.baja.findMany({
    where: { estado: 'REGISTRADA', fechaPresentacion: { gte: new Date(Date.UTC(anio, mesCorte - 1, 1)), lt: new Date(Date.UTC(anio, mesCorte, 1)) } },
    include: { persona: { select: { numeroDocumento: true, matricula: true, nombres: true, primerApellido: true, segundoApellido: true } },
      empresa: { select: { razonSocial: true, numeroPatronal: true } } },
    orderBy: [{ fechaPresentacion: 'asc' }, { id: 'asc' }],
  });
  const libro = new ExcelJS.Workbook();
  const diario = libro.addWorksheet('Bajas diarias');
  diario.addRow(['Fecha', 'Total', 'Empresas · titulares', 'Afiliados · beneficiarios']);
  const porDia = new Map();
  const porTipo = new Map();
  for (const baja of filas) {
    const dia = baja.fechaPresentacion.toISOString().slice(0, 10);
    if (!porDia.has(dia)) porDia.set(dia, { total: 0, titulares: 0, beneficiarios: 0 });
    const grupoDia = porDia.get(dia);
    grupoDia.total++;
    const esTitular = baja.tipo === 'TITULAR';
    grupoDia[esTitular ? 'titulares' : 'beneficiarios']++;
    const etiqueta = esTitular ? 'Empresas · titulares' : 'Afiliados · beneficiarios';
    porTipo.set(etiqueta, (porTipo.get(etiqueta) || 0) + 1);
  }
  for (const [dia, grupo] of porDia) diario.addRow([dia, grupo.total, grupo.titulares, grupo.beneficiarios]);
  const mensual = libro.addWorksheet('Bajas mensuales');
  mensual.addRow(['Grupo', 'Total']);
  for (const [grupo, total] of porTipo) mensual.addRow([grupo, total]);
  const detalle = libro.addWorksheet('Detalle');
  detalle.addRow(['Correlativo', 'Fecha de presentación', 'Grupo', 'Afiliado', 'Documento', 'Matrícula', 'Empresa', 'N.º patronal', 'Causal', 'Estado']);
  for (const baja of filas) {
    detalle.addRow([
      `BAJ-${anio}-${String(baja.id).padStart(6, '0')}`, baja.fechaPresentacion.toISOString().slice(0, 10),
      baja.tipo === 'TITULAR' ? 'Empresa · titular' : 'Afiliado · beneficiario',
      nombreDe(baja.persona), baja.persona.numeroDocumento, baja.persona.matricula,
      baja.empresa?.razonSocial, baja.empresa?.numeroPatronal, baja.causal, baja.estado,
    ]);
  }
  for (const hoja of libro.worksheets) {
    hoja.getRow(1).font = { bold: true };
    hoja.views = [{ state: 'frozen', ySplit: 1 }];
    hoja.columns.forEach(col => { col.width = Math.min(55, Math.max(14, ...col.values.slice(1, 80).map(v => String(v ?? '').length + 2))); });
    hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: hoja.columnCount } };
  }
  return libro.xlsx.writeBuffer();
}

module.exports = {
  reporteCorrelativos, listar, obtener, catalogo, crear, anular, vencimientos, prorrogarPorEstudios,
  mapBaja, ESTADOS,
};
