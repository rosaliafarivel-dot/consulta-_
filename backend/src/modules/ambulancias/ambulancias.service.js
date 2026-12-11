const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

// ── Ambulancias (vehículo + datos técnicos) ─────────────────────────

async function listar() {
  const registros = await prisma.ambulancia.findMany({ orderBy: { id: 'asc' }, include: { vehiculo: true } });
  return registros.map(mapAmbulancia);
}

async function crear(datos) {
  const data = datosDesdeEntrada(datos);
  const existente = await prisma.ambulancia.findUnique({ where: { placa: data.placa } });
  if (existente) {
    throw new ApiError(409, 'placa_duplicada', 'Ya existe una ambulancia con esa placa');
  }
  const creada = await prisma.$transaction(async (tx) => {
    const vehiculo = await tx.vehiculo.upsert({
      where: { placa: data.placa },
      update: datosVehiculoDesdeAmbulancia(data),
      create: datosVehiculoDesdeAmbulancia(data),
    });
    return tx.ambulancia.create({
      data: { ...data, vehiculoId: vehiculo.id },
      include: { vehiculo: true },
    });
  });
  return mapAmbulancia(creada);
}

async function actualizar(id, datos) {
  const existente = await prisma.ambulancia.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'ambulancia_no_encontrada', 'La ambulancia no existe');
  }
  const actualizada = await prisma.$transaction(async (tx) => {
    const cambios = datosDesdeEntrada(datos, true);
    const actual = await tx.ambulancia.findUnique({ where: { id: Number(id) }, include: { vehiculo: true } });
    const combinada = { ...actual, ...cambios };
    let vehiculoId = actual.vehiculoId;
    if (vehiculoId) {
      const datosVehiculo = datosVehiculoDesdeAmbulancia(combinada);
      // Estado, kilometraje y ubicación son datos operativos de Flotas. Una
      // edición de la ficha técnica de Ambulancias no debe sobrescribirlos.
      for (const campo of ['estado', 'kilometraje', 'ubicacionLat', 'ubicacionLng', 'ubicacionActualizadaEn']) {
        delete datosVehiculo[campo];
      }
      await tx.vehiculo.update({ where: { id: vehiculoId }, data: datosVehiculo });
    } else {
      const vehiculo = await tx.vehiculo.upsert({
        where: { placa: combinada.placa },
        update: datosVehiculoDesdeAmbulancia(combinada),
        create: datosVehiculoDesdeAmbulancia(combinada),
      });
      vehiculoId = vehiculo.id;
    }
    return tx.ambulancia.update({
      where: { id: Number(id) },
      data: { ...cambios, vehiculoId },
      include: { vehiculo: true },
    });
  });
  return mapAmbulancia(actualizada);
}

async function actualizarUbicacion(id, lat, lng) {
  const existente = await prisma.ambulancia.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'ambulancia_no_encontrada', 'La ambulancia no existe');
  }
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new ApiError(400, 'ubicacion_invalida', 'Latitud/longitud fuera de rango');
  }
  const actualizada = await prisma.$transaction(async (tx) => {
    const vehiculo = existente.vehiculoId
      ? await tx.vehiculo.update({
          where: { id: existente.vehiculoId },
          data: { ubicacionLat: lat, ubicacionLng: lng, ubicacionActualizadaEn: new Date() },
        })
      : await tx.vehiculo.upsert({
          where: { placa: existente.placa },
          update: { ubicacionLat: lat, ubicacionLng: lng, ubicacionActualizadaEn: new Date() },
          create: { ...datosVehiculoDesdeAmbulancia(existente), ubicacionLat: lat, ubicacionLng: lng, ubicacionActualizadaEn: new Date() },
        });
    return tx.ambulancia.update({
      where: { id: Number(id) },
      data: { ubicacionLat: lat, ubicacionLng: lng, ubicacionActualizadaEn: new Date(), vehiculoId: vehiculo.id },
      include: { vehiculo: true },
    });
  });
  return mapAmbulancia(actualizada);
}

