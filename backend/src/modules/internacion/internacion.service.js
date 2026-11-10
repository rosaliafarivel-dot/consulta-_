const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { porCi } = require('../../utils/filtro-ci');
const hl7Service = require('../hl7/hl7.service');

// Registros importados o creados por flujos anteriores usan estos estados
// mientras el paciente todavía ocupa una cama.
const ESTADOS_INTERNACION_ACTIVA = ['activa', 'internado', 'pendiente_alta'];

async function listarCamas() {
  const registros = await prisma.cama.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapCama);
}

async function listarPacientes(filtro = {}) {
  const registros = await prisma.pacienteInternado.findMany({
    where: porCi(filtro),
    orderBy: { id: 'asc' },
  });
  return registros.map(mapPaciente);
}

async function actualizarDatosCuaderno(id, cambios = {}) {
  const pacienteId = Number(id);
  const actual = await prisma.pacienteInternado.findUnique({ where: { id: pacienteId } });
  if (!actual) throw new ApiError(404, 'paciente_no_encontrado', 'El paciente internado no existe');
  const data = {};
  for (const campo of ['asegurado', 'beneficiario', 'distrito', 'observacionesCuaderno', 'diagnosticoEgreso']) {
    if (cambios[campo] !== undefined) data[campo] = String(cambios[campo] ?? '').trim() || null;
  }
  if (cambios.horaIngreso !== undefined) {
    const hora = String(cambios.horaIngreso ?? '').trim();
    if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new ApiError(400, 'datos_invalidos', 'La hora de ingreso debe tener formato HH:mm');
    data.horaIngreso = hora;
  }
  return mapPaciente(await prisma.pacienteInternado.update({ where: { id: pacienteId }, data }));
}

async function crearDesdeEmergencia({ nombre, ci, asegurado, beneficiario, distrito, horaIngreso, observacionesCuaderno, medico, diagnostico, camaId, observacionId, triajeId }) {
  const cama = await prisma.cama.findUnique({ where: { id: Number(camaId) } });
  if (!cama) {
    throw new ApiError(404, 'cama_no_encontrada', 'La cama no existe');
  }

  const creado = await prisma.$transaction(async (tx) => {
    // Verificación y actualización atómicas: si dos admisiones concurrentes apuntan a la
    // misma cama, solo una de las updateMany afecta una fila (count === 1); la otra ve
    // count === 0 y aborta antes de crear el PacienteInternado, evitando doble ocupación.
    const resultado = await tx.cama.updateMany({
      where: { id: cama.id, estado: 'disponible' },
      data: { estado: 'ocupada' },
    });
    if (resultado.count === 0) {
      throw new ApiError(409, 'cama_ocupada', 'La cama seleccionada no está disponible');
    }

    const pacienteCreado = await tx.pacienteInternado.create({
      data: {
        nombre,
        ci,
        asegurado: asegurado || null,
        beneficiario: beneficiario || null,
        distrito: distrito || null,
        edad: 0,
        cama: cama.numero,
        servicio: cama.servicio,
        medico,
        diagnostico,
        fechaIngreso: new Date(),
        horaIngreso: horaIngreso || new Date().toTimeString().slice(0, 5),
        observacionesCuaderno: observacionesCuaderno || null,
        diasInternado: 0,
        estado: 'activa',
        camaId: cama.id,
        observacionId: observacionId ? Number(observacionId) : null,
        triajeId: triajeId ? Number(triajeId) : null,
      },
    });

    // Si el paciente viene de Observación (Emergencias), esa admisión cuenta como
    // su alta de observación — cierra el ciclo en lugar de dejarlo huérfano.
    if (observacionId) {
      await tx.pacienteObservacion.update({
        where: { id: Number(observacionId) },
        data: { dadoDeAlta: true, fechaAlta: new Date() },
      });
    }

    return pacienteCreado;
  });

  hl7Service.generarAdtA01Internacion(mapPaciente(creado)).catch(() => {});
  return mapPaciente(creado);
}

/**
 * Crea una internación directa (no proveniente de Emergencias): ocupa la cama y
 * abre el registro de PacienteInternado. Antes esta pantalla ("Nuevo Ingreso" en
 * /internacion/ingresos) solo fingía guardar en memoria.
 */
