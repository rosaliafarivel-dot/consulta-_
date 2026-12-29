const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const auditoria = require('../../utils/auditoria-afiliacion');
const { esClavePrimaria } = require('../../utils/conflicto-unico');

const { normalizarRegional } = require('../../utils/regional-afiliacion');

const CONDICIONES = ['TRABAJADOR', 'RENTISTA', 'DERECHOHABIENTE', 'OTROS', 'VOLUNTARIO', 'TRANSFERENCIA'];
const MODALIDADES_CONTRATO = [
  'INDEFINIDO', 'LABORAL_EVENTUAL', 'PLAZO_FIJO', 'OBRA_DETERMINADA',
  'CONSULTOR_LINEA', 'CONSULTOR_PRODUCTO', 'SERVICIOS_PROFESIONALES',
  'INTERINATO', 'PASANTIA', 'OTRO',
];

/** La única condición que pide explicar de qué se trata. */
const CONDICION_CON_DETALLE = 'OTROS';

/**
 * El detalle de la condición sólo existe cuando la condición es OTROS: es lo
 * que convierte un "otros" en un dato utilizable. En cualquier otra condición
 * se guarda NULL, aunque el cliente haya mandado algo, para que no quede un
 * detalle colgado describiendo una condición que ya no es la suya.
 */
function detalleSegunCondicion(condicion, valor) {
  if (condicion !== CONDICION_CON_DETALLE) return null;
  const limpio = texto(valor);
  if (limpio === null) {
    throw new ApiError(400, 'detalle_requerido',
      'Con la condición OTROS hay que detallar de qué se trata');
  }
  return limpio;
}
function numeroResolucion(condicion, valor) {
  if (condicion !== 'VOLUNTARIO') return null;
  const numero = texto(valor);
  if (!numero) throw new ApiError(400, 'resolucion_asuss_requerida', 'Indique el número de resolución ASUSS para Voluntario');
  return numero;
}

// El detalle del período viaja en el campo sincronizado con las sucursales.
function datoDeCondicion(condicion, datos) {
  return condicion === 'VOLUNTARIO'
    ? numeroResolucion(condicion, datos.nroResolucionAsuss)
    : detalleSegunCondicion(condicion, datos.condicionDetalle);
}

const ESTADOS = ['PENDIENTE', 'ACTIVA', 'INACTIVA', 'DESAFILIADA'];

/** Lo que admite Decimal(14, 2). */
const TOTAL_GANADO_MAXIMO = 999999999999.99;

/**
 * Total ganado: salario bruto. Opcional — en blanco es NULL, no cero, porque
 * "no se declaró" y "gana cero" no son lo mismo. Cero sí es un valor posible y
 * se guarda como tal.
 */
function totalGanadoDesde(valor) {
  if (valor === null || valor === undefined || String(valor).trim() === '') return null;
  const n = Number(valor);
  if (!Number.isFinite(n) || n < 0) {
    throw new ApiError(400, 'datos_invalidos', 'totalGanado debe ser un monto mayor o igual a cero');
  }
  if (n > TOTAL_GANADO_MAXIMO) {
    throw new ApiError(400, 'datos_invalidos', 'totalGanado excede el máximo admitido');
  }
  return Number(n.toFixed(2));
}

const soloFecha = (v) => new Date(`${String(v).slice(0, 10)}T00:00:00.000Z`);

/** "Sin dato" es null, nunca la cadena vacía. */
const texto = (v) => {
  if (v === undefined || v === null) return null;
  const limpio = String(v).trim();
  return limpio === '' ? null : limpio;
};

/**
 * `cargo` y `regional` se guardan en mayúsculas, igual que los nombres de la
 * persona: salen impresos en listados oficiales.
 */
const mayusculas = (v) => {
  const limpio = texto(v);
  return limpio === null ? null : limpio.toUpperCase();
};
function modalidadContratoDesde(valor) {
  const modalidad = texto(valor)?.toUpperCase() ?? null;
  if (modalidad !== null && !MODALIDADES_CONTRATO.includes(modalidad)) {
    throw new ApiError(400, 'modalidad_contrato_invalida', `modalidadContrato debe ser una de: ${MODALIDADES_CONTRATO.join(', ')}`);
  }
  return modalidad;
}
const diaAnterior = (fecha) => new Date(fecha.getTime() - 24 * 60 * 60 * 1000);

