const { sqlDeRegistro } = require('../../middleware/sql-sede');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const mantenimientos = require('../mantenimientos-vehiculo/mantenimientos-vehiculo.service');
const repuestos = require('../repuestos-vehiculo/repuestos-vehiculo.service');
const {
  TIPOS_VEHICULO,
  ESTADOS_VEHICULO,
  ESTADOS_VEHICULO_MANUALES,
  invalido,
  noEncontrado,
  conflicto,
  texto,
  textoOpcional,
  textoRequerido,
  entero,
  fechaDia,
  aISODia,
  aISO,
  hoyISO,
  sumarDias,
  formatoKm,
} = require('../../utils/vehiculos');

const DIAS_AVISO_LICENCIA = 30;

// ── Normalizador con whitelist ──────────────────────────────────────
// Sólo pasan los campos veh_* conocidos; `parcial` permite PUT con un subconjunto.
function normalizarVehiculo(entrada = {}, { parcial = false } = {}) {
  const d = {};
  const tiene = (campo) => entrada[campo] !== undefined;
  const requerido = (campo) => {
    if (!parcial && !tiene(campo)) throw invalido(`${campo} es requerido`);
    return tiene(campo);
  };

  if (requerido('veh_placa')) d.placa = textoRequerido(entrada.veh_placa, 'La placa').toUpperCase();
  if (requerido('veh_marca')) d.marca = textoRequerido(entrada.veh_marca, 'La marca').toUpperCase();
  if (requerido('veh_modelo')) d.modelo = textoRequerido(entrada.veh_modelo, 'El modelo');

  if (requerido('veh_anio')) {
    const anioMax = new Date().getFullYear() + 1;
    d.anio = entero(entrada.veh_anio, 'El año', { min: 1980, max: anioMax });
  }
  if (tiene('veh_tipo') || !parcial) {
    const tipo = texto(entrada.veh_tipo) || 'automovil';
    if (!TIPOS_VEHICULO.includes(tipo)) throw invalido('Selecciona un tipo de vehículo válido');
    d.tipo = tipo;
  }
  if (tiene('veh_color')) d.color = textoOpcional(entrada.veh_color);
  if (tiene('veh_numero_motor')) d.numeroMotor = textoOpcional(entrada.veh_numero_motor)?.toUpperCase() ?? null;
  if (tiene('veh_numero_chasis')) d.numeroChasis = textoOpcional(entrada.veh_numero_chasis)?.toUpperCase() ?? null;
  if (tiene('veh_capacidad_pasajeros')) {
    d.capacidadPasajeros = texto(entrada.veh_capacidad_pasajeros) === ''
      ? null
      : entero(entrada.veh_capacidad_pasajeros, 'La capacidad de pasajeros', { min: 1, max: 255 });
  }
  if (tiene('veh_kilometraje')) {
    d.kilometraje = entero(entrada.veh_kilometraje, 'El kilometraje');
  } else if (!parcial) {
    d.kilometraje = 0;
  }
  if (tiene('veh_fecha_adquisicion')) {
    d.fechaAdquisicion = texto(entrada.veh_fecha_adquisicion) === ''
      ? null
      : fechaDia(entrada.veh_fecha_adquisicion, 'La fecha de adquisición');
  }
  if (tiene('veh_establecimiento_id')) {
    d.establecimientoId = entrada.veh_establecimiento_id === null || texto(entrada.veh_establecimiento_id) === ''
      ? null
      : entero(entrada.veh_establecimiento_id, 'El establecimiento', { min: 1 });
  }
  if (tiene('veh_estado')) d.estado = texto(entrada.veh_estado);
  return d;
}

function mapVehiculo(v) {
  return {
    veh_id: v.id,
    veh_placa: String(v.placa ?? '').trim().toUpperCase(),
    veh_marca: String(v.marca ?? '').trim().toUpperCase(),
    veh_modelo: v.modelo,
    veh_anio: v.anio,
    veh_color: v.color,
    veh_tipo: v.tipo,
    veh_numero_motor: v.numeroMotor == null ? null : String(v.numeroMotor).trim().toUpperCase(),
    veh_numero_chasis: v.numeroChasis == null ? null : String(v.numeroChasis).trim().toUpperCase(),
    veh_capacidad_pasajeros: v.capacidadPasajeros,
    veh_kilometraje: v.kilometraje,
    veh_estado: v.estado,
    veh_fecha_adquisicion: aISODia(v.fechaAdquisicion),
    veh_establecimiento_id: v.establecimientoId,
    veh_ubicacion_lat: v.ubicacionLat,
    veh_ubicacion_lng: v.ubicacionLng,
    veh_ubicacion_actualizada_en: aISO(v.ubicacionActualizadaEn),
    veh_creado_en: aISO(v.creadoEn),
    veh_actualizado_en: aISO(v.actualizadoEn),
  };
}