async function crearIngresoDirecto({ nombre, ci, asegurado, beneficiario, distrito, fechaIngreso, horaIngreso, observacionesCuaderno, edad, camaId, medico, diagnostico }) {
  const fecha = fechaIngreso ? new Date(`${fechaIngreso}T00:00:00.000Z`) : new Date();
  if (Number.isNaN(fecha.getTime())) throw new ApiError(400, 'datos_invalidos', 'La fecha de ingreso no es válida');
  const hora = String(horaIngreso ?? new Date().toTimeString().slice(0, 5)).trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new ApiError(400, 'datos_invalidos', 'La hora de ingreso debe tener formato HH:mm');
  const cama = await prisma.cama.findUnique({ where: { id: Number(camaId) } });
  if (!cama) {
    throw new ApiError(404, 'cama_no_encontrada', 'La cama no existe');
  }

  const creado = await prisma.$transaction(async (tx) => {
    // Mismo patrón atómico check-and-update que crearDesdeEmergencia: evita que dos
    // ingresos directos concurrentes ocupen la misma cama.
    const resultado = await tx.cama.updateMany({
      where: { id: cama.id, estado: 'disponible' },
      data: { estado: 'ocupada' },
    });
    if (resultado.count === 0) {
      throw new ApiError(409, 'cama_ocupada', 'La cama seleccionada no está disponible');
    }

    return tx.pacienteInternado.create({
      data: {
        nombre,
        ci,
        asegurado: asegurado || null,
        beneficiario: beneficiario || null,
        distrito: distrito || null,
        edad: Number(edad) || 0,
        cama: cama.numero,
        servicio: cama.servicio,
        medico,
        diagnostico,
        fechaIngreso: fecha,
        horaIngreso: hora,
        observacionesCuaderno: observacionesCuaderno || null,
        diasInternado: 0,
        estado: 'activa',
        camaId: cama.id,
      },
    });
  });

  hl7Service.generarAdtA01Internacion(mapPaciente(creado)).catch(() => {});
  return mapPaciente(creado);
}

/** Procesa una solicitud de alta: libera la cama y cierra el registro de internación. */
async function procesarAlta(id, { epicrisis, tipoAlta, condicionEgreso, indicaciones, diagnosticoEgreso }) {
  const solicitud = await prisma.solicitudAlta.findUnique({ where: { id: Number(id) } });
  if (!solicitud) {
    throw new ApiError(404, 'solicitud_no_encontrada', 'La solicitud de alta no existe');
  }
  if (solicitud.estadoAlta === 'procesada') {
    throw new ApiError(409, 'ya_procesada', 'La solicitud de alta ya fue procesada');
  }

  // solicitud.pacienteId apunta a `personas`, no a `pacientes_internados`;
  // ambos IDs pertenecen a tablas distintas. Resolver siempre el ingreso activo
  // por CI y usar la cama como respaldo para solicitudes antiguas sin CI.
  const paciente = (solicitud.ci
    ? await prisma.pacienteInternado.findFirst({ where: { ci: solicitud.ci, estado: { in: ESTADOS_INTERNACION_ACTIVA } } })
    : null) || await prisma.pacienteInternado.findFirst({ where: { cama: solicitud.cama, estado: { in: ESTADOS_INTERNACION_ACTIVA } } });

  if (!paciente) {
    throw new ApiError(409, 'paciente_internado_no_encontrado',
      `No se encontró una internación activa para ${solicitud.nombre} (CI ${solicitud.ci}, cama ${solicitud.cama}). No se procesó el alta.`);
  }

  let cama = paciente.camaId
    ? await prisma.cama.findUnique({ where: { id: paciente.camaId }, select: { id: true, estado: true } })
    : null;
  if (!cama) {
    // Hay camas con el mismo número en servicios distintos y algunos registros
    // antiguos no guardan camaId. Priorizar número + servicio y, si se repite,
    // elegir la única que esté ocupada. Nunca actualizar una coincidencia al azar.
    let candidatas = await prisma.cama.findMany({
      where: { numero: paciente.cama, servicio: paciente.servicio },
      select: { id: true, estado: true },
    });
    if (candidatas.length !== 1) {
      const ocupadas = candidatas.filter((c) => c.estado === 'ocupada');
      if (ocupadas.length === 1) candidatas = ocupadas;
    }
    if (candidatas.length !== 1 && candidatas.length === 0) {
      candidatas = await prisma.cama.findMany({
        where: { numero: paciente.cama, estado: 'ocupada' },
        select: { id: true, estado: true },
      });
    }
    if (candidatas.length === 1) cama = candidatas[0];
  }
  if (!cama) {
    throw new ApiError(409, 'cama_no_encontrada',
      `No se encontró la cama ${paciente.cama} de ${paciente.nombre}. No se procesó el alta.`);
  }

  const ahora = new Date();
  const operaciones = [
    prisma.solicitudAlta.update({
      where: { id: solicitud.id },
      data: { estadoAlta: 'procesada', epicrisis, tipoAlta, condicionEgreso, indicaciones, fechaProcesada: ahora },
    }),
  ];

  operaciones.push(
    prisma.pacienteInternado.update({
      where: { id: paciente.id },
      data: { estado: tipoAlta || 'alta_medica', fechaAlta: ahora, diagnosticoEgreso: diagnosticoEgreso || epicrisis || null },
    }),
  );
  // Conserva estados de restricción (aislamiento/mantenimiento); solo una cama
  // que estaba ocupada pasa a disponible. Una cama ya disponible queda igual.
  if (cama.estado === 'ocupada') {
    operaciones.push(prisma.cama.update({ where: { id: cama.id }, data: { estado: 'disponible' } }));
  }

  const [solicitudActualizada] = await prisma.$transaction(operaciones);
  return mapSolicitudAlta(solicitudActualizada);
}

