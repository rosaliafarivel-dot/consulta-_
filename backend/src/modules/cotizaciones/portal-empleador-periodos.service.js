const { sqlCotizaciones } = require('../../middleware/sql-sede');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const NOMBRES_MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const ESTADOS_RECHAZO = new Set(['OBSERVADA', 'RECHAZADA']);
const ESTADOS_EN_REVISION = new Set(['PRESENTADA']);
const ESTADOS_INMUTABLES = new Set(['APROBADA']);
const ESTADOS_MATRIZ_REGULARIZADOS = new Set(['VIGENTE', 'EN_CONVENIO', 'COACTIVO']);

function diaLocalBolivia(valor = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(valor));
}

function fechaCivilIso(valor) {
  if (!valor) return null;
  const f = new Date(valor);
  return Number.isNaN(f.getTime()) ? null : f.toISOString().slice(0, 10);
}

function calcularFechaLimiteCalendario(gestion, mes) {
  return require('../../services/liquidacion-portal').fechaObligacion(gestion, mes);
}

function aIndicePeriodo(gestion, mes) {
  return gestion * 12 + (mes - 1);
}

function desdeIndicePeriodo(idx) {
  const gestion = Math.floor(idx / 12);
  const mes = (idx % 12) + 1;
  return { gestion, mes };
}

function diasEntreIso(desdeIso, hastaIso) {
  return Math.round((Date.parse(hastaIso) - Date.parse(desdeIso)) / 86400000);
}

function clavePeriodo(gestion, mes) {
  return `${gestion}-${String(mes).padStart(2, '0')}`;
}

const MAPA_REGIONALES = {
  'LA PAZ': 'LP',
  'REGIONAL LA PAZ': 'LP',
  'SANTA CRUZ': 'SC',
  'REGIONAL SANTA CRUZ': 'SC',
  'COCHABAMBA': 'CB',
  'REGIONAL COCHABAMBA': 'CB',
  'ORURO': 'OR',
  'REGIONAL ORURO': 'OR',
  'POTOSI': 'PT',
  'POTOSÍ': 'PT',
  'REGIONAL POTOSÍ': 'PT',
  'REGIONAL POTOSI': 'PT',
  'CHUQUISACA': 'CH',
  'REGIONAL CHUQUISACA': 'CH',
  'SUCRE': 'CH',
  'TARIJA': 'TJ',
  'REGIONAL TARIJA': 'TJ',
  'BENI': 'BN',
  'REGIONAL BENI': 'BN',
  'PANDO': 'PA',
  'REGIONAL PANDO': 'PA',
};

function normalizarSiglaRegional(texto, defecto = 'LP') {
  if (!texto) return defecto;
  const limpio = String(texto).trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(limpio)) return limpio;
  return MAPA_REGIONALES[limpio] || defecto;
}

async function obtenerSiguienteCodigoNtcPreliminar(db = prisma, { regional = 'LP', gestion = new Date().getFullYear() } = {}) {
  const reg = normalizarSiglaRegional(regional);
  const yy = String(gestion).slice(-2);
  const prefijo = `NTC-${reg}-${yy}-`;

  const ultima = await db.planillaSalarios.findFirst({
    where: {
      codigoTramite: { startsWith: prefijo },
    },
    orderBy: { codigoTramite: 'desc' },
    select: { codigoTramite: true },
  });
  const expediente = db.declaracionGestion?.findFirst
    ? await db.declaracionGestion.findFirst({ where: { codigo: { startsWith: prefijo } }, orderBy: { codigo: 'desc' }, select: { codigo: true } })
    : null;
  const ultimoCodigo = [ultima?.codigoTramite, expediente?.codigo].filter(Boolean).sort().at(-1);

  let siguienteNumero = 1;
  if (ultimoCodigo) {
    const match = ultimoCodigo.match(/NTC-[A-Z]{2}-\d{2}-(\d{6})$/);
    if (match) {
      siguienteNumero = parseInt(match[1], 10) + 1;
    }
  }
  if (siguienteNumero > 999999) throw new ApiError(409, 'correlativo_agotado', 'Se agotó el correlativo de la regional y gestión.');
  return `${prefijo}${String(siguienteNumero).padStart(6, '0')}`;
}