function mapAfiliacion(a) {
  return {
    id: a.id,
    personaId: a.personaId,
    enteGestor: a.enteGestor,
    empleadorId: a.empleadorId,
    empleador: a.empleador ? {
      id: a.empleador.id,
      razonSocial: a.empleador.razonSocial,
      nit: a.empleador.nit,
      numeroPatronal: a.empleador.numeroPatronal ?? null,
    } : null,
    condicion: a.condicion,
    condicionDetalle: a.condicion === 'VOLUNTARIO' ? null : a.condicionDetalle ?? null,
    nroResolucionAsuss: a.condicion === 'VOLUNTARIO' ? a.condicionDetalle ?? null : null,
    numeroPatronal: a.numeroPatronal,
    totalGanado: a.totalGanado === null || a.totalGanado === undefined
      ? null
      : Number(Number(a.totalGanado).toFixed(2)),
    cargo: a.cargo,
    modalidadContrato: a.modalidadContrato ?? null,
    regional: normalizarRegional(a.regional),
    fechaInicio: a.fechaInicio,
    fechaIngresoTrabajo: a.fechaIngresoTrabajo ?? a.fechaInicio,
    fechaFin: a.fechaFin,
    estado: a.estado,
    motivo: a.motivo,
    vigente: a.fechaFin === null,
  };
}

/** Historial completo de una persona, del más reciente al más antiguo. */
async function historialDe(personaId) {
  const filas = await prisma.afiliacion.findMany({
    where: { personaId: Number(personaId) },
    include: { empleador: true },
    orderBy: [{ fechaInicio: 'desc' }],
  });
  return filas.map(mapAfiliacion);
}

async function vigenteDe(personaId, db = prisma) {
  const fila = await db.afiliacion.findFirst({
    where: { personaId: Number(personaId), fechaFin: null },
    include: { empleador: true },
  });
  return fila ? mapAfiliacion(fila) : null;
}

function validar(d, { requierePersona = true } = {}) {
  if (requierePersona && !d.personaId) throw new ApiError(400, 'datos_invalidos', 'personaId es requerido');
  if (!d.enteGestor) throw new ApiError(400, 'datos_invalidos', 'enteGestor es requerido');
  if (!CONDICIONES.includes(d.condicion)) {
    throw new ApiError(400, 'condicion_invalida', `condicion debe ser una de: ${CONDICIONES.join(', ')}`);
  }
  // Lanza si falta el detalle con la condición OTROS.
  detalleSegunCondicion(d.condicion, d.condicionDetalle);
  numeroResolucion(d.condicion, d.nroResolucionAsuss);
  if (d.condicion === 'TRABAJADOR' && !d.empleadorId) {
    throw new ApiError(400, 'empleador_requerido', 'Un afiliado TRABAJADOR debe tener entidad empleadora');
  }
  if (!d.fechaInicio) throw new ApiError(400, 'datos_invalidos', 'fechaInicio es requerida');
  if (d.fechaIngresoTrabajo) {
    const fechaIngreso = soloFecha(d.fechaIngresoTrabajo);
    if (!Number.isFinite(fechaIngreso.getTime()) || fechaIngreso.toISOString().slice(0, 10) !== String(d.fechaIngresoTrabajo).slice(0, 10)) {
      throw new ApiError(400, 'fecha_invalida', 'La fecha de ingreso al trabajo no es válida');
    }
  }
}