function datosDesdeEntrada(d, parcial = false) {
  const data = {};
  const set = (campo, valor) => { if (!parcial || valor !== undefined) data[campo] = valor; };
  const mayusculas = valor => valor == null ? valor : String(valor).trim().toUpperCase();
  const mayusculasOpcionales = valor => valor == null ? null : (String(valor).trim().toUpperCase() || null);
  if (d.amb_placa !== undefined) set('placa', mayusculas(d.amb_placa));
  if (d.amb_marca !== undefined) set('marca', mayusculas(d.amb_marca));
  if (d.amb_modelo !== undefined) set('modelo', d.amb_modelo);
  if (d.amb_anio !== undefined) set('anio', d.amb_anio);
  if (d.amb_tipo !== undefined) set('tipo', d.amb_tipo);
  if (d.amb_establecimiento_id !== undefined) set('establecimientoId', d.amb_establecimiento_id);
  if (d.amb_estado !== undefined) set('estado', d.amb_estado);
  if (d.amb_numero_chasis !== undefined) set('numeroChasis', mayusculasOpcionales(d.amb_numero_chasis));
  if (d.amb_numero_motor !== undefined) set('numeroMotor', mayusculasOpcionales(d.amb_numero_motor));
  if (d.amb_capacidad_pacientes !== undefined) set('capacidadPacientes', d.amb_capacidad_pacientes);
  if (d.amb_equipamiento !== undefined) set('equipamiento', d.amb_equipamiento);
  if (d.amb_kilometraje !== undefined) set('kilometraje', d.amb_kilometraje);
  if (d.amb_fecha_adquisicion !== undefined) set('fechaAdquisicion', d.amb_fecha_adquisicion ? new Date(d.amb_fecha_adquisicion) : null);
  if (d.amb_fecha_ultimo_mantenimiento !== undefined) set('fechaUltimoMantenimiento', d.amb_fecha_ultimo_mantenimiento ? new Date(d.amb_fecha_ultimo_mantenimiento) : null);
  if (d.amb_fecha_proximo_mantenimiento !== undefined) set('fechaProximoMantenimiento', d.amb_fecha_proximo_mantenimiento ? new Date(d.amb_fecha_proximo_mantenimiento) : null);
  if (!parcial) {
    data.capacidadPacientes = data.capacidadPacientes ?? 1;
    data.equipamiento = data.equipamiento ?? [];
  }
  return data;
}

function datosVehiculoDesdeAmbulancia(a) {
  const estado = ({
    disponible: 'disponible', en_servicio: 'asignado', mantenimiento: 'en_mantenimiento',
    fuera_servicio: 'fuera_de_servicio',
  })[a.estado] ?? 'disponible';
  return {
    placa: String(a.placa ?? '').trim().toUpperCase(),
    marca: String(a.marca ?? '').trim().toUpperCase(),
    modelo: a.modelo,
    anio: a.anio,
    tipo: 'ambulancia',
    estado,
    numeroChasis: a.numeroChasis == null ? null : String(a.numeroChasis).trim().toUpperCase() || null,
    numeroMotor: a.numeroMotor == null ? null : String(a.numeroMotor).trim().toUpperCase() || null,
    capacidadPasajeros: a.capacidadPacientes ?? 1,
    kilometraje: a.kilometraje ?? 0,
    fechaAdquisicion: a.fechaAdquisicion ?? null,
    establecimientoId: a.establecimientoId,
  };
}

function mapAmbulancia(a) {
  return {
    amb_id: a.id,
    amb_placa: String(a.placa ?? '').trim().toUpperCase(),
    amb_marca: String(a.marca ?? '').trim().toUpperCase(),
    amb_modelo: a.modelo,
    amb_anio: a.anio,
    amb_tipo: a.tipo,
    amb_establecimiento_id: a.establecimientoId,
    amb_estado: a.estado,
    amb_numero_chasis: a.numeroChasis == null ? null : String(a.numeroChasis).trim().toUpperCase(),
    amb_numero_motor: a.numeroMotor == null ? null : String(a.numeroMotor).trim().toUpperCase(),
    amb_capacidad_pacientes: a.capacidadPacientes,
    amb_equipamiento: a.equipamiento,
    amb_kilometraje: a.kilometraje,
    amb_fecha_adquisicion: a.fechaAdquisicion ? a.fechaAdquisicion.toISOString().slice(0, 10) : null,
    amb_fecha_ultimo_mantenimiento: a.fechaUltimoMantenimiento ? a.fechaUltimoMantenimiento.toISOString().slice(0, 10) : null,
    amb_fecha_proximo_mantenimiento: a.fechaProximoMantenimiento ? a.fechaProximoMantenimiento.toISOString().slice(0, 10) : null,
    amb_ubicacion_lat: a.vehiculo?.ubicacionLat ?? a.ubicacionLat,
    amb_ubicacion_lng: a.vehiculo?.ubicacionLng ?? a.ubicacionLng,
    amb_ubicacion_actualizada_en: a.vehiculo?.ubicacionActualizadaEn?.toISOString()
      ?? (a.ubicacionActualizadaEn ? a.ubicacionActualizadaEn.toISOString() : null),
  };
}