async function listarEvoluciones(pacienteId) {
  const registros = await prisma.evolucionMedica.findMany({
    where: { pacienteId: Number(pacienteId) },
    orderBy: { id: 'asc' },
  });
  return registros.map(mapEvolucion);
}

/**
 * Registra una evolución médica (nota SOAP) para un paciente internado.
 * Antes esta pantalla ("Nueva Evolución" en /internacion/evolucion) solo fingía guardar en memoria.
 */
async function crearEvolucion({ pacienteId, medico, subjetivo, objetivo, plan }) {
  const paciente = await prisma.pacienteInternado.findUnique({ where: { id: Number(pacienteId) } });
  if (!paciente) {
    throw new ApiError(404, 'paciente_no_encontrado', 'El paciente internado no existe');
  }
  const ahora = new Date();
  const creado = await prisma.evolucionMedica.create({
    data: {
      pacienteId: paciente.id,
      fecha: ahora,
      hora: ahora.toTimeString().slice(0, 5),
      medico: medico || paciente.medico,
      subjetivo,
      objetivo,
      plan,
    },
  });
  return mapEvolucion(creado);
}

async function listarDietas() {
  const registros = await prisma.asignacionDieta.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapDieta);
}

async function actualizarDieta(id, { dieta, restricciones, usuario }) {
  const actual = await prisma.asignacionDieta.findUnique({ where: { id: Number(id) } });
  if (!actual) {
    throw new ApiError(404, 'dieta_no_encontrada', 'La asignación de dieta no existe');
  }

  const partes = [];
  if (dieta !== undefined && dieta !== actual.dieta) partes.push(`dieta cambiada de '${actual.dieta}' a '${dieta}'`);
  if (restricciones !== undefined && restricciones !== actual.restricciones) partes.push(`restricciones cambiadas de '${actual.restricciones}' a '${restricciones}'`);

  if (!partes.length) return mapDieta(actual);

  const ahora = new Date();
  const entrada = {
    fecha: ahora.toISOString().slice(0, 10),
    hora: ahora.toTimeString().slice(0, 5),
    usuario: usuario ?? 'Usuario del sistema',
    detalle: partes.join('; '),
  };

  const actualizada = await prisma.asignacionDieta.update({
    where: { id: Number(id) },
    data: {
      dieta: dieta ?? actual.dieta,
      restricciones: restricciones ?? actual.restricciones,
      desde: ahora,
      historial: [...(actual.historial ?? []), entrada],
    },
  });

  return mapDieta(actualizada);
}

async function listarKardex() {
  const registros = await prisma.kardexPaciente.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapKardex);
}

async function actualizarKardexItem(pacienteId, medicamentoIndex, cambios, usuario) {
  const paciente = await prisma.kardexPaciente.findUnique({ where: { id: Number(pacienteId) } });
  const medicamentos = paciente?.medicamentos ?? [];
  const item = medicamentos[Number(medicamentoIndex)];
  if (!paciente || !item) {
    throw new ApiError(404, 'item_no_encontrado', 'El paciente o el ítem de kardex no existe');
  }

  const partes = [];
  if (cambios.dosis !== undefined && cambios.dosis !== item.dosis) partes.push(`dosis de '${item.dosis}' a '${cambios.dosis}'`);
  if (cambios.via !== undefined && cambios.via !== item.via) partes.push(`vía de '${item.via}' a '${cambios.via}'`);
  if (cambios.manana !== undefined && cambios.manana !== item.manana) partes.push(`turno mañana ${cambios.manana ? 'activado' : 'desactivado'}`);
  if (cambios.tarde !== undefined && cambios.tarde !== item.tarde) partes.push(`turno tarde ${cambios.tarde ? 'activado' : 'desactivado'}`);
  if (cambios.noche !== undefined && cambios.noche !== item.noche) partes.push(`turno noche ${cambios.noche ? 'activado' : 'desactivado'}`);
  if (cambios.observaciones !== undefined && cambios.observaciones !== item.observaciones) partes.push('observaciones actualizadas');

  if (!partes.length) return mapKardex(paciente);

  const ahora = new Date();
  const entrada = {
    fecha: ahora.toISOString().slice(0, 10),
    hora: ahora.toTimeString().slice(0, 5),
    usuario: usuario ?? 'Usuario del sistema',
    detalle: partes.join('; '),
  };

  const itemActualizado = { ...item, ...cambios, historial: [...(item.historial ?? []), entrada] };
  const nuevosMedicamentos = medicamentos.map((m, i) => (i === Number(medicamentoIndex) ? itemActualizado : m));

  const actualizado = await prisma.kardexPaciente.update({
    where: { id: Number(pacienteId) },
    data: { medicamentos: nuevosMedicamentos },
  });

  return mapKardex(actualizado);
}

