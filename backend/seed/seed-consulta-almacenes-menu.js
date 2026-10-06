require('dotenv').config();
const prisma = require('../src/config/prisma-client');

async function main() {
  const menus = [
    {
      id: 1512, moduloId: 15, nombre: 'Consulta por Código', icono: 'barcode-outline',
      ruta: '/almacenes/consulta', orden: 12,
    },
    {
      id: 309, moduloId: 3, nombre: 'Reporte de citas', icono: 'document-text-outline',
      ruta: '/reserva-fichas/reporte', orden: 9,
    },
  ];
  for (const menu of menus) {
    const data = { ...menu, padreId: null, activo: true, grupo: null };
    await prisma.itemMenu.upsert({ where: { id: menu.id }, update: data, create: data });
  }
  console.log('Menús de Consulta por Código y Reporte de citas actualizados.');
}

main()
  .catch((error) => {
    console.error('No se pudo actualizar el menú de Almacenes:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