async function generarSiguienteCodigoNtc(tx, { regional = 'LP', gestion = new Date().getFullYear() } = {}) {
  const reg = normalizarSiglaRegional(regional);
  const yy = String(gestion).slice(-2);
  const prefijo = `NTC-${reg}-${yy}-`;

  // El correlativo pertenece a la regional/gestión, no a una empresa.
  // El bloqueo transaccional se libera al confirmar o revertir la declaración.
  await sqlCotizaciones(tx)`SELECT pg_advisory_xact_lock(hashtext(current_schema()), hashtext(${prefijo}))::text`;

  return obtenerSiguienteCodigoNtcPreliminar(tx, { regional: reg, gestion });
}

function extraerCodigoCut(planilla) {
  if (!planilla) return null;
  if (planilla.codigoTramite && !planilla.codigoTramite.startsWith('MORA-')) return String(planilla.codigoTramite).trim();
  if (planilla.codigoCut) return String(planilla.codigoCut).trim();
  const obs = String(planilla.observaciones || '');
  const matchNtc = obs.match(/\b(NTC-[A-Z]{2}-\d{2}-\d{6})\b/i);
  if (matchNtc) return matchNtc[1].toUpperCase();
  const matchCut = obs.match(/\b(CUT-\d{4}-\d{2}-\d{4,})\b/i);
  if (matchCut) return matchCut[1].toUpperCase();
  const matchCot = obs.match(/\b(COT-01-[A-Z0-9-]+)\b/i);
  if (matchCot) return matchCot[1].toUpperCase();
  if (planilla.estado === 'EN_MORA' || !planilla.presentadaEn) return null;
  const reg = normalizarSiglaRegional(planilla.regional || planilla.regionalMora || 'LP');
  const yy = String(planilla.periodoGestion || new Date().getFullYear()).slice(-2);
  return `NTC-${reg}-${yy}-${String(planilla.id || 0).padStart(6, '0')}`;
}

function limpiarObservacionesInternas(texto) {
  if (!texto) return null;
  const sinJson = String(texto).replace(/\n?LIQUIDACION_PORTAL:[\s\S]*$/i, '').trim();
  if (!sinJson) return null;
  if (/^Declaración Digital SIAT\/En Línea/i.test(sinJson) && /Hash:/i.test(sinJson)) {
    return null;
  }
  return sinJson;
}

function extraerMotivoRechazo(planilla) {
  if (!planilla) return null;
  const directo =
    planilla.motivoRechazo ||
    planilla.motivosRechazo ||
    planilla.observacionRechazo ||
    planilla.justificacionRechazo;
  if (directo && String(directo).trim()) {
    return String(directo).trim();
  }
  const estado = String(planilla.estado || '').toUpperCase();
  if (!ESTADOS_RECHAZO.has(estado)) return null;
  const limpio = limpiarObservacionesInternas(planilla.observaciones);
  return limpio || 'Planilla observada en revisión documental. Corrija los datos y vuelva a presentarla.';
}

