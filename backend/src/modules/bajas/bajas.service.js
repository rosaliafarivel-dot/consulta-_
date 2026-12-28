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

const ESTADOS = ['PENDIENTE', 'REGISTRADA', 'ANULADA'];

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

/** Consulta Externa inicia una solicitud pendiente; Vigencia la valida. */
async function solicitarValidacion(datos, req) {
  const definicion = validar(datos);
  if (definicion.tipo !== 'TITULAR') {
    throw new ApiError(400, 'tipo_baja_invalido', 'La desvinculación laboral desde Consulta Externa solo aplica a titulares');
  }
  const personaId = Number(datos.personaId);
  const persona = await prisma.persona.findUnique({ where: { id: personaId } });
  if (!persona) throw new ApiError(404, 'persona_no_encontrada', 'La persona no existe');

  const documentos = Array.isArray(datos.documentos) ? datos.documentos : [];
  const faltantes = reglas.requisitosFaltantes(datos.causal, documentos.map((x) => x.tipoDocumento));
  if (faltantes.length) {
    throw new ApiError(400, 'requisitos_incompletos', `Faltan documentos obligatorios: ${faltantes.join(', ')}`);
  }

  const hecho = soloFecha(datos.fechaHechoGenerador);
  const presentacion = datos.fechaPresentacion ? soloFecha(datos.fechaPresentacion) : soloFecha(new Date().toISOString());
  let afiliacion = null;
  let relacion = null;
  if (definicion.tipo === 'TITULAR') {
    afiliacion = await prisma.afiliacion.findFirst({ where: { personaId, fechaFin: null, estado: 'ACTIVA' } });
    if (!afiliacion) throw new ApiError(409, 'sin_afiliacion_vigente', 'El titular no tiene una afiliación vigente para desvincular');
    if (hecho < afiliacion.fechaInicio) throw new ApiError(400, 'fecha_invalida', 'La baja no puede ser anterior al inicio de la afiliación');
  } else {
    relacion = await prisma.relacionFamiliar.findFirst({ where: { beneficiarioPersonaId: personaId, fechaFin: null } });
    if (!relacion) throw new ApiError(409, 'sin_relacion_vigente', 'La persona no figura como beneficiaria vigente');
  }

  const baja = await prisma.baja.create({ data: {
    personaId,
    tipo: definicion.tipo,
    causal: datos.causal,
    causalDetalle: texto(datos.causalDetalle),
    fechaHechoGenerador: hecho,
    fechaPresentacion: presentacion,
    empresaId: afiliacion?.empleadorId ?? null,
    afiliacionId: afiliacion?.id ?? null,
    relacionId: relacion?.id ?? null,
    mesesCotizados: datos.mesesCotizados === '' || datos.mesesCotizados === undefined || datos.mesesCotizados === null
      ? null : Number(datos.mesesCotizados),
    observacion: texto(datos.observacion),
    estado: 'PENDIENTE',
    usuarioId: req?.usuario?.id ?? null,
    documentos: { create: documentos.map((d) => documentoDesde(d, personaId)) },
  } });
  return obtener(baja.id);
}

