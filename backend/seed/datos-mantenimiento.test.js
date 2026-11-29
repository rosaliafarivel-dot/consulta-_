const { sembrarMantenimiento } = require('./datos-mantenimiento');

// Prisma falso en memoria: sólo lo que usa la siembra.
function prismaFalso({ placas = ['GHI-789', 'ABC-123', 'JKL-012'], talleres = 0 } = {}) {
  let seq = 0;
  const db = { talleres: [], repuestos: [], mantenimientos: [], lineas: [], vehiculos: placas.map((placa) => ({ id: ++seq, placa, estado: 'disponible' })) };
  const crear = (tabla) => async ({ data }) => { const fila = { id: ++seq, ...data }; db[tabla].push(fila); return fila; };
  return {
    db,
    taller: { count: async () => talleres, create: crear('talleres') },
    repuesto: { count: async () => 0, create: crear('repuestos') },
    usuario: { findFirst: async () => ({ id: 42 }) },
    vehiculo: {
      findUnique: async ({ where }) => db.vehiculos.find((v) => v.placa === where.placa) || null,
      update: async ({ where, data }) => Object.assign(db.vehiculos.find((v) => v.id === where.id), data),
    },
    mantenimiento: { create: crear('mantenimientos') },
    mantenimientoRepuesto: { create: async ({ data }) => { db.lineas.push(data); return data; } },
  };
}

test('siembra 2 talleres, 11 repuestos y 3 mantenimientos coherentes', async () => {
  const p = prismaFalso();
  await sembrarMantenimiento(p);
  expect(p.db.talleres).toHaveLength(2);
  expect(p.db.repuestos).toHaveLength(11);
  expect(p.db.mantenimientos).toHaveLength(3);
  expect(p.db.lineas).toHaveLength(3);
  // los abiertos dejan al vehículo en_mantenimiento; el finalizado no lo toca
  const estado = (placa) => p.db.vehiculos.find((v) => v.placa === placa).estado;
  expect(estado('GHI-789')).toBe('en_mantenimiento');
  expect(estado('JKL-012')).toBe('en_mantenimiento');
  expect(estado('ABC-123')).toBe('disponible');
  expect(p.db.mantenimientos.every((m) => m.usuarioRegistroId === 42)).toBe(true);
});

test('no hay dos mantenimientos abiertos sobre el mismo vehículo', async () => {
  const p = prismaFalso();
  await sembrarMantenimiento(p);
  const abiertos = p.db.mantenimientos.filter((m) => m.estado === 'en_proceso').map((m) => m.vehiculoId);
  expect(new Set(abiertos).size).toBe(abiertos.length);
});

test('es idempotente: si ya hay talleres no hace nada', async () => {
  const p = prismaFalso({ talleres: 2 });
  await sembrarMantenimiento(p);
  expect(p.db.repuestos).toHaveLength(0);
  expect(p.db.mantenimientos).toHaveLength(0);
});

test('omite el mantenimiento cuyo vehículo no existe', async () => {
  const p = prismaFalso({ placas: ['ABC-123'] });
  await sembrarMantenimiento(p);
  expect(p.db.mantenimientos).toHaveLength(1);
});
