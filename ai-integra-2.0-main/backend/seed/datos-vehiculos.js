// Datos de ejemplo del módulo Vehículos (tomados del sistema PHP original, depurados).
// Reutilizado por seed/seed.js y por scripts/instalar-vehiculos.js.
async function sembrarVehiculos(prisma) {
  const existentes = await prisma.vehiculo.count();
  if (existentes > 0) {
    console.log('Vehículos ya sembrados, se omite.');
    return;
  }

  // Datos de ejemplo tomados del sistema PHP original (modulovehiculos), depurados
  // para que sean coherentes: todo vehículo 'asignado' tiene su asignación activa.
  const vehiculos = [
    { placa: 'ABC-123', marca: 'Toyota', modelo: 'Hilux', anio: 2020, color: 'Blanco', tipo: 'camioneta', numeroMotor: 'MOT-001', numeroChasis: 'CHAS-001', capacidadPasajeros: 5, kilometraje: 45000, estado: 'disponible', fechaAdquisicion: new Date('2020-06-15') },
    { placa: 'DEF-456', marca: 'Mercedes', modelo: 'Sprinter', anio: 2019, color: 'Blanco', tipo: 'ambulancia', numeroMotor: 'MOT-002', numeroChasis: 'CHAS-002', capacidadPasajeros: 10, kilometraje: 80200, estado: 'asignado', fechaAdquisicion: new Date('2019-11-20') },
    { placa: 'GHI-789', marca: 'Nissan', modelo: 'Versa', anio: 2021, color: 'Gris', tipo: 'automovil', numeroMotor: 'MOT-003', numeroChasis: 'CHAS-003', capacidadPasajeros: 5, kilometraje: 25000, estado: 'en_mantenimiento', fechaAdquisicion: new Date('2021-03-10') },
    { placa: 'JKL-012', marca: 'Ford', modelo: 'Ecosport', anio: 2020, color: 'Rojo', tipo: 'automovil', numeroMotor: 'MOT-004', numeroChasis: 'CHAS-004', capacidadPasajeros: 5, kilometraje: 35000, estado: 'disponible', fechaAdquisicion: new Date('2020-08-05') },
    { placa: 'MNO-345', marca: 'Volkswagen', modelo: 'Amarok', anio: 2022, color: 'Negro', tipo: 'camioneta', numeroMotor: 'MOT-005', numeroChasis: 'CHAS-005', capacidadPasajeros: 5, kilometraje: 15300, estado: 'asignado', fechaAdquisicion: new Date('2022-01-25') },
    { placa: 'PQR-678', marca: 'Toyota', modelo: 'Corolla', anio: 2022, color: 'Blanco', tipo: 'automovil', numeroMotor: 'MOT-006', numeroChasis: 'CHAS-006', capacidadPasajeros: 5, kilometraje: 18000, estado: 'disponible', fechaAdquisicion: new Date('2022-04-10') },
    { placa: 'STU-901', marca: 'Mercedes-Benz', modelo: 'Sprinter', anio: 2021, color: 'Blanco', tipo: 'ambulancia', numeroMotor: 'MOT-007', numeroChasis: 'CHAS-007', capacidadPasajeros: 12, kilometraje: 45000, estado: 'disponible', fechaAdquisicion: new Date('2021-08-20') },
    { placa: 'BCD-890', marca: 'Mercedes-Benz', modelo: 'Vito', anio: 2020, color: 'Blanco', tipo: 'furgon', numeroMotor: 'MOT-010', numeroChasis: 'CHAS-010', capacidadPasajeros: 8, kilometraje: 68000, estado: 'fuera_de_servicio', fechaAdquisicion: new Date('2020-11-30') },
  ];
  const conductores = [
    { nombreCompleto: 'Juan Pérez', ci: '12345678', numeroLicencia: 'LIC-001', categoriaLicencia: 'B', fechaVencimientoLicencia: new Date('2027-12-31'), telefono: '70011111', correo: 'juan.perez@clinica.com', estado: 'activo' },
    { nombreCompleto: 'María Gómez', ci: '87654321', numeroLicencia: 'LIC-002', categoriaLicencia: 'B', fechaVencimientoLicencia: new Date('2027-11-15'), telefono: '70022222', correo: 'maria.gomez@clinica.com', estado: 'activo' },
    { nombreCompleto: 'Carlos Rojas', ci: '11223344', numeroLicencia: 'LIC-003', categoriaLicencia: 'C', fechaVencimientoLicencia: new Date('2028-05-20'), telefono: '70033333', correo: 'carlos.rojas@clinica.com', estado: 'activo' },
    { nombreCompleto: 'Ana Flores', ci: '44332211', numeroLicencia: 'LIC-004', categoriaLicencia: 'A', fechaVencimientoLicencia: new Date('2025-09-10'), telefono: '70044444', correo: 'ana.flores@clinica.com', estado: 'activo' }, // licencia vencida a propósito
    { nombreCompleto: 'Luis Mendoza', ci: '55667788', numeroLicencia: 'LIC-005', categoriaLicencia: 'B', fechaVencimientoLicencia: new Date('2028-03-01'), telefono: '70055555', correo: 'luis.mendoza@clinica.com', estado: 'inactivo' },
    { nombreCompleto: 'Roberto Fernández', ci: '66778899', numeroLicencia: 'LIC-006', categoriaLicencia: 'B', fechaVencimientoLicencia: new Date('2027-08-15'), telefono: '70066666', correo: 'roberto.fernandez@clinica.com', estado: 'activo' },
    { nombreCompleto: 'Patricia Suárez', ci: '77889900', numeroLicencia: 'LIC-007', categoriaLicencia: 'B', fechaVencimientoLicencia: new Date('2028-03-20'), telefono: '70077777', correo: 'patricia.suarez@clinica.com', estado: 'activo' },
  ];

  const veh = {};
  for (const v of vehiculos) veh[v.placa] = await prisma.vehiculo.create({ data: v });
  const cnd = {};
  for (const c of conductores) cnd[c.ci] = await prisma.conductor.create({ data: c });

  const usuario = await prisma.usuario.findFirst({ orderBy: { id: 'asc' } });
  const usuarioRegistroId = usuario ? usuario.id : 1;

  // Asignaciones activas (una por vehículo 'asignado') + un par ya finalizadas.
  const asigSprinter = await prisma.asignacionVehiculo.create({ data: { vehiculoId: veh['DEF-456'].id, conductorId: cnd['87654321'].id, fechaInicio: new Date('2026-07-01T08:00:00'), observacionesInicio: 'Asignación para ambulancia, conductora María Gómez' } });
  await prisma.asignacionVehiculo.create({ data: { vehiculoId: veh['MNO-345'].id, conductorId: cnd['11223344'].id, fechaInicio: new Date('2026-07-10T09:00:00'), observacionesInicio: 'Asignación para camioneta Amarok, conductor Carlos Rojas' } });
  await prisma.asignacionVehiculo.create({ data: { vehiculoId: veh['ABC-123'].id, conductorId: cnd['12345678'].id, fechaInicio: new Date('2026-06-01T08:00:00'), fechaFin: new Date('2026-06-30T18:00:00'), estado: 'finalizada', observacionesInicio: 'Asignación inicial', observacionesCierre: 'Finalizada por fin de mes' } });

  // Una salida ya cerrada con su entrada, y una salida en curso.
  const salidaCerrada = await prisma.salidaVehiculo.create({ data: { asignacionId: asigSprinter.id, fechaHoraSalida: new Date('2026-07-03T14:00:00'), kilometrajeSalida: 80120, destino: 'Clínica Sur', motivo: 'Traslado de material', unidadSolicitante: 'Logística', valeCombustible: '5851', litrosCombustible: 15, estado: 'finalizada', usuarioRegistroId } });
  await prisma.entradaVehiculo.create({ data: { salidaId: salidaCerrada.id, fechaHoraEntrada: new Date('2026-07-03T17:00:00'), kilometrajeEntrada: 80200, observaciones: 'Regreso sin novedades', usuarioRegistroId } });
  await prisma.salidaVehiculo.create({ data: { asignacionId: asigSprinter.id, fechaHoraSalida: new Date('2026-09-28T09:00:00'), kilometrajeSalida: 80200, destino: 'Hospital Central', motivo: 'Traslado de paciente', unidadSolicitante: 'Dirección de Hospital', nombreAutoriza: 'Dr. Ricardo Flores', valeCombustible: '5850', litrosCombustible: 20, estado: 'en_curso', usuarioRegistroId } });

  console.log(`Vehículos migrados: ${vehiculos.length}, conductores: ${conductores.length}, 3 asignaciones, 2 salidas`);
}

module.exports = { sembrarVehiculos };
