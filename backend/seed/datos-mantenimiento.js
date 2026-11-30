// Datos de ejemplo de talleres, repuestos y mantenimientos (del sistema PHP original, depurados).
// Reutilizado por seed/seed.js y por scripts/instalar-vehiculos.js.
// Requiere que existan los vehículos de ejemplo (por placa); si falta alguno, omite ese mantenimiento.
async function sembrarMantenimiento(prisma) {
  if ((await prisma.taller.count()) > 0 || (await prisma.repuesto.count()) > 0) {
    console.log('Talleres/repuestos ya sembrados, se omite.');
    return;
  }

  const t1 = await prisma.taller.create({ data: { nombre: 'Taller Interno - Clínica', tipo: 'interno', especialidad: 'Mecánica general', telefono: '70099887' } });
  const t2 = await prisma.taller.create({ data: { nombre: 'Taller Automotriz Andino', tipo: 'externo', empresaExterna: 'Taller Automotriz Andino', especialidad: 'Planchado y pintura', telefono: '70055443' } });

  // Los stocks son los del sistema original (ya incluyen lo consumido por los mantenimientos de abajo).
  const catalogo = [
    ['REP-0001', 'Filtro de aceite', 'Filtros', 'automovil', 'Estante A1', 15, 5, 45],
    ['REP-0002', 'Pastillas de freno (juego)', 'Frenos', 'automovil', 'Estante B3', 8, 3, 180],
    ['REP-0003', 'Batería 12V 60Ah', 'Eléctrico', 'automovil', 'Caja C2', 2, 2, 650],
    ['REP-0004', 'Llanta 185/65 R15', 'Neumáticos', 'automovil', 'Piso 1 - Ruedas', 4, 4, 420],
    ['REP-0005', 'Filtro de aire', 'Filtros', 'automovil', 'Estante A2', 10, 3, 65],
    ['REP-0006', 'Aceite de motor 5W-30', 'Lubricantes', 'automovil', 'Estante C1', 20, 5, 120],
    ['REP-0007', 'Amortiguador trasero', 'Suspensión', 'automovil', 'Estante D1', 6, 2, 350],
    ['REP-0008', 'Pastillas de freno traseras', 'Frenos', 'camioneta', 'Estante B4', 5, 2, 220],
    ['REP-0009', 'Batería 12V 100Ah (ambulancia)', 'Eléctrico', 'ambulancia', 'Caja C4', 3, 2, 850],
    ['REP-0010', 'Filtro de diésel', 'Filtros', 'ambulancia', 'Estante A3', 8, 3, 95],
    ['REP-0011', 'Llanta 225/75 R16 (ambulancia)', 'Neumáticos', 'ambulancia', 'Piso 2 - Ruedas', 4, 4, 520],
  ];
  const rep = {};
  for (const [codigo, nombre, categoria, tipoVehiculo, ubicacion, stockActual, stockMinimo, costoUnitario] of catalogo) {
    rep[codigo] = await prisma.repuesto.create({ data: { codigo, nombre, categoria, tipoVehiculo, ubicacion, stockActual, stockMinimo, costoUnitario } });
  }

  const usuario = await prisma.usuario.findFirst({ orderBy: { id: 'asc' } });
  const usuarioRegistroId = usuario ? usuario.id : 1;
  const veh = async (placa) => prisma.vehiculo.findUnique({ where: { placa } });

  // Mantenimiento 3 del original estaba sobre un vehículo con asignación activa (incoherente con la regla):
  // aquí se aplica a JKL-012, que está disponible, y el vehículo pasa a 'en_mantenimiento'.
  const casos = [
    { placa: 'GHI-789', taller: t1, tipo: 'preventivo', descripcion: 'Cambio de aceite y filtros', fechaIngreso: '2026-07-20T08:00:00', km: 25200, costoManoObra: 150, estado: 'en_proceso', lineas: [['REP-0001', 2, 45], ['REP-0002', 1, 180]] },
    { placa: 'ABC-123', taller: t2, tipo: 'correctivo', descripcion: 'Reparación de frenos', fechaIngreso: '2026-07-10T09:00:00', fechaSalida: '2026-07-12T17:00:00', km: 45000, costoManoObra: 200, estado: 'finalizado', lineas: [['REP-0003', 1, 650]] },
    { placa: 'JKL-012', taller: t1, tipo: 'preventivo', descripcion: 'Revisión general', fechaIngreso: '2026-07-25T08:00:00', km: 35000, costoManoObra: 100, estado: 'en_proceso', lineas: [] },
  ];
  let creados = 0;
  for (const c of casos) {
    const v = await veh(c.placa);
    if (!v) continue;
    const m = await prisma.mantenimiento.create({
      data: {
        vehiculoId: v.id, tallerId: c.taller.id, tipo: c.tipo, descripcion: c.descripcion,
        fechaIngreso: new Date(c.fechaIngreso), kilometrajeIngreso: c.km,
        fechaSalida: c.fechaSalida ? new Date(c.fechaSalida) : null,
        costoManoObra: c.costoManoObra, estado: c.estado, usuarioRegistroId,
      },
    });
    for (const [codigo, cantidad, costo] of c.lineas) {
      await prisma.mantenimientoRepuesto.create({
        data: { mantenimientoId: m.id, repuestoId: rep[codigo].id, cantidad, costoUnitarioMomento: costo, usuarioRegistroId },
      });
    }
    if (c.estado === 'en_proceso') await prisma.vehiculo.update({ where: { id: v.id }, data: { estado: 'en_mantenimiento' } });
    creados += 1;
  }
  console.log(`Mantenimiento: 2 talleres, ${catalogo.length} repuestos, ${creados} mantenimientos`);
}

module.exports = { sembrarMantenimiento };