async function existenteOFalla(id, cliente = prisma) {
  const v = await cliente.vehiculo.findUnique({ where: { id: Number(id) } });
  if (!v) throw noEncontrado('vehiculo_no_encontrado', 'El vehículo no existe');
  return v;
}

// ── Consultas ───────────────────────────────────────────────────────
async function listar({ estado, tipo, q, disponibles, usuarioId, rolCodigo } = {}) {
  const where = {};
  const condiciones = [];
  if (disponibles || String(estado) === 'disponible') {
    condiciones.push({ estado: 'disponible', asignaciones: { none: { estado: 'activa' } } });
  }
  else if (estado) where.estado = String(estado);
  if (rolCodigo === 'chofer') {
    const id = Number(usuarioId);
    if (!Number.isSafeInteger(id) || id < 1) return [];
    condiciones.push({ asignaciones: { some: { estado: 'activa', conductor: { usuarioId: id } } } });
  }
  if (condiciones.length) where.AND = condiciones;
  if (tipo) where.tipo = String(tipo);
  const busqueda = texto(q);
  if (busqueda) {
    where.OR = ['placa', 'marca', 'modelo'].map((campo) => ({ [campo]: { contains: busqueda, mode: 'insensitive' } }));
  }
  const filas = await prisma.vehiculo.findMany({ where, orderBy: [{ marca: 'asc' }, { modelo: 'asc' }, { placa: 'asc' }] });
  return filas.map(mapVehiculo);
}

/** Detalle + asignación activa (si la hay) y últimas salidas del vehículo. */
async function obtener(id, { usuarioId, rolCodigo } = {}) {
  const v = rolCodigo === 'chofer'
    ? await prisma.vehiculo.findFirst({
        where: { id: Number(id), asignaciones: { some: { estado: 'activa', conductor: { usuarioId: Number(usuarioId) } } } },
      })
    : await existenteOFalla(id);
  if (!v) throw noEncontrado('vehiculo_no_encontrado', 'El vehículo no existe o no está asignado a esta cuenta');
  const ambulancia = v.tipo === 'ambulancia'
    ? await prisma.ambulancia.findFirst({ where: { vehiculoId: v.id } })
    : null;
  const activa = await prisma.asignacionVehiculo.findFirst({
    where: { vehiculoId: v.id, estado: 'activa' },
    include: { conductor: { select: { id: true, nombreCompleto: true } } },
  });
  const abierto = await prisma.mantenimiento.findFirst({
    where: { vehiculoId: v.id, estado: 'en_proceso' },
    include: { taller: true },
  });
  const ultimasSalidas = await prisma.salidaVehiculo.findMany({
    where: { asignacion: { vehiculoId: v.id } },
    orderBy: { fechaHoraSalida: 'desc' },
    take: 5,
    include: { entrada: true },
  });
  return {
    ...mapVehiculo(v),
    ambulancia_detalle: ambulancia ? {
      tipo: ambulancia.tipo,
      capacidad_pacientes: ambulancia.capacidadPacientes,
      equipamiento: ambulancia.equipamiento,
      fecha_ultimo_mantenimiento: aISODia(ambulancia.fechaUltimoMantenimiento),
      fecha_proximo_mantenimiento: aISODia(ambulancia.fechaProximoMantenimiento),
    } : null,
    asignacion_activa: activa
      ? {
          asv_id: activa.id,
          asv_fecha_inicio: aISO(activa.fechaInicio),
          cnd_id: activa.conductor.id,
          cnd_nombre_completo: activa.conductor.nombreCompleto,
        }
      : null,
    mantenimiento_abierto: abierto
      ? {
          mtv_id: abierto.id,
          mtv_tipo: abierto.tipo,
          mtv_fecha_ingreso: aISO(abierto.fechaIngreso),
          tlv_nombre: abierto.taller.nombre,
        }
      : null,
    ultimas_salidas: ultimasSalidas.map((s) => ({
      slv_id: s.id,
      slv_fecha_hora_salida: aISO(s.fechaHoraSalida),
      slv_destino: s.destino,
      slv_motivo: s.motivo,
      slv_estado: s.estado,
      slv_kilometraje_salida: s.kilometrajeSalida,
      etv_kilometraje_entrada: s.entrada ? s.entrada.kilometrajeEntrada : null,
    })),
  };
}

