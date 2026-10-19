const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

// La lista vive en utils/sangre.js: la comparten este módulo y el padrón.
// Se conserva el nombre local para no tocar el resto del archivo.
const { GRUPOS_SANGUINEOS: TIPOS_SANGRE } = require('../../utils/sangre');
const COMPONENTES = ['sangre_total', 'plasma', 'plaquetas', 'globulos_rojos'];
const ESTADOS_SOLICITUD = ['pendiente', 'autorizada', 'transfundida', 'cancelada'];

// ---------------------------------------------------------------------------
// Donantes
// ---------------------------------------------------------------------------

async function listarDonantes() {
  const registros = await prisma.donanteSangre.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapDonante);
}

async function crearDonante({ ci, nombre, tipoSangre, telefono }) {
  if (!ci || !String(ci).trim()) {
    throw new ApiError(400, 'ci_requerido', 'El CI del donante es obligatorio');
  }
  if (!nombre || !String(nombre).trim()) {
    throw new ApiError(400, 'nombre_requerido', 'El nombre del donante es obligatorio');
  }
  if (!tipoSangre || !TIPOS_SANGRE.includes(tipoSangre)) {
    throw new ApiError(400, 'tipo_sangre_invalido', 'El tipo de sangre no es válido');
  }
  try {
    const creado = await prisma.donanteSangre.create({
      data: {
        ci: String(ci).trim(),
        nombre: String(nombre).trim(),
        tipoSangre,
        telefono: telefono ? String(telefono).trim() : null,
      },
    });
    return mapDonante(creado);
  } catch (err) {
    if (err.code === 'P2002') {
      throw new ApiError(409, 'donante_existente', `Ya existe un donante con CI "${ci}"`);
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Unidades
// ---------------------------------------------------------------------------

async function listarUnidades({ estado, tipoSangre } = {}) {
  const registros = await prisma.unidadSangre.findMany({
    where: {
      ...(estado ? { estado } : {}),
      ...(tipoSangre ? { tipoSangre } : {}),
    },
    orderBy: { id: 'asc' },
  });
  return registros.map(mapUnidad);
}

async function ingresarUnidad({ tipoSangre, componente, donanteId, fechaExtraccion, fechaVencimiento }) {
  if (!tipoSangre || !TIPOS_SANGRE.includes(tipoSangre)) {
    throw new ApiError(400, 'tipo_sangre_invalido', 'El tipo de sangre no es válido');
  }
  if (!componente || !COMPONENTES.includes(componente)) {
    throw new ApiError(400, 'componente_invalido', 'El componente no es válido');
  }
  if (!fechaExtraccion) {
    throw new ApiError(400, 'fecha_extraccion_requerida', 'La fecha de extracción es obligatoria');
  }
  if (!fechaVencimiento) {
    throw new ApiError(400, 'fecha_vencimiento_requerida', 'La fecha de vencimiento es obligatoria');
  }
  const fechaExtraccionDate = new Date(fechaExtraccion);
  const fechaVencimientoDate = new Date(fechaVencimiento);
  if (Number.isNaN(fechaExtraccionDate.getTime())) {
    throw new ApiError(400, 'fecha_invalida', 'La fecha de extracción no es válida');
  }
  if (Number.isNaN(fechaVencimientoDate.getTime())) {
    throw new ApiError(400, 'fecha_invalida', 'La fecha de vencimiento no es válida');
  }

  // El código se deriva de un count(), no de una secuencia atómica: dos ingresos
  // concurrentes pueden calcular el mismo "siguiente número" y chocar contra la
  // restricción única de `codigo`. En vez de dejar pasar el P2002 crudo (500),
  // se reintenta unas pocas veces recalculando el conteo — mismo espíritu que
  // el catch de P2002 en crearDonante, adaptado a un valor que no es entrada
  // del usuario y por lo tanto sí tiene sentido reintentar en vez de rechazar.
  const INTENTOS_MAXIMOS = 5;
  for (let intento = 1; intento <= INTENTOS_MAXIMOS; intento++) {
    try {
      const creada = await prisma.$transaction(async (tx) => {
        const anio = new Date().getFullYear();
        const total = await tx.unidadSangre.count();
        const codigo = `UDS-${anio}-${String(total + 1).padStart(5, '0')}`;

        return tx.unidadSangre.create({
          data: {
            codigo,
            tipoSangre,
            componente,
            donanteId: donanteId ?? null,
            fechaExtraccion: fechaExtraccionDate,
            fechaVencimiento: fechaVencimientoDate,
            estado: 'disponible',
          },
        });
      });
      return mapUnidad(creada);
    } catch (err) {
      const esColisionDeCodigo = err && err.code === 'P2002';
      if (!esColisionDeCodigo || intento === INTENTOS_MAXIMOS) {
        if (esColisionDeCodigo) {
          throw new ApiError(409, 'codigo_en_uso', 'No se pudo generar un código único para la unidad, intenta nuevamente');
        }
        throw err;
      }
      // reintenta con un conteo fresco
    }
  }
}

async function descartarUnidad(id, motivo) {
  const unidad = await prisma.unidadSangre.findUnique({ where: { id: Number(id) } });
  if (!unidad) {
    throw new ApiError(404, 'unidad_no_encontrada', 'La unidad no existe');
  }
  if (unidad.estado === 'transfundida') {
    throw new ApiError(409, 'estado_invalido', 'No se puede descartar una unidad ya transfundida');
  }
  if (unidad.estado === 'descartada') {
    throw new ApiError(409, 'estado_invalido', 'La unidad ya fue descartada');
  }
  const actualizada = await prisma.unidadSangre.update({
    where: { id: unidad.id },
    data: { estado: 'descartada' },
  });
  return mapUnidad(actualizada, motivo);
}

// ---------------------------------------------------------------------------
// Solicitudes de transfusión
// ---------------------------------------------------------------------------

async function listarSolicitudes({ ci, estado } = {}) {
  const registros = await prisma.solicitudTransfusion.findMany({
    where: {
      ...(ci ? { ci } : {}),
      ...(estado ? { estado } : {}),
    },
    orderBy: { id: 'asc' },
  });
  return registros.map(mapSolicitud);
}

async function crearSolicitud({
  personaId, ci, paciente, medicoId, tipoSangreRequerido, componenteRequerido, cantidadUnidades, urgente,
}) {
  if (!ci || !String(ci).trim()) {
    throw new ApiError(400, 'ci_requerido', 'El CI del paciente es obligatorio');
  }
  if (!paciente || !String(paciente).trim()) {
    throw new ApiError(400, 'paciente_requerido', 'El nombre del paciente es obligatorio');
  }
  if (!tipoSangreRequerido || !TIPOS_SANGRE.includes(tipoSangreRequerido)) {
    throw new ApiError(400, 'tipo_sangre_invalido', 'El tipo de sangre requerido no es válido');
  }
  if (!componenteRequerido || !COMPONENTES.includes(componenteRequerido)) {
    throw new ApiError(400, 'componente_invalido', 'El componente requerido no es válido');
  }
  const cantidad = Number(cantidadUnidades);
  if (!cantidad || cantidad < 1) {
    throw new ApiError(400, 'cantidad_invalida', 'La cantidad de unidades debe ser al menos 1');
  }

  const creada = await prisma.solicitudTransfusion.create({
    data: {
      personaId: personaId ?? null,
      ci: String(ci).trim(),
      paciente: String(paciente).trim(),
      medicoId: medicoId ?? null,
      tipoSangreRequerido,
      componenteRequerido,
      cantidadUnidades: cantidad,
      urgente: Boolean(urgente),
      estado: 'pendiente',
    },
  });
  return mapSolicitud(creada);
}

/**
 * Autoriza una solicitud pendiente: reserva atómicamente la unidad compatible más
 * próxima a vencer (FEFO) y transiciona la solicitud. Cada paso usa
 * updateMany + verificación de count para cerrar la carrera de dos autorizaciones
 * concurrentes (misma solicitud, o dos solicitudes compitiendo por la última unidad).
 */
async function autorizarSolicitud(id) {
  const solicitud = await prisma.solicitudTransfusion.findUnique({ where: { id: Number(id) } });
  if (!solicitud) {
    throw new ApiError(404, 'solicitud_no_encontrada', 'La solicitud no existe');
  }
  if (solicitud.estado !== 'pendiente') {
    throw new ApiError(409, 'estado_invalido', 'Solo una solicitud pendiente puede autorizarse');
  }

  const actualizada = await prisma.$transaction(async (tx) => {
    // Reintenta contra el siguiente candidato si otra autorización concurrente
    // se adelanta a reservar la unidad elegida (updateMany count === 0).
    const MAX_INTENTOS = 5;
    let unidadReservada = null;
    for (let intento = 0; intento < MAX_INTENTOS && !unidadReservada; intento += 1) {
      const unidad = await tx.unidadSangre.findFirst({
        where: {
          tipoSangre: solicitud.tipoSangreRequerido,
          componente: solicitud.componenteRequerido,
          estado: 'disponible',
        },
        orderBy: { fechaVencimiento: 'asc' },
      });
      if (!unidad) {
        throw new ApiError(409, 'sin_unidad_disponible', 'No hay unidades disponibles compatibles con la solicitud');
      }
      // Reserva atómica: si dos autorizaciones concurrentes eligen la misma unidad,
      // solo una updateMany afecta una fila (count === 1); la otra ve count === 0
      // y reintenta contra el siguiente candidato en vez de doble-asignar la unidad.
      const reserva = await tx.unidadSangre.updateMany({
        where: { id: unidad.id, estado: 'disponible' },
        data: { estado: 'reservada' },
      });
      if (reserva.count === 1) {
        unidadReservada = unidad;
      }
    }
    if (!unidadReservada) {
      throw new ApiError(409, 'sin_unidad_disponible', 'No hay unidades disponibles compatibles con la solicitud');
    }

    // Misma protección atómica sobre la propia solicitud (doble click / doble
    // llamada concurrente sobre el mismo registro).
    const transicion = await tx.solicitudTransfusion.updateMany({
      where: { id: solicitud.id, estado: 'pendiente' },
      data: { estado: 'autorizada', unidadAsignadaId: unidadReservada.id },
    });
    if (transicion.count === 0) {
      throw new ApiError(409, 'estado_invalido', 'La solicitud ya fue procesada por otra operación');
    }

    return tx.solicitudTransfusion.findUnique({ where: { id: solicitud.id } });
  });

  return mapSolicitud(actualizada);
}

/** Transfunde una solicitud autorizada: transiciona la unidad y la solicitud atómicamente. */
async function transfundir(id) {
  const solicitud = await prisma.solicitudTransfusion.findUnique({ where: { id: Number(id) } });
  if (!solicitud) {
    throw new ApiError(404, 'solicitud_no_encontrada', 'La solicitud no existe');
  }
  if (solicitud.estado !== 'autorizada') {
    throw new ApiError(409, 'estado_invalido', 'Solo una solicitud autorizada puede transfundirse');
  }
  if (!solicitud.unidadAsignadaId) {
    throw new ApiError(409, 'sin_unidad_asignada', 'La solicitud no tiene una unidad asignada');
  }

  const actualizada = await prisma.$transaction(async (tx) => {
    // Protege contra doble-click: si dos "transfundir" concurrentes atacan la misma
    // unidad reservada, solo una gana el updateMany (count === 1).
    const reserva = await tx.unidadSangre.updateMany({
      where: { id: solicitud.unidadAsignadaId, estado: 'reservada' },
      data: { estado: 'transfundida' },
    });
    if (reserva.count === 0) {
      throw new ApiError(409, 'estado_invalido', 'La unidad asignada ya no está reservada');
    }

    const transicion = await tx.solicitudTransfusion.updateMany({
      where: { id: solicitud.id, estado: 'autorizada' },
      data: { estado: 'transfundida' },
    });
    if (transicion.count === 0) {
      throw new ApiError(409, 'estado_invalido', 'La solicitud ya fue procesada por otra operación');
    }

    return tx.solicitudTransfusion.findUnique({ where: { id: solicitud.id } });
  });

  return mapSolicitud(actualizada);
}

/** Cancela una solicitud pendiente o autorizada, liberando la unidad reservada si existía. */
async function cancelarSolicitud(id) {
  const solicitud = await prisma.solicitudTransfusion.findUnique({ where: { id: Number(id) } });
  if (!solicitud) {
    throw new ApiError(404, 'solicitud_no_encontrada', 'La solicitud no existe');
  }
  if (!['pendiente', 'autorizada'].includes(solicitud.estado)) {
    throw new ApiError(409, 'estado_invalido', 'Solo una solicitud pendiente o autorizada puede cancelarse');
  }

  const actualizada = await prisma.$transaction(async (tx) => {
    if (solicitud.unidadAsignadaId) {
      // Libera la unidad solo si sigue reservada (protección atómica ante una
      // transfusión/cancelación concurrente sobre la misma unidad).
      await tx.unidadSangre.updateMany({
        where: { id: solicitud.unidadAsignadaId, estado: 'reservada' },
        data: { estado: 'disponible' },
      });
    }
    const transicion = await tx.solicitudTransfusion.updateMany({
      where: { id: solicitud.id, estado: solicitud.estado },
      data: { estado: 'cancelada' },
    });
    if (transicion.count === 0) {
      throw new ApiError(409, 'estado_invalido', 'La solicitud ya fue procesada por otra operación');
    }
    return tx.solicitudTransfusion.findUnique({ where: { id: solicitud.id } });
  });

  return mapSolicitud(actualizada);
}

// ---------------------------------------------------------------------------
// Mapeo snake_case
// ---------------------------------------------------------------------------

function mapDonante(d) {
  return {
    dsg_id: d.id,
    dsg_ci: d.ci,
    dsg_nombre: d.nombre,
    dsg_tipo_sangre: d.tipoSangre,
    dsg_telefono: d.telefono,
    dsg_fecha_ultima_donacion: d.fechaUltimaDonacion ? d.fechaUltimaDonacion.toISOString().slice(0, 10) : null,
    dsg_apto: d.apto,
  };
}

function mapUnidad(u) {
  return {
    uds_id: u.id,
    uds_codigo: u.codigo,
    uds_tipo_sangre: u.tipoSangre,
    uds_componente: u.componente,
    uds_donante_id: u.donanteId,
    uds_fecha_extraccion: u.fechaExtraccion.toISOString().slice(0, 10),
    uds_fecha_vencimiento: u.fechaVencimiento.toISOString().slice(0, 10),
    uds_estado: u.estado,
  };
}

function mapSolicitud(s) {
  return {
    sot_id: s.id,
    sot_persona_id: s.personaId,
    sot_ci: s.ci,
    sot_paciente: s.paciente,
    sot_medico_id: s.medicoId,
    sot_tipo_sangre_requerido: s.tipoSangreRequerido,
    sot_componente_requerido: s.componenteRequerido,
    sot_cantidad_unidades: s.cantidadUnidades,
    sot_urgente: s.urgente,
    sot_estado: s.estado,
    sot_unidad_asignada_id: s.unidadAsignadaId,
    sot_creado_en: s.creadoEn.toISOString(),
  };
}

module.exports = {
  TIPOS_SANGRE,
  COMPONENTES,
  ESTADOS_SOLICITUD,
  listarDonantes,
  crearDonante,
  listarUnidades,
  ingresarUnidad,
  descartarUnidad,
  listarSolicitudes,
  crearSolicitud,
  autorizarSolicitud,
  transfundir,
  cancelarSolicitud,
  mapDonante,
  mapUnidad,
  mapSolicitud,
};