async function obtenerPeriodosSugeridos(empresaId, ahora = new Date(), db = prisma) {
  const id = Number(empresaId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, 'empresa_invalida', 'El identificador de empresa debe ser un entero positivo.');
  }

  const empresa = await db.empresa.findUnique({
    where: { id },
    select: { id: true, razonSocial: true, nit: true, fechaAfiliacion: true },
  });
  if (!empresa) {
    throw new ApiError(404, 'empresa_no_encontrada', `No existe la empresa con ID ${id}`);
  }

  const [planillasRaw, matricesRaw] = await Promise.all([
    db.planillaSalarios.findMany({
      where: { empresaId: id },
      orderBy: [{ periodoGestion: 'asc' }, { periodoMes: 'asc' }],
      include: { declaracionesGestion: { orderBy: [{ recibidoEn: 'desc' }, { id: 'desc' }], take: 1, select: { decision: { select: { motivo: true } } } } },
    }),
    db.matrizControlAportes.findMany({
      where: { empresaId: id },
      orderBy: [{ periodoGestion: 'asc' }, { periodoMes: 'asc' }],
    }),
  ]);

  const planillas = Array.isArray(planillasRaw) ? planillasRaw.map(p => ({ ...p, motivoRechazo: p.declaracionesGestion?.[0]?.decision?.motivo || p.motivoRechazo })) : [];
  const matrices = Array.isArray(matricesRaw) ? matricesRaw : [];

  const hoyIso = diaLocalBolivia(ahora);
  const hoyGestion = Number(hoyIso.slice(0, 4));
  const hoyMes = Number(hoyIso.slice(5, 7));
  const hoyIdx = aIndicePeriodo(hoyGestion, hoyMes);

  const planillasPorPeriodo = new Map();
  for (const p of planillas) {
    planillasPorPeriodo.set(clavePeriodo(p.periodoGestion, p.periodoMes), p);
  }
  const matricesPorPeriodo = new Map();
  for (const m of matrices) {
    matricesPorPeriodo.set(clavePeriodo(m.periodoGestion, m.periodoMes), m);
  }

  let earliestUnregularizedIdx = null;
  let latestRegularizedIdx = null;

  for (const p of planillas) {
    const idx = aIndicePeriodo(p.periodoGestion, p.periodoMes);
    const est = String(p.estado || '').toUpperCase();
    if (ESTADOS_INMUTABLES.has(est)) {
      latestRegularizedIdx = latestRegularizedIdx === null ? idx : Math.max(latestRegularizedIdx, idx);
    } else {
      earliestUnregularizedIdx = earliestUnregularizedIdx === null ? idx : Math.min(earliestUnregularizedIdx, idx);
    }
  }

  for (const m of matrices) {
    const idx = aIndicePeriodo(m.periodoGestion, m.periodoMes);
    const est = String(m.estadoAporte || '').toUpperCase();
    if (ESTADOS_MATRIZ_REGULARIZADOS.has(est)) {
      latestRegularizedIdx = latestRegularizedIdx === null ? idx : Math.max(latestRegularizedIdx, idx);
    } else {
      earliestUnregularizedIdx = earliestUnregularizedIdx === null ? idx : Math.min(earliestUnregularizedIdx, idx);
    }
  }

  let inicioIdx;
  if (latestRegularizedIdx !== null && earliestUnregularizedIdx !== null) {
    inicioIdx = Math.min(earliestUnregularizedIdx, latestRegularizedIdx + 1);
  } else if (latestRegularizedIdx !== null) {
    inicioIdx = latestRegularizedIdx + 1;
  } else if (earliestUnregularizedIdx !== null) {
    inicioIdx = earliestUnregularizedIdx;
  } else {
    const afIso = fechaCivilIso(empresa.fechaAfiliacion);
    if (afIso) {
      const afIdx = aIndicePeriodo(Number(afIso.slice(0, 4)), Number(afIso.slice(5, 7)));
      inicioIdx = Math.min(afIdx, hoyIdx);
    } else {
      inicioIdx = hoyIdx;
    }
  }

  const limiteInferiorVisibles = Math.min(inicioIdx, hoyIdx);
  const periodosBase = [];

  for (let idx = limiteInferiorVisibles; idx <= hoyIdx; idx++) {
    const { gestion, mes } = desdeIndicePeriodo(idx);
    const key = clavePeriodo(gestion, mes);
    const p = planillasPorPeriodo.get(key) || null;
    const m = matricesPorPeriodo.get(key) || null;

    const fechaLimite = calcularFechaLimiteCalendario(gestion, mes);
    const diasVencidos = hoyIso > fechaLimite ? Math.max(0, diasEntreIso(fechaLimite, hoyIso)) : 0;

    const estadoP = p ? String(p.estado || '').toUpperCase() : null;
    const estadoM = m ? String(m.estadoAporte || '').toUpperCase() : null;

    let estadoPeriodo;
    let cubiertoParaSiguiente = false;
    let editable = false;

    if (m && estadoM === 'EN_CONVENIO') {
      estadoPeriodo = 'EN_CONVENIO';
      cubiertoParaSiguiente = true;
    } else if (p && ESTADOS_INMUTABLES.has(estadoP) && m && Number(m.montoAdeudado) > 0) {
      estadoPeriodo = 'SALDO_PENDIENTE';
      cubiertoParaSiguiente = true;
    } else if (p && ESTADOS_INMUTABLES.has(estadoP)) {
      estadoPeriodo = 'APROBADA';
      cubiertoParaSiguiente = true;
    } else if (m && ESTADOS_MATRIZ_REGULARIZADOS.has(estadoM)) {
      estadoPeriodo = 'VIGENTE';
      cubiertoParaSiguiente = true;
    } else if (p && ESTADOS_RECHAZO.has(estadoP)) {
      estadoPeriodo = estadoP === 'RECHAZADA' ? 'RECHAZADA' : 'OBSERVADA';
      cubiertoParaSiguiente = false;
      editable = true;
    } else if (p && ESTADOS_EN_REVISION.has(estadoP)) {
      const esPlanillaEndeudamiento = String(p.observaciones || '').toUpperCase().includes('PLANILLA ENDEUDAMIENTO');
      if (esPlanillaEndeudamiento) {
        estadoPeriodo = 'PENDIENTE_CONVENIO';
        cubiertoParaSiguiente = false;
      } else {
        estadoPeriodo = 'PRESENTADA';
        cubiertoParaSiguiente = true;
      }
    } else if (p && estadoP === 'BORRADOR') {
      estadoPeriodo = 'BORRADOR';
      cubiertoParaSiguiente = true;
      editable = true;
    } else if (estadoM === 'EN_MORA' || diasVencidos > 0) {
      estadoPeriodo = 'EN_MORA';
      editable = true;
    } else if (gestion === hoyGestion && mes === hoyMes) {
      estadoPeriodo = 'EN_CURSO';
      editable = true;
    } else {
      estadoPeriodo = 'PENDIENTE';
      editable = true;
    }

    periodosBase.push({
      idx,
      clave: key,
      gestion,
      mes,
      nombreMes: NOMBRES_MESES[mes - 1],
      label: `${NOMBRES_MESES[mes - 1]} ${gestion}`,
      estadoPeriodo,
      estadoPlanilla: estadoP,
      estadoMatriz: estadoM,
      fechaLimite,
      diasVencidos,
      codigoTramite: p ? extraerCodigoCut(p) : null,
      motivoRechazo: p ? extraerMotivoRechazo(p) : null,
      cubiertoParaSiguiente,
      editableBase: editable,
    });
  }

  const primeroRechazado = periodosBase.find((item) => ESTADOS_RECHAZO.has(item.estadoPeriodo)) || null;
  const primeroNoCubierto = periodosBase.find((item) => !item.cubiertoParaSiguiente) || null;
  const primerBorrador = periodosBase.find((item) => item.estadoPeriodo === 'BORRADOR') || null;
  const saldosPendientes = periodosBase.filter((item) => item.estadoPeriodo === 'SALDO_PENDIENTE');

  const periodoObjetivo = primeroRechazado || primeroNoCubierto || primerBorrador || null;

  let enMoraCount = 0;
  let pendientesCount = 0;
  let rechazadasCount = 0;
  let rechazadasSoloCount = 0;
  let observadasCount = 0;

  const periodos = periodosBase.map((item) => {
    if (item.estadoPeriodo === 'EN_MORA') enMoraCount++;
    if (item.estadoPeriodo === 'PENDIENTE' || item.estadoPeriodo === 'EN_CURSO') pendientesCount++;
    if (ESTADOS_RECHAZO.has(item.estadoPeriodo)) {
      rechazadasCount++;
      if (item.estadoPeriodo === 'RECHAZADA') rechazadasSoloCount++;
      if (item.estadoPeriodo === 'OBSERVADA') observadasCount++;
    }

    const esObjetivo = Boolean(periodoObjetivo && item.clave === periodoObjetivo.clave);
    let habilitado = false;
    let motivoBloqueo = null;

    if (item.estadoPeriodo === 'EN_CONVENIO') {
      habilitado = false;
      motivoBloqueo = 'Incluido en Plan de Pagos vigente (no editable). Puede continuar declarando los meses posteriores normalmente.';
    } else if (item.estadoPeriodo === 'SALDO_PENDIENTE') {
      motivoBloqueo = 'Pago con saldo pendiente. Complete el importe con la boleta complementaria en ventanilla.';
    } else if (item.estadoPeriodo === 'APROBADA' || item.estadoPeriodo === 'VIGENTE') {
      habilitado = false;
      motivoBloqueo = 'Período aprobado e inmutable.';
    } else if (item.estadoPeriodo === 'PENDIENTE_CONVENIO') {
      habilitado = false;
      motivoBloqueo = 'Planilla de endeudamiento recibida (sin COT-01). Debe pagar el 30% y suscribir su Plan de Pagos en Cotizaciones antes de declarar meses posteriores.';
    } else if (item.estadoPeriodo === 'PRESENTADA') {
      habilitado = false;
      motivoBloqueo = 'Declaración presentada en revisión en Ventanilla CSC.';
    } else if (primeroRechazado) {
      if (item.clave === primeroRechazado.clave) {
        habilitado = true;
      } else {
        habilitado = false;
        motivoBloqueo = `Debe corregir y re-enviar primero el período rechazado/observado (${primeroRechazado.label}).`;
      }
    } else if (item.estadoPeriodo === 'BORRADOR') {
      habilitado = true;
    } else if (primeroNoCubierto) {
      if (item.clave === primeroNoCubierto.clave) {
        habilitado = true;
      } else {
        habilitado = false;
        motivoBloqueo = `Correlatividad obligatoria: declare primero ${primeroNoCubierto.label}.`;
      }
    }

    return {
      gestion: item.gestion,
      mes: item.mes,
      nombreMes: item.nombreMes,
      label: item.label,
      estadoPeriodo: item.estadoPeriodo,
      estadoPlanilla: item.estadoPlanilla,
      estadoMatriz: item.estadoMatriz === 'COACTIVO' ? null : item.estadoMatriz,
      fechaLimite: item.fechaLimite,
      diasVencidos: item.diasVencidos,
      codigoTramite: item.codigoTramite,
      motivoRechazo: item.motivoRechazo,
      habilitado,
      esSugerido: esObjetivo,
      motivoBloqueo,
    };
  });

  let motivoSugerencia = 'AL_DIA_SIN_PENDIENTES';
  let mensajeResumen = `Su empresa está al día hasta ${NOMBRES_MESES[hoyMes - 1]} ${hoyGestion}. No tiene declaraciones pendientes.`;

  if (primeroRechazado) {
    motivoSugerencia = 'RECHAZO_PRIORITARIO';
    mensajeResumen = primeroRechazado.estadoPeriodo === 'RECHAZADA'
      ? `El período ${primeroRechazado.label} fue rechazado en Gestión de Planillas. Vuelva a declarar ese período antes de continuar con otros meses.`
      : `El período ${primeroRechazado.label} fue observado en revisión documental. Subsane las observaciones y re-envíelo antes de continuar con otros períodos.`;
  } else if (primeroNoCubierto) {
    if (primeroNoCubierto.estadoPeriodo === 'EN_MORA') {
      motivoSugerencia = 'MORA_MAS_ANTIGUA';
      mensajeResumen = `Tiene ${enMoraCount} período(s) vencido(s). Por correlatividad, debe declarar primero ${primeroNoCubierto.label}.`;
    } else if (primeroNoCubierto.estadoPeriodo === 'PENDIENTE') {
      motivoSugerencia = 'PENDIENTE_EN_PLAZO';
      mensajeResumen = `Empresa sin mora acumulada. Corresponde declarar el período pendiente ${primeroNoCubierto.label} (vence el ${primeroNoCubierto.fechaLimite}).`;
    } else {
      motivoSugerencia = 'PERIODO_EN_CURSO';
      mensajeResumen = `Empresa al día. Período en curso disponible para declarar: ${primeroNoCubierto.label}.`;
    }
  } else if (primerBorrador) {
    motivoSugerencia = 'BORRADOR_ABIERTO';
    mensajeResumen = `Tiene una pre-declaración en borrador para ${primerBorrador.label} pendiente de envío definitivo.`;
  }
  if (saldosPendientes.length) {
    motivoSugerencia = 'SALDO_PENDIENTE';
    mensajeResumen = `Tiene ${saldosPendientes.length} período(s) aprobado(s) con saldo pendiente de pago. Consulte las boletas complementarias en Mis declaraciones.${periodoObjetivo ? ` Próximo período para declarar: ${periodoObjetivo.label}.` : ''}`;
  }

  return {
    empresaId: id,
    fechaConsulta: hoyIso,
    mesActualCivil: {
      gestion: hoyGestion,
      mes: hoyMes,
      label: `${NOMBRES_MESES[hoyMes - 1]} ${hoyGestion}`,
    },
    alDia: enMoraCount === 0 && rechazadasCount === 0 && saldosPendientes.length === 0,
    sinPendientes: !periodoObjetivo && saldosPendientes.length === 0,
    tieneRechazos: rechazadasCount > 0,
    enMoraCount,
    pendientesCount,
    rechazadasCount,
    rechazadasSoloCount,
    observadasCount,
    periodoSugerido: periodoObjetivo
      ? {
          gestion: periodoObjetivo.gestion,
          mes: periodoObjetivo.mes,
          estadoPeriodo: periodoObjetivo.estadoPeriodo,
          label: periodoObjetivo.label,
          fechaLimite: periodoObjetivo.fechaLimite,
          diasVencidos: periodoObjetivo.diasVencidos,
          motivoRechazo: periodoObjetivo.motivoRechazo || null,
        }
      : null,
    motivoSugerencia,
    mensajeResumen,
    periodos,
  };
}