// ── Escritura ───────────────────────────────────────────────────────
/** HU-07: alta. Siempre arranca 'disponible'. */
async function crear(entrada) {
  const d = normalizarVehiculo(entrada);
  if (d.tipo === 'ambulancia' && !d.establecimientoId) {
    throw invalido('El establecimiento es obligatorio para registrar una ambulancia', 'establecimiento_requerido');
  }
  const duplicado = await prisma.vehiculo.findUnique({ where: { placa: d.placa } });
  if (duplicado) throw conflicto('placa_duplicada', `Ya existe un vehículo con la placa ${d.placa}`);
  delete d.estado;
  try {
    const creado = await prisma.$transaction(async (tx) => {
      const vehiculo = await tx.vehiculo.create({ data: { ...d, estado: 'disponible' } });
      if (vehiculo.tipo === 'ambulancia') {
        await tx.ambulancia.create({ data: {
          placa: vehiculo.placa,
          marca: vehiculo.marca,
          modelo: vehiculo.modelo,
          anio: vehiculo.anio,
          tipo: 'basica',
          establecimientoId: vehiculo.establecimientoId,
          estado: 'disponible',
          numeroChasis: vehiculo.numeroChasis,
          numeroMotor: vehiculo.numeroMotor,
          capacidadPacientes: vehiculo.capacidadPasajeros ?? 1,
          equipamiento: [],
          kilometraje: vehiculo.kilometraje,
          fechaAdquisicion: vehiculo.fechaAdquisicion,
          vehiculoId: vehiculo.id,
        } });
      }
      return vehiculo;
    });
    return mapVehiculo(creado);
  } catch (err) {
    if (err.code === 'P2002') throw conflicto('placa_duplicada', `Ya existe un vehículo con la placa ${d.placa}`);
    throw err;
  }
}

/**
 * HU-08: edición. Reglas del ERS: la placa es única, el kilometraje nunca baja
 * y 'asignado' no se toca a mano (si el vehículo está asignado se conserva).
 */
async function actualizar(id, entrada) {
  const d = normalizarVehiculo(entrada, { parcial: true });
  try {
    return await prisma.$transaction(async (tx) => {
      await bloquearVehiculo(tx, id);
      const actual = await existenteOFalla(id, tx);

      if (actual.tipo === 'ambulancia' && d.tipo && d.tipo !== 'ambulancia') {
        throw invalido('Una ambulancia debe conservar su clasificación en Flota y Ambulancias', 'tipo_ambulancia_inmutable');
      }

      if (d.placa && d.placa !== actual.placa) {
        const otro = await tx.vehiculo.findUnique({ where: { placa: d.placa } });
        if (otro) throw conflicto('placa_duplicada', `Ya existe otro vehículo con la placa ${d.placa}`);
      }
      if (d.kilometraje !== undefined && d.kilometraje < actual.kilometraje) {
        throw invalido(
          `El kilometraje no puede ser menor al ya registrado (${formatoKm(actual.kilometraje)} km)`,
          'kilometraje_invalido',
        );
      }
      if (d.estado !== undefined) {
        const enMantenimientoAbierto = actual.estado === 'en_mantenimiento'
          && (await tx.mantenimiento.count({ where: { vehiculoId: actual.id, estado: 'en_proceso' } })) > 0;
        if (actual.estado === 'asignado' || enMantenimientoAbierto) {
          // 'asignado' lo controla Asignaciones y 'en_mantenimiento' (con mantenimiento abierto) lo controla Mantenimiento.
          delete d.estado;
        } else if (!ESTADOS_VEHICULO_MANUALES.includes(d.estado)) {
          throw invalido(
            ESTADOS_VEHICULO.includes(d.estado)
              ? "El estado 'asignado' sólo lo define el módulo de asignaciones"
              : 'Selecciona un estado válido',
            'estado_invalido',
          );
        }
      }
      const actualizado = await tx.vehiculo.update({ where: { id: actual.id }, data: d });
      if (actualizado.tipo === 'ambulancia') {
        if (!actualizado.establecimientoId) {
          throw invalido('El establecimiento es obligatorio para registrar una ambulancia', 'establecimiento_requerido');
        }
        const vinculada = await tx.ambulancia.findFirst({ where: { vehiculoId: actualizado.id } });
        const porPlaca = vinculada ?? await tx.ambulancia.findUnique({ where: { placa: actualizado.placa } });
        const estadoAmbulancia = ({
          disponible: 'disponible', asignado: 'en_servicio',
          en_mantenimiento: 'mantenimiento', fuera_de_servicio: 'fuera_servicio',
        })[actualizado.estado] ?? 'disponible';
        const datosAmbulancia = {
          placa: actualizado.placa,
          marca: actualizado.marca,
          modelo: actualizado.modelo,
          anio: actualizado.anio,
          establecimientoId: actualizado.establecimientoId,
          estado: estadoAmbulancia,
          numeroChasis: actualizado.numeroChasis,
          numeroMotor: actualizado.numeroMotor,
          capacidadPacientes: actualizado.capacidadPasajeros ?? porPlaca?.capacidadPacientes ?? 1,
          kilometraje: actualizado.kilometraje,
          fechaAdquisicion: actualizado.fechaAdquisicion,
          vehiculoId: actualizado.id,
        };
        if (porPlaca) {
          await tx.ambulancia.update({ where: { id: porPlaca.id }, data: datosAmbulancia });
        } else {
          await tx.ambulancia.create({ data: {
            ...datosAmbulancia,
            tipo: 'basica',
            equipamiento: [],
          } });
        }
      }
      return mapVehiculo(actualizado);
    });
  } catch (err) {
    if (err.code === 'P2002') throw conflicto('placa_duplicada', 'Ya existe otro vehículo con esa placa');
    throw err;
  }
}