// ── Personal de ambulancia (choferes/paramédicos) ───────────────────

async function listarPersonal() {
  const registros = await prisma.personalAmbulancia.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapPersonal);
}

async function crearPersonal(datos) {
  const existente = await prisma.personalAmbulancia.findUnique({ where: { ci: datos.pam_ci } });
  if (existente) {
    throw new ApiError(409, 'ci_duplicado', 'Ya existe personal de ambulancia con ese CI');
  }
  const creado = await prisma.personalAmbulancia.create({ data: datosPersonalDesdeEntrada(datos) });
  return mapPersonal(creado);
}

async function actualizarPersonal(id, datos) {
  const existente = await prisma.personalAmbulancia.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'personal_no_encontrado', 'El personal de ambulancia no existe');
  }
  const actualizado = await prisma.personalAmbulancia.update({ where: { id: Number(id) }, data: datosPersonalDesdeEntrada(datos, true) });
  return mapPersonal(actualizado);
}

function datosPersonalDesdeEntrada(d, parcial = false) {
  const data = {};
  const set = (campo, valor) => { if (!parcial || valor !== undefined) data[campo] = valor; };
  if (d.pam_ci !== undefined) set('ci', d.pam_ci);
  if (d.pam_nombre !== undefined) set('nombre', d.pam_nombre);
  if (d.pam_apellido_paterno !== undefined) set('apellidoPaterno', d.pam_apellido_paterno);
  if (d.pam_apellido_materno !== undefined) set('apellidoMaterno', d.pam_apellido_materno);
  if (d.pam_tipo !== undefined) set('tipo', d.pam_tipo);
  if (d.pam_especialidad !== undefined) set('especialidad', d.pam_especialidad || null);
  if (d.pam_licencia_conducir !== undefined) set('licenciaConducir', d.pam_licencia_conducir || null);
  if (d.pam_telefono !== undefined) set('telefono', d.pam_telefono || null);
  if (d.pam_establecimiento_id !== undefined) set('establecimientoId', d.pam_establecimiento_id);
  if (d.pam_estado !== undefined) set('estado', d.pam_estado);
  return data;
}

function mapPersonal(p) {
  return {
    pam_id: p.id,
    pam_ci: p.ci,
    pam_nombre: p.nombre,
    pam_apellido_paterno: p.apellidoPaterno,
    pam_apellido_materno: p.apellidoMaterno,
    pam_tipo: p.tipo,
    pam_especialidad: p.especialidad,
    pam_licencia_conducir: p.licenciaConducir,
    pam_telefono: p.telefono,
    pam_establecimiento_id: p.establecimientoId,
    pam_estado: p.estado,
  };
}

// ── Programación semanal por ambulancia ──────────────────────────────

async function listarProgramacion(ambulanciaId) {
  const where = ambulanciaId ? { ambulanciaId: Number(ambulanciaId) } : {};
  const registros = await prisma.ambulanciaProgramacion.findMany({ where, include: { vehiculo: true }, orderBy: { id: 'asc' } });
  return registros.map(mapProgramacion);
}

// Programación semanal compartida: cada turno se vincula al registro común de flota.
async function listarProgramacionVehiculos(vehiculoId) {
  const where = vehiculoId ? { vehiculoId: Number(vehiculoId) } : { vehiculoId: { not: null } };
  const registros = await prisma.ambulanciaProgramacion.findMany({
    where, include: { vehiculo: true }, orderBy: [{ vehiculo: { placa: 'asc' } }, { id: 'asc' }],
  });
  return registros.map(mapProgramacion);
}