/** El empleador es obligatorio para trabajador y opcional para las demás condiciones. */
function datosLaboralesSegunCondicion(condicion, datos, anterior = {}) {
  const numeroPatronal = datos.numeroPatronal === undefined
    ? (anterior.numeroPatronal ?? null)
    : texto(datos.numeroPatronal);
  const conservaRegistroHistorico = anterior.numeroPatronal != null && numeroPatronal === anterior.numeroPatronal;
  if (numeroPatronal !== null && !conservaRegistroHistorico && !/^\d+(?:-\d+)*$/.test(numeroPatronal)) {
    throw new ApiError(400, 'numero_patronal_invalido', 'El número patronal solo puede contener números separados por guiones');
  }
  return {
    empleadorId: datos.empleadorId === undefined ? (anterior.empleadorId ?? null) : (datos.empleadorId ? Number(datos.empleadorId) : null),
    numeroPatronal,
  };
}

/** Datos de un período inicial, reutilizados por el alta atómica de persona. */
function datosIniciales(datos) {
  validar(datos, { requierePersona: false });
  const fechaInicio = soloFecha(datos.fechaInicio);
  if (!Number.isFinite(fechaInicio.getTime()) || fechaInicio.toISOString().slice(0, 10) !== String(datos.fechaInicio).slice(0, 10)) {
    throw new ApiError(400, 'fecha_invalida', 'La fecha de inicio de afiliación no es válida');
  }
  return {
    enteGestor: texto(datos.enteGestor),
    ...datosLaboralesSegunCondicion(datos.condicion, datos),
    condicion: datos.condicion, condicionDetalle: datoDeCondicion(datos.condicion, datos),

    totalGanado: totalGanadoDesde(datos.totalGanado), cargo: mayusculas(datos.cargo), modalidadContrato: modalidadContratoDesde(datos.modalidadContrato), regional: normalizarRegional(mayusculas(datos.regional)),
    fechaInicio, fechaIngresoTrabajo: soloFecha(datos.fechaIngresoTrabajo || datos.fechaInicio),
    estado: 'ACTIVA', motivo: texto(datos.motivo),
  };
}

/**
 * Alta de afiliación. Si la persona ya tiene una vigente, falla: para cambiar de
 * empleador hay que usar `cambiarEmpleador`, que conserva la fila anterior.
 */
async function crear(datos, req, db = prisma) {
  validar(datos);
  const persona = await db.persona.findUnique({ where: { id: Number(datos.personaId) } });
  if (!persona) throw new ApiError(404, 'persona_no_encontrada', 'La persona no existe');

  const yaVigente = await db.afiliacion.findFirst({
    where: { personaId: Number(datos.personaId), fechaFin: null },
  });
  if (yaVigente) {
    throw new ApiError(409, 'afiliacion_vigente_existente',
      'La persona ya tiene una afiliación vigente. Use el cambio de empleador o la desafiliación.');
  }

  let creada;
  try {
    creada = await db.afiliacion.create({
      data: {
        personaId: Number(datos.personaId),
        enteGestor: datos.enteGestor,
        ...datosLaboralesSegunCondicion(datos.condicion, datos),
        condicion: datos.condicion,
        condicionDetalle: datoDeCondicion(datos.condicion, datos),

        totalGanado: totalGanadoDesde(datos.totalGanado),
        cargo: mayusculas(datos.cargo),
        modalidadContrato: modalidadContratoDesde(datos.modalidadContrato),
        regional: normalizarRegional(mayusculas(datos.regional)),
        fechaInicio: soloFecha(datos.fechaInicio),
        fechaIngresoTrabajo: soloFecha(datos.fechaIngresoTrabajo || datos.fechaInicio),
        estado: ESTADOS.includes(datos.estado) ? datos.estado : 'ACTIVA',
        motivo: datos.motivo ?? null,
      },
      include: { empleador: true },
    });
  } catch (error) {
    if (error?.code === 'P2002' && esClavePrimaria(error)) {
      throw new ApiError(409, 'secuencia_desactualizada', 'El contador de afiliaciones está desactualizado. El administrador debe ejecutar la reparación de secuencias.');
    }
    if (error?.code === 'P2002') {
      throw new ApiError(409, 'afiliacion_vigente_existente', 'La persona ya tiene una afiliación vigente.');
    }
    throw error;
  }

  await auditoria.registrar(req, {
    operacion: 'ALTA', entidad: 'afiliacion', entidadId: creada.id, motivo: datos.motivo,
  }, db);
  return mapAfiliacion(creada);
}