/** Aplica una baja pendiente luego de revisar sus respaldos en Vigencia. */
async function validarSolicitud(id, req) {
  const bajaId = Number(id);
  if (!Number.isSafeInteger(bajaId) || bajaId < 1) throw new ApiError(400, 'baja_invalida', 'Identificador de baja inválido');
  const aplicacion = await prisma.$transaction(async (tx) => {
    const baja = await tx.baja.findUnique({ where: { id: bajaId }, include: { documentos: true } });
    if (!baja) throw new ApiError(404, 'baja_no_encontrada', 'La solicitud de baja no existe');
    if (baja.estado !== 'PENDIENTE') throw new ApiError(409, 'baja_no_pendiente', 'Sólo se puede validar una solicitud pendiente');
    const faltantes = reglas.requisitosFaltantes(baja.causal, (baja.documentos ?? []).map((d) => d.tipoDocumento));
    if (faltantes.length) throw new ApiError(409, 'requisitos_incompletos', `No se puede validar; faltan: ${faltantes.join(', ')}`);

    const reclamada = await tx.baja.updateMany({ where: { id: bajaId, estado: 'PENDIENTE' }, data: { estado: 'REGISTRADA' } });
    if (reclamada.count !== 1) throw new ApiError(409, 'baja_no_pendiente', 'La solicitud ya fue procesada por otro usuario');
    if (baja.documentos.length) {
      await tx.documentoRespaldo.updateMany({
        where: { bajaId, estadoValidacion: 'PENDIENTE' },
        data: { estadoValidacion: 'VALIDADO' },
      });
    }

    if (baja.tipo === 'TITULAR') {
      const afiliacion = baja.afiliacionId ? await tx.afiliacion.findUnique({ where: { id: baja.afiliacionId } }) : null;
      if (!afiliacion || afiliacion.personaId !== baja.personaId || afiliacion.fechaFin || afiliacion.estado !== 'ACTIVA') {
        throw new ApiError(409, 'afiliacion_cambio', 'La afiliación ya cambió; revise el caso antes de validar la baja');
      }
      if (baja.fechaHechoGenerador < afiliacion.fechaInicio) {
        throw new ApiError(409, 'fecha_invalida', 'La fecha de baja es anterior al inicio de la afiliación');
      }
      const cesantiaHasta = reglas.calcularCesantia(baja.fechaHechoGenerador, baja.mesesCotizados);
      const relaciones = await tx.relacionFamiliar.findMany({ where: { titularPersonaId: baja.personaId, fechaFin: null } });
      await tx.afiliacion.update({ where: { id: afiliacion.id }, data: {
        fechaFin: baja.fechaHechoGenerador, estado: 'DESAFILIADA', cesantiaHasta, motivo: motivoDesde(baja),
      } });
      await tx.baja.update({ where: { id: baja.id }, data: { cesantiaHasta } });
      for (const relacion of relaciones) {
        await tx.relacionFamiliar.update({ where: { id: relacion.id }, data: { fechaFin: baja.fechaHechoGenerador, estado: 'BAJA' } });
        await tx.baja.create({ data: {
          personaId: relacion.beneficiarioPersonaId, tipo: 'BENEFICIARIO', causal: 'ARRASTRE_TITULAR',
          fechaHechoGenerador: baja.fechaHechoGenerador, fechaPresentacion: baja.fechaPresentacion,
          relacionId: relacion.id, cesantiaHasta, bajaOrigenId: baja.id,
          observacion: 'Baja por desvinculación del titular', usuarioId: req?.usuario?.id ?? null,
        } });
      }
      return { afiliacionId: afiliacion.id, estadoAnteriorAfiliacion: afiliacion.estado };
    }

    const relacion = baja.relacionId ? await tx.relacionFamiliar.findUnique({ where: { id: baja.relacionId } }) : null;
    if (!relacion || relacion.beneficiarioPersonaId !== baja.personaId || relacion.fechaFin) {
      throw new ApiError(409, 'relacion_cambio', 'El vínculo familiar ya cambió; revise el caso antes de validar la baja');
    }
    await tx.relacionFamiliar.update({ where: { id: relacion.id }, data: { fechaFin: baja.fechaHechoGenerador, estado: 'BAJA' } });
    return { relacionId: relacion.id, estadoAnteriorRelacion: relacion.estado };
  });

  await auditoria.registrar(req, {
    operacion: 'VALIDACION', entidad: 'baja', entidadId: bajaId, campo: 'estado',
    valorAnterior: 'PENDIENTE', valorNuevo: 'REGISTRADA', motivo: 'Solicitud validada en Vigencia de Derechos',
  });
  if (aplicacion.afiliacionId) await auditoria.registrar(req, {
    operacion: 'DESAFILIACION', entidad: 'afiliacion', entidadId: aplicacion.afiliacionId,
    campo: 'estado', valorAnterior: aplicacion.estadoAnteriorAfiliacion, valorNuevo: 'DESAFILIADA',
    motivo: 'Solicitud de baja validada en Vigencia de Derechos',
  });
  if (aplicacion.relacionId) await auditoria.registrar(req, {
    operacion: 'BAJA', entidad: 'relacion_familiar', entidadId: aplicacion.relacionId,
    campo: 'estado', valorAnterior: aplicacion.estadoAnteriorRelacion, valorNuevo: 'BAJA',
    motivo: 'Solicitud de baja validada en Vigencia de Derechos',
  });
  return obtener(bajaId);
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

    if (baja.estado !== 'PENDIENTE' && baja.afiliacionId) {
      await tx.afiliacion.update({
        where: { id: baja.afiliacionId },
        data: { fechaFin: null, estado: 'ACTIVA', cesantiaHasta: null, motivo: `Baja anulada: ${texto(motivo)}` },
      });
    }
    if (baja.estado !== 'PENDIENTE' && baja.relacionId) {
      await tx.relacionFamiliar.update({
        where: { id: baja.relacionId },
        data: { fechaFin: null, estado: 'VALIDADA' },
      });
    }
    for (const arrastrada of (baja.estado === 'PENDIENTE' ? [] : baja.arrastradas)) {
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
    operacion: baja.estado === 'PENDIENTE' ? 'RECHAZO' : 'ANULACION',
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
    where: { fechaFin: null, estado: { notIn: ['TERMINADA', 'BAJA'] }, parentesco: { contains: 'hij', mode: 'insensitive' } },
    include: {
      beneficiario: { select: { id: true, nombres: true, primerApellido: true, segundoApellido: true, fechaNacimiento: true, numeroDocumento: true, matricula: true } },
      titular: { select: { id: true, nombres: true, primerApellido: true, segundoApellido: true } },
    },
  });

  const hoy = reglas.fechaBolivia.format(new Date());
  const filas = relaciones.map((r) => {
    const evaluacion = reglas.evaluarLimiteEdad({
      parentesco: r.parentesco,
      fechaNacimiento: r.beneficiario.fechaNacimiento,
      prorrogaEstudiosHasta: r.prorrogaEstudiosHasta,
    }, hoy);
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
  if (!reglas.esHijo(relacion.parentesco)) {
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

async function reporteCorrelativos({ gestion, mes, dia, tipo = 'todos' }) {
  const anio = Number(gestion), mesCorte = Number(mes);
  if (!/^\d{4}$/.test(String(gestion)) || !Number.isInteger(anio) || anio < 1900 || anio > 2100 ||
      !Number.isInteger(mesCorte) || mesCorte < 1 || mesCorte > 12) {
    throw new ApiError(400, 'periodo_invalido', 'Seleccione una gestión y un mes válidos');
  }
  const diasMes = new Date(Date.UTC(anio, mesCorte, 0)).getUTCDate();
  if (!['empresas', 'afiliados', 'todos'].includes(tipo) ||
      (dia !== undefined && (!/^\d{1,2}$/.test(String(dia)) || Number(dia) < 1 || Number(dia) > diasMes))) {
    throw new ApiError(400, 'filtro_invalido', 'Seleccione un día y un grupo válidos');
  }
  const inicio = Number(dia ?? 1);
  const fin = dia === undefined ? diasMes : inicio;
  const rango = {
    gte: new Date(Date.UTC(anio, mesCorte - 1, inicio)),
    lt: new Date(Date.UTC(anio, mesCorte - 1, fin + 1)),
  };
  // Las fechas de baja son DATE. La desafiliación guarda el instante en UTC.
  const medianocheBolivia = fecha => new Date(aISO(fecha) + 'T00:00:00-04:00');
  const empresa = { select: { razonSocial: true, numeroPatronal: true, nit: true } };
  const [personas, temporales, cierres] = await Promise.all([
    tipo === 'empresas' ? [] : prisma.baja.findMany({
      where: { estado: 'REGISTRADA', fechaPresentacion: rango },
      include: { empresa, persona: { select: { numeroDocumento: true, matricula: true,
        nombres: true, primerApellido: true, segundoApellido: true } } },
      orderBy: [{ fechaPresentacion: 'asc' }, { id: 'asc' }],
    }),
    tipo === 'afiliados' ? [] : prisma.bajaTemporalEmpleador.findMany({
      where: { fecha: rango }, include: { empresa },
    }),
    tipo === 'afiliados' ? [] : prisma.loteDesvinculacion.findMany({
      where: { estado: 'EMPRESA_DESAFILIADA', procesadoEn: {
        gte: medianocheBolivia(rango.gte), lt: medianocheBolivia(rango.lt),
      } },
      include: { empresa },
    }),
  ]);
  const correlativo = (prefijo, id) => `${prefijo}-${anio}-${String(id).padStart(6, '0')}`;
  const libro = new ExcelJS.Workbook();
  const resumen = libro.addWorksheet(dia === undefined ? 'Bajas mensuales' : 'Total del día');
  const diario = libro.addWorksheet('Bajas diarias');
  const columnas = ['Empresas temporales', 'Empresas desafiliadas', 'Titulares', 'Beneficiarios'];
  const grupos = tipo === 'empresas' ? [0, 1] : tipo === 'afiliados' ? [2, 3] : [0, 1, 2, 3];
  const porDia = new Map();
  for (let d = inicio; d <= fin; d++) {
    porDia.set(aISO(new Date(Date.UTC(anio, mesCorte - 1, d))), [0, 0, 0, 0]);
  }
  if (tipo !== 'afiliados') {
    const hoja = libro.addWorksheet('Empresas');
    hoja.addRow(['Correlativo', 'Fecha', 'Tipo', 'Empresa', 'NIT', 'N.º patronal', 'Causal', 'Lote']);
    const eventos = [
      ...temporales.map(r => ({ fecha: aISO(r.fecha), grupo: 0, id: r.id, empresa: r.empresa,
        causal: 'BAJA_TEMPORAL', lote: null })),
      ...cierres.map(r => ({ fecha: reglas.fechaBolivia.format(r.procesadoEn), grupo: 1, id: r.id,
        empresa: r.empresa, causal: r.causalPorDefecto, lote: r.numero })),
    ].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.grupo - b.grupo || a.id - b.id);
    for (const e of eventos) {
      porDia.get(e.fecha)[e.grupo]++;
      hoja.addRow([correlativo(e.grupo ? 'DES' : 'BTE', e.id), e.fecha, e.grupo ? 'Definitiva' : 'Temporal',
        e.empresa?.razonSocial ?? 'Sin registro', e.empresa?.nit, e.empresa?.numeroPatronal, e.causal, e.lote]);
    }
  }
  if (tipo !== 'empresas') {
    const hoja = libro.addWorksheet('Afiliados');
    hoja.addRow(['Correlativo', 'Fecha de presentación', 'Tipo', 'Afiliado', 'Documento', 'Matrícula', 'Empresa', 'N.º patronal', 'Causal']);
    for (const r of personas) {
      const fecha = aISO(r.fechaPresentacion);
      porDia.get(fecha)[r.tipo === 'TITULAR' ? 2 : 3]++;
      hoja.addRow([correlativo('BAJ', r.id), fecha, r.tipo, nombreDe(r.persona), r.persona.numeroDocumento,
        r.persona.matricula, r.empresa?.razonSocial, r.empresa?.numeroPatronal, r.causal]);
    }
  }
  const totales = grupos.map(() => 0);
  const sumar = valores => valores.reduce((a, b) => a + b, 0);
  diario.addRow(['Fecha', ...grupos.map(i => columnas[i]), 'Total']);
  for (const [fecha, valores] of porDia) {
    const conteos = grupos.map(i => valores[i]);
    conteos.forEach((n, i) => { totales[i] += n; });
    diario.addRow([fecha, ...conteos, sumar(conteos)]);
  }
  resumen.addRow(['Periodo', ...grupos.map(i => columnas[i]), 'Total']);
  resumen.addRow([aISO(rango.gte).slice(0, dia === undefined ? 7 : 10), ...totales, sumar(totales)]);
  for (const hoja of libro.worksheets) {
    hoja.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hoja.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF315783' } };
    hoja.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '1:1' };
    hoja.views = [{ state: 'frozen', ySplit: 1 }];
    hoja.columns.forEach(col => { col.width = Math.min(55, Math.max(14, ...col.values.slice(1, 80).map(v => String(v ?? '').length + 2))); });
    hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: hoja.columnCount } };
  }
  return libro.xlsx.writeBuffer();
}

module.exports = {
  reporteCorrelativos, listar, obtener, catalogo, crear, solicitarValidacion, validarSolicitud, anular, vencimientos, prorrogarPorEstudios,
  mapBaja, ESTADOS,
};