async function crearProgramacionVehiculo(vehiculoId, datos) {
  const vehiculo = await prisma.vehiculo.findUnique({ where: { id: Number(vehiculoId) } });
  if (!vehiculo) throw new ApiError(404, 'vehiculo_no_encontrado', 'El vehículo seleccionado no existe');
  const fecha = fechaProgramacion(datos.apg_fecha);
  const diaSemana = fecha ? diaSemanaFecha(fecha) : datos.apg_dia_semana;
  const destino = String(datos.apg_destino ?? '').trim() || null;
  const motivo = String(datos.apg_motivo ?? '').trim() || null;
  if (fecha && (!destino || !motivo)) {
    throw new ApiError(400, 'datos_invalidos', 'Para programar una salida con fecha, indica destino y motivo');
  }
  const creada = await prisma.ambulanciaProgramacion.create({
    data: {
      vehiculoId: vehiculo.id,
      diaSemana,
      fecha,
      horaInicio: datos.apg_hora_inicio,
      horaFin: datos.apg_hora_fin,
      destino,
      motivo,
      personalIds: datos.apg_personal_ids ?? [],
      activo: datos.apg_activo ?? true,
    },
    include: { vehiculo: true },
  });
  return mapProgramacion(creada);
}

async function crearProgramacion(ambulanciaId, datos) {
  const ambulancia = await prisma.ambulancia.findUnique({ where: { id: Number(ambulanciaId) } });
  if (!ambulancia) {
    throw new ApiError(404, 'ambulancia_no_encontrada', 'La ambulancia no existe');
  }
  const creada = await prisma.ambulanciaProgramacion.create({
    data: {
      ambulanciaId: Number(ambulanciaId),
      vehiculoId: ambulancia.vehiculoId,
      diaSemana: datos.apg_dia_semana,
      horaInicio: datos.apg_hora_inicio,
      horaFin: datos.apg_hora_fin,
      personalIds: datos.apg_personal_ids ?? [],
      activo: datos.apg_activo ?? true,
    },
  });
  return mapProgramacion(creada);
}

async function actualizarProgramacion(id, datos) {
  const existente = await prisma.ambulanciaProgramacion.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'programacion_no_encontrada', 'La programación no existe');
  }
  const data = {};
  if (datos.apg_dia_semana !== undefined) data.diaSemana = datos.apg_dia_semana;
  if (datos.apg_hora_inicio !== undefined) data.horaInicio = datos.apg_hora_inicio;
  if (datos.apg_hora_fin !== undefined) data.horaFin = datos.apg_hora_fin;
  if (datos.apg_personal_ids !== undefined) data.personalIds = datos.apg_personal_ids;
  if (datos.apg_activo !== undefined) data.activo = datos.apg_activo;

  const actualizada = await prisma.ambulanciaProgramacion.update({ where: { id: Number(id) }, data });
  return mapProgramacion(actualizada);
}

async function eliminarProgramacion(id) {
  const existente = await prisma.ambulanciaProgramacion.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'programacion_no_encontrada', 'La programación no existe');
  }
  await prisma.ambulanciaProgramacion.delete({ where: { id: Number(id) } });
}

function mapProgramacion(p) {
  return {
    apg_id: p.id,
    apg_ambulancia_id: p.ambulanciaId ?? null,
    apg_vehiculo_id: p.vehiculoId ?? null,
    veh_placa: p.vehiculo?.placa ?? null,
    veh_marca: p.vehiculo?.marca ?? null,
    veh_modelo: p.vehiculo?.modelo ?? null,
    veh_tipo: p.vehiculo?.tipo ?? null,
    apg_dia_semana: p.diaSemana,
    apg_fecha: p.fecha ? p.fecha.toISOString().slice(0, 10) : null,
    apg_hora_inicio: p.horaInicio,
    apg_hora_fin: p.horaFin,
    apg_destino: p.destino ?? null,
    apg_motivo: p.motivo ?? null,
    apg_personal_ids: p.personalIds,
    apg_activo: p.activo,
  };
}

function fechaProgramacion(valor) {
  if (!valor) return null;
  const texto = String(valor).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    throw new ApiError(400, 'fecha_invalida', 'La fecha debe tener formato YYYY-MM-DD');
  }
  const fecha = new Date(`${texto}T12:00:00.000Z`);
  if (Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== texto) {
    throw new ApiError(400, 'fecha_invalida', 'La fecha indicada no es válida');
  }
  return fecha;
}

function diaSemanaFecha(fecha) {
  return ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][fecha.getUTCDay()];
}

module.exports = {
  listar, crear, actualizar, actualizarUbicacion,
  listarPersonal, crearPersonal, actualizarPersonal,
  listarProgramacion, crearProgramacion, listarProgramacionVehiculos, crearProgramacionVehiculo,
  actualizarProgramacion, eliminarProgramacion,
};