function validarSeleccionConjunta(diagnostico, periodos) {
  const pendientes = new Set(['EN_MORA', 'PENDIENTE', 'EN_CURSO']);
  const seleccion = new Set(periodos.map(p => clavePeriodo(p.gestion, p.mes)));
  const registros = diagnostico.periodos.filter(p => seleccion.has(clavePeriodo(p.gestion, p.mes)));
  if (!registros.length || registros.length !== seleccion.size) {
    throw new ApiError(400, 'periodo_invalido', 'Seleccione períodos disponibles en el historial de la empresa.');
  }
  const omitidos = diagnostico.periodos.filter(p => pendientes.has(p.estadoPeriodo) && !seleccion.has(clavePeriodo(p.gestion, p.mes)));
  for (const periodo of registros) {
    if (periodo.habilitado) continue;
    if (diagnostico.tieneRechazos || !pendientes.has(periodo.estadoPeriodo) ||
        omitidos.some(p => aIndicePeriodo(p.gestion, p.mes) < aIndicePeriodo(periodo.gestion, periodo.mes))) {
      throw new ApiError(400, 'regla_correlatividad', periodo.motivoBloqueo || 'Por correlatividad, incluya primero los períodos pendientes anteriores.');
    }
  }
}

async function validarPeriodoDeclarablePortal(empresaId, gestion, mes, ahora = new Date(), db = prisma) {
  const diagnostico = await obtenerPeriodosSugeridos(empresaId, ahora, db);
  const targetIdx = aIndicePeriodo(gestion, mes);
  const actualIdx = aIndicePeriodo(diagnostico.mesActualCivil.gestion, diagnostico.mesActualCivil.mes);

  if (targetIdx > actualIdx) {
    throw new ApiError(
      400,
      'periodo_futuro',
      `No se puede declarar un período futuro (${NOMBRES_MESES[mes - 1]} ${gestion}). El máximo permitido es ${diagnostico.mesActualCivil.label}.`
    );
  }

  const registro = diagnostico.periodos.find((p) => p.gestion === gestion && p.mes === mes) || null;
  if (registro) {
    if (registro.estadoPeriodo === 'APROBADA' || registro.estadoPeriodo === 'VIGENTE') {
      throw new ApiError(
        400,
        'planilla_ya_aprobada',
        `La planilla del período ${mes}/${gestion} ya fue APROBADA en ventanilla y no puede modificarse.`
      );
    }
    if (registro.estadoPeriodo === 'PRESENTADA') {
      throw new ApiError(
        409,
        'planilla_en_revision',
        `La planilla del período ${mes}/${gestion} ya fue PRESENTADA y se encuentra en revisión. Solo puede modificarse si es observada o rechazada.`
      );
    }
    if (!registro.habilitado) {
      throw new ApiError(
        400,
        'regla_correlatividad',
        registro.motivoBloqueo || 'Regla de Correlatividad: existe un período anterior pendiente o rechazado.'
      );
    }
    return diagnostico;
  }

  if (diagnostico.periodoSugerido && (diagnostico.periodoSugerido.gestion !== gestion || diagnostico.periodoSugerido.mes !== mes)) {
    throw new ApiError(
      400,
      'regla_correlatividad',
      `Regla de Correlatividad: primero debe regularizar el período ${diagnostico.periodoSugerido.label}.`
    );
  }

  return diagnostico;
}