async function listarSolicitudesAlta() {
  const registros = await prisma.solicitudAlta.findMany({ where: { estadoAlta: 'pendiente' }, orderBy: { id: 'asc' } });
  return registros.map(mapSolicitudAlta);
}

function mapCama(c) {
  return {
    cms_id: c.id,
    cms_numero: c.numero,
    cms_servicio: c.servicio,
    cms_tipo: c.tipo,
    cms_establecimiento_id: c.establecimientoId,
    cms_piso: c.piso,
    cms_sala: c.sala,
    cms_estado: c.estado,
  };
}

function mapPaciente(p) {
  return {
    id: p.id,
    nombre: p.nombre,
    ci: p.ci,
    asegurado: p.asegurado ?? '',
    beneficiario: p.beneficiario ?? '',
    distrito: p.distrito ?? '',
    edad: p.edad,
    cama: p.cama,
    servicio: p.servicio,
    medico: p.medico,
    diagnostico: p.diagnostico,
    fechaIngreso: p.fechaIngreso.toISOString().slice(0, 10),
    horaIngreso: p.horaIngreso ?? '',
    diasInternado: p.diasInternado,
    estado: p.estado,
    camaId: p.camaId,
    observacionId: p.observacionId,
    triajeId: p.triajeId,
    fechaAlta: p.fechaAlta ? p.fechaAlta.toISOString() : null,
    diagnosticoEgreso: p.diagnosticoEgreso ?? '',
    observacionesCuaderno: p.observacionesCuaderno ?? '',
  };
}

function mapEvolucion(e) {
  return {
    id: e.id,
    pacienteId: e.pacienteId,
    fecha: e.fecha.toISOString().slice(0, 10),
    hora: e.hora,
    medico: e.medico,
    subjetivo: e.subjetivo,
    objetivo: e.objetivo,
    plan: e.plan,
  };
}

function mapDieta(d) {
  return {
    id: d.id,
    nombre: d.nombre,
    cama: d.cama,
    dieta: d.dieta,
    restricciones: d.restricciones,
    desde: d.desde.toISOString().slice(0, 10),
    historial: d.historial ?? [],
  };
}

function mapKardex(k) {
  return {
    id: k.id,
    nombre: k.nombre,
    cama: k.cama,
    diagnostico: k.diagnostico,
    medicamentos: k.medicamentos ?? [],
  };
}

function mapSolicitudAlta(s) {
  return {
    id: s.id,
    nombre: s.nombre,
    ci: s.ci,
    cama: s.cama,
    medico: s.medico,
    diagnostico: s.diagnostico,
    fechaIngreso: s.fechaIngreso.toISOString().slice(0, 10),
    diasInternado: s.diasInternado,
    estadoAlta: s.estadoAlta,
    pacienteId: s.pacienteId,
    epicrisis: s.epicrisis ?? undefined,
    tipoAlta: s.tipoAlta ?? undefined,
    condicionEgreso: s.condicionEgreso ?? undefined,
    indicaciones: s.indicaciones ?? undefined,
    fechaProcesada: s.fechaProcesada ? s.fechaProcesada.toISOString() : undefined,
  };
}

module.exports = {
  listarCamas,
  listarPacientes,
  actualizarDatosCuaderno,
  crearDesdeEmergencia,
  crearIngresoDirecto,
  listarEvoluciones,
  crearEvolucion,
  listarDietas,
  actualizarDieta,
  listarKardex,
  actualizarKardexItem,
  listarSolicitudesAlta,
  procesarAlta,
};
