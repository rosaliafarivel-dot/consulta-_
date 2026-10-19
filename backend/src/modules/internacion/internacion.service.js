const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { porCi } = require('../../utils/filtro-ci');
const hl7Service = require('../hl7/hl7.service');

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

async function crearDesdeEmergencia({ nombre, ci, medico, diagnostico, camaId, observacionId, triajeId }) {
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
        edad: 0,
        cama: cama.numero,
        servicio: cama.servicio,
        medico,
        diagnostico,
        fechaIngreso: new Date(),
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
async function crearIngresoDirecto({ nombre, ci, edad, camaId, medico, diagnostico }) {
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
        edad: Number(edad) || 0,
        cama: cama.numero,
        servicio: cama.servicio,
        medico,
        diagnostico,
        fechaIngreso: new Date(),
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
async function procesarAlta(id, { epicrisis, tipoAlta, condicionEgreso, indicaciones }) {
  const solicitud = await prisma.solicitudAlta.findUnique({ where: { id: Number(id) } });
  if (!solicitud) {
    throw new ApiError(404, 'solicitud_no_encontrada', 'La solicitud de alta no existe');
  }
  if (solicitud.estadoAlta === 'procesada') {
    throw new ApiError(409, 'ya_procesada', 'La solicitud de alta ya fue procesada');
  }

  const paciente = solicitud.pacienteId
    ? await prisma.pacienteInternado.findUnique({ where: { id: solicitud.pacienteId } })
    : await prisma.pacienteInternado.findFirst({ where: { ci: solicitud.ci, cama: solicitud.cama, estado: 'activa' } });

  const ahora = new Date();
  const advertencias = [];
  const operaciones = [
    prisma.solicitudAlta.update({
      where: { id: solicitud.id },
      data: { estadoAlta: 'procesada', epicrisis, tipoAlta, condicionEgreso, indicaciones, fechaProcesada: ahora },
    }),
  ];

  if (paciente) {
    operaciones.push(
      prisma.pacienteInternado.update({
        where: { id: paciente.id },
        data: { estado: tipoAlta || 'alta_medica', fechaAlta: ahora },
      })
    );
    // Preferir siempre la FK directa (camaId) para liberar la cama: la resolución
    // secundaria por número de cama es un mejor esfuerzo, no el camino principal —
    // así una cama nunca queda "ocupada" para siempre solo porque el número no calzó.
    if (paciente.camaId) {
      operaciones.push(prisma.cama.update({ where: { id: paciente.camaId }, data: { estado: 'disponible' } }));
    } else {
      const cama = await prisma.cama.findFirst({ where: { numero: paciente.cama } });
      if (cama) {
        operaciones.push(prisma.cama.update({ where: { id: cama.id }, data: { estado: 'disponible' } }));
      } else {
        advertencias.push(`No se pudo resolver la cama del paciente ${paciente.nombre} (cama '${paciente.cama}') para liberarla; requiere corrección manual.`);
        // eslint-disable-next-line no-console
        console.warn(`[internacion.procesarAlta] cama no resuelta para paciente ${paciente.id} (cama='${paciente.cama}'), la solicitud de alta se procesa igual`);
      }
    }
  }

  const [solicitudActualizada] = await prisma.$transaction(operaciones);
  const resultado = mapSolicitudAlta(solicitudActualizada);
  if (advertencias.length) {
    resultado.advertencias = advertencias;
  }
  return resultado;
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
  const registros = await prisma.solicitudAlta.findMany({ orderBy: { id: 'asc' } });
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
    edad: p.edad,
    cama: p.cama,
    servicio: p.servicio,
    medico: p.medico,
    diagnostico: p.diagnostico,
    fechaIngreso: p.fechaIngreso.toISOString().slice(0, 10),
    diasInternado: p.diasInternado,
    estado: p.estado,
    camaId: p.camaId,
    observacionId: p.observacionId,
    triajeId: p.triajeId,
    fechaAlta: p.fechaAlta ? p.fechaAlta.toISOString() : null,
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