async function sincronizarMatrizPortalTx(tx, { empresaId, periodoGestion, periodoMes, planillaSalariosId, montoAdeudado, observacion }) {
  if (!tx.matrizControlAportes?.upsert) return;
  const fechaLimiteIso = calcularFechaLimiteCalendario(periodoGestion, periodoMes);
  const estaVencida = diaLocalBolivia() > fechaLimiteIso;
  const matrizPrevia = tx.matrizControlAportes?.findUnique
    ? await tx.matrizControlAportes.findUnique({
        where: { empresaId_periodoGestion_periodoMes: { empresaId, periodoGestion, periodoMes } },
      })
    : null;

  const estadoAporte =
    matrizPrevia?.estadoAporte === 'VIGENTE'
      ? 'VIGENTE'
      : matrizPrevia?.estadoAporte === 'EN_MORA' || estaVencida
      ? 'EN_MORA'
      : 'PENDIENTE';

  await tx.matrizControlAportes.upsert({
    where: { empresaId_periodoGestion_periodoMes: { empresaId, periodoGestion, periodoMes } },
    create: {
      empresaId,
      periodoGestion,
      periodoMes,
      estadoAporte,
      fechaVencimiento: new Date(`${fechaLimiteIso}T00:00:00.000Z`),
      planillaSalariosId,
      montoAdeudado,
      observaciones: observacion,
    },
    update: {
      estadoAporte,
      ...(matrizPrevia?.estadoAporte === 'VIGENTE'
        ? {}
        : { fechaVencimiento: new Date(`${fechaLimiteIso}T00:00:00.000Z`) }),
      planillaSalariosId,
      montoAdeudado,
      observaciones: observacion,
    },
  });
}

module.exports = {
  NOMBRES_MESES,
  ESTADOS_RECHAZO,
  ESTADOS_EN_REVISION,
  ESTADOS_INMUTABLES,
  ESTADOS_MATRIZ_REGULARIZADOS,
  MAPA_REGIONALES,
  diaLocalBolivia,
  fechaCivilIso,
  normalizarSiglaRegional,
  obtenerSiguienteCodigoNtcPreliminar,
  generarSiguienteCodigoNtc,
  calcularFechaLimiteCalendario,
  extraerCodigoCut,
  extraerMotivoRechazo,
  obtenerPeriodosSugeridos,
  validarSeleccionConjunta,
  validarPeriodoDeclarablePortal,
  sincronizarMatrizPortalTx,
};