async function actualizarUbicacion(id, lat, lng, { usuarioId, rolCodigo } = {}) {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw invalido('Latitud/longitud fuera de rango', 'ubicacion_invalida');
  }
  const actual = rolCodigo === 'chofer'
    ? await prisma.vehiculo.findFirst({
        where: { id: Number(id), asignaciones: { some: { estado: 'activa', conductor: { usuarioId: Number(usuarioId) } } } },
      })
    : await existenteOFalla(id);
  if (!actual) throw noEncontrado('vehiculo_no_encontrado', 'El vehículo no existe o no está asignado a esta cuenta');
  const actualizado = await prisma.vehiculo.update({
    where: { id: actual.id },
    data: { ubicacionLat: lat, ubicacionLng: lng, ubicacionActualizadaEn: new Date() },
  });

  // La ficha de ambulancia mantiene sus campos históricos por compatibilidad,
  // pero la ubicación de referencia queda centralizada en vehiculos.
  if (actual.tipo === 'ambulancia') {
    await prisma.ambulancia.updateMany({
      where: { vehiculoId: actual.id },
      data: { ubicacionLat: lat, ubicacionLng: lng, ubicacionActualizadaEn: actualizado.ubicacionActualizadaEn },
    });
  }
  return mapVehiculo(actualizado);
}

function bloquearVehiculo(tx, id) {
  return sqlDeRegistro(tx, 'vehiculo', { id: Number(id) }, () => tx.$queryRaw`SELECT veh_id FROM vehiculos WHERE veh_id = ${Number(id)} FOR UPDATE`);
}

// ── Resumen para el dashboard ───────────────────────────────────────
async function resumen() {
  const hoy = hoyISO();
  const limite = sumarDias(hoy, DIAS_AVISO_LICENCIA);
  const [
    porEstado, porTipo, asignacionesActivas, salidasEnCurso, licenciasVencidas, licenciasPorVencer,
    mant, repuestosCriticos,
  ] = await Promise.all([
    prisma.vehiculo.groupBy({ by: ['estado'], _count: { _all: true } }),
    prisma.vehiculo.groupBy({ by: ['tipo'], _count: { _all: true } }),
    prisma.asignacionVehiculo.count({ where: { estado: 'activa' } }),
    prisma.salidaVehiculo.count({ where: { estado: 'en_curso' } }),
    prisma.conductor.count({ where: { estado: 'activo', fechaVencimientoLicencia: { lt: fechaDia(hoy, 'hoy') } } }),
    prisma.conductor.count({
      where: { estado: 'activo', fechaVencimientoLicencia: { gte: fechaDia(hoy, 'hoy'), lte: fechaDia(limite, 'limite') } },
    }),
    mantenimientos.contarAbiertos(),
    repuestos.contarCriticos(),
  ]);
  const cuenta = (filas, campo) => Object.fromEntries(filas.map((f) => [f[campo], f._count._all]));
  const estados = cuenta(porEstado, 'estado');
  const total = porEstado.reduce((acc, f) => acc + f._count._all, 0);
  return {
    total_vehiculos: total,
    por_estado: {
      disponible: estados.disponible || 0,
      asignado: estados.asignado || 0,
      en_mantenimiento: estados.en_mantenimiento || 0,
      fuera_de_servicio: estados.fuera_de_servicio || 0,
    },
    por_tipo: cuenta(porTipo, 'tipo'),
    asignaciones_activas: asignacionesActivas,
    salidas_en_curso: salidasEnCurso,
    licencias_vencidas: licenciasVencidas,
    licencias_por_vencer: licenciasPorVencer,
    dias_aviso_licencia: DIAS_AVISO_LICENCIA,
    mantenimientos_en_proceso: mant.enProceso,
    mantenimientos_prolongados: mant.prolongados,
    dias_mantenimiento_prolongado: mantenimientos.DIAS_PROLONGADO,
    repuestos_stock_critico: repuestosCriticos,
  };
}

module.exports = { listar, obtener, crear, actualizar, actualizarUbicacion, resumen, normalizarVehiculo, mapVehiculo };