/**
 * Lo que se puede corregir sin abrir un período nuevo. Deliberadamente NO están
 * `empleadorId`, `condicion` ni `fechaInicio`: esos definen el período, y
 * cambiarlos in situ borraría el historial que exige la normativa. Para ellos
 * están `cambiarEmpleador` y `desafiliar`.
 */
const CAMPOS_CORREGIBLES = ['enteGestor', 'numeroPatronal', 'cargo', 'modalidadContrato', 'regional', 'condicionDetalle', 'totalGanado', 'nroResolucionAsuss', 'fechaIngresoTrabajo'];

/** Corrección de un dato mal tipeado en la afiliación vigente. */
async function actualizar(id, datos, req, db = prisma) {
  const antes = await db.afiliacion.findUnique({ where: { id: Number(id) } });
  if (!antes) throw new ApiError(404, 'afiliacion_no_encontrada', 'La afiliación no existe');
  if (antes.fechaFin !== null) {
    throw new ApiError(409, 'afiliacion_cerrada',
      'Una afiliación cerrada es historial y no se modifica. Abra una nueva si corresponde.');
  }

  const data = {};
  CAMPOS_CORREGIBLES.forEach((campo) => {
    if (datos[campo] === undefined) return;
    if (campo === 'totalGanado') data[campo] = totalGanadoDesde(datos[campo]);
    else if (campo === 'regional') data[campo] = normalizarRegional(mayusculas(datos[campo]));
    else if (campo === 'cargo') data[campo] = mayusculas(datos[campo]);
    else if (campo === 'modalidadContrato') data[campo] = modalidadContratoDesde(datos[campo]);
    else if (campo === 'fechaIngresoTrabajo') {
      const fecha = soloFecha(datos[campo]);
      if (!datos[campo] || !Number.isFinite(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== String(datos[campo]).slice(0, 10)) {
        throw new ApiError(400, 'fecha_invalida', 'La fecha de ingreso al trabajo no es válida');
      }
      data[campo] = fecha;
    }
    else data[campo] = texto(datos[campo]);
  });
  if (data.enteGestor === null) {
    throw new ApiError(400, 'datos_invalidos', 'enteGestor no puede quedar vacío');
  }
  // El detalle describe la condición guardada, que acá no cambia: se corrige
  // sólo si la afiliación es OTROS, y no se puede dejar sin explicación.
  if (data.condicionDetalle !== undefined) {
    if (antes.condicion !== CONDICION_CON_DETALLE) {
      throw new ApiError(400, 'datos_invalidos',
        `El detalle sólo aplica a la condición ${CONDICION_CON_DETALLE}`);
    }
    if (data.condicionDetalle === null) {
      throw new ApiError(400, 'detalle_requerido',
        'Con la condición OTROS hay que detallar de qué se trata');
    }
  }
  if (data.nroResolucionAsuss !== undefined) {
    if (antes.condicion !== 'VOLUNTARIO') {
      throw new ApiError(400, 'datos_invalidos', 'El número de resolución ASUSS solo aplica a la condición Voluntario');
    }
    data.condicionDetalle = numeroResolucion(antes.condicion, data.nroResolucionAsuss);
    delete data.nroResolucionAsuss;
  }
  if (!Object.keys(data).length) return mapAfiliacion(antes);

  const actualizada = await db.afiliacion.update({
    where: { id: antes.id },
    data,
    include: { empleador: true },
  });

  await auditoria.registrarCambios(req, {
    entidad: 'afiliacion',
    entidadId: antes.id,
    antes,
    despues: data,
    motivo: datos.motivo ?? 'Corrección de datos de afiliación',
  }, db);
  return mapAfiliacion(actualizada);
}

/**
 * Cambio de entidad empleadora SIN update destructivo: cierra la fila vigente y
 * abre otra. Queda el historial completo, que es lo que exige la normativa.
 */
async function cambiarEmpleador(personaId, datos, req) {
  const vigenteActual = await prisma.afiliacion.findFirst({
    where: { personaId: Number(personaId), fechaFin: null },
  });
  if (!vigenteActual) {
    throw new ApiError(404, 'sin_afiliacion_vigente', 'La persona no tiene una afiliación vigente que cerrar');
  }
  if (!datos.fechaInicio) throw new ApiError(400, 'datos_invalidos', 'fechaInicio de la nueva afiliación es requerida');

  const inicioNuevo = soloFecha(datos.fechaInicio);
  if (inicioNuevo <= vigenteActual.fechaInicio) {
    throw new ApiError(400, 'fecha_invalida', 'La nueva afiliación debe iniciar después de la vigente');
  }

  const condicionNueva = datos.condicion ?? vigenteActual.condicion;
  const [, nueva] = await prisma.$transaction([
    prisma.afiliacion.update({
      where: { id: vigenteActual.id },
      data: {
        fechaFin: diaAnterior(inicioNuevo),
        estado: 'INACTIVA',
        motivo: datos.motivo ?? 'Cambio de entidad empleadora',
      },
    }),
    prisma.afiliacion.create({
      data: {
        personaId: Number(personaId),
        enteGestor: datos.enteGestor ?? vigenteActual.enteGestor,
        ...datosLaboralesSegunCondicion(condicionNueva, datos, vigenteActual),
        condicion: condicionNueva,
        condicionDetalle: datoDeCondicion(condicionNueva, {
          condicionDetalle: datos.condicionDetalle ?? (condicionNueva === vigenteActual.condicion ? vigenteActual.condicionDetalle : null),
          nroResolucionAsuss: datos.nroResolucionAsuss ?? (condicionNueva === vigenteActual.condicion ? vigenteActual.condicionDetalle : null),
        }),
        totalGanado: totalGanadoDesde(datos.totalGanado ?? vigenteActual.totalGanado),
        cargo: mayusculas(datos.cargo),
        modalidadContrato: modalidadContratoDesde(datos.modalidadContrato ?? vigenteActual.modalidadContrato),
        regional: normalizarRegional(mayusculas(datos.regional)) ?? vigenteActual.regional,
        fechaInicio: inicioNuevo,
        fechaIngresoTrabajo: soloFecha(datos.fechaIngresoTrabajo || datos.fechaInicio),
        estado: 'ACTIVA',
      },
      include: { empleador: true },
    }),
  ]);

  await auditoria.registrar(req, {
    operacion: 'CAMBIO_EMPLEADOR',
    entidad: 'afiliacion',
    entidadId: nueva.id,
    campo: 'empleadorId',
    valorAnterior: vigenteActual.empleadorId,
    valorNuevo: nueva.empleadorId,
    motivo: datos.motivo ?? 'Cambio de entidad empleadora',
  });
  return mapAfiliacion(nueva);
}

/** Desafiliación: cierra la fila vigente. Nunca borra. */
async function desafiliar(personaId, { fechaFin, motivo }, req) {
  if (!motivo) throw new ApiError(400, 'motivo_requerido', 'La desafiliación requiere un motivo');
  const vigenteActual = await prisma.afiliacion.findFirst({
    where: { personaId: Number(personaId), fechaFin: null },
  });
  if (!vigenteActual) {
    throw new ApiError(404, 'sin_afiliacion_vigente', 'La persona no tiene una afiliación vigente');
  }

  const cerrada = await prisma.afiliacion.update({
    where: { id: vigenteActual.id },
    data: { fechaFin: soloFecha(fechaFin ?? new Date().toISOString()), estado: 'DESAFILIADA', motivo },
    include: { empleador: true },
  });

  await auditoria.registrar(req, {
    operacion: 'DESAFILIACION',
    entidad: 'afiliacion',
    entidadId: cerrada.id,
    campo: 'estado',
    valorAnterior: vigenteActual.estado,
    valorNuevo: 'DESAFILIADA',
    motivo,
  });
  return mapAfiliacion(cerrada);
}

module.exports = {
  historialDe, vigenteDe, crear, actualizar, cambiarEmpleador, desafiliar,
  datosIniciales, mapAfiliacion, CONDICIONES, ESTADOS, CAMPOS_CORREGIBLES, datosLaboralesSegunCondicion,
};
