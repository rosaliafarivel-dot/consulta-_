require('dotenv').config();
const prisma = require('../src/config/prisma-client');

/** Une la navegación de Ambulancias a Vehículos sin mover ni borrar sus datos. */
async function main() {
  await prisma.$transaction(async (tx) => {
    await tx.modulo.update({
      where: { id: 18 },
      data: { activo: false },
    });
    await tx.modulo.update({
      where: { id: 23 },
      data: {
        nombre: 'Flota y Ambulancias',
        descripcion: 'Gestión unificada de vehículos, ambulancias, personal, servicios y rastreo GPS',
        orden: 7,
        grupo: 'EMR',
      },
    });

    for (const rolId of [2, 3]) {
      await tx.moduloRol.upsert({
        where: { moduloId_rolId: { moduloId: 23, rolId } },
        update: {},
        create: { moduloId: 23, rolId },
      });
    }

    await tx.itemMenu.update({ where: { id: 1801 }, data: { activo: false } });

    const menus = [
      [1802, 'Personal', '/vehiculos/ambulancias/personal', 9],
      [1803, 'Programación Semanal', '/vehiculos/ambulancias/programacion', 10],
      [1804, 'Servicios', '/vehiculos/ambulancias/servicios', 11],
      [1805, 'Rastreo GPS', '/vehiculos/rastreo', 12],
    ];
    for (const [id, nombre, ruta, orden] of menus) {
      await tx.itemMenu.update({
        where: { id },
        data: { moduloId: 23, nombre, ruta, orden, activo: true },
      });
    }
    await tx.itemMenu.update({
      where: { id: 2301 },
      data: { nombre: 'Flota y Ambulancias', ruta: '/vehiculos/flota', activo: true },
    });
  });

  console.log('Navegación unificada: un módulo Flota y Ambulancias; menús de ambulancias, personal, servicios y GPS dentro de EMR.');
  console.log('Los registros y tablas especializados de ambulancias se conservaron.');
}

main()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
