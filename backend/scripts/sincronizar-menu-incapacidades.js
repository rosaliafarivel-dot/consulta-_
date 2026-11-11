const prisma = require('../src/config/prisma-client');

async function main() {
  const modulo = await prisma.modulo.findFirst({ where: { ruta: '/afiliacion' } });
  if (!modulo) throw new Error('No existe el módulo Afiliación. No se modificó el menú.');
  const items = [
    { ruta: '/afiliacion/incapacidades', nombre: 'Incapacidades temporales', icono: 'medical-outline', orden: 9, grupo: 'SUBSIDIOS' },
    { ruta: '/afiliacion/subsidios', nombre: 'Formularios y subsidios', icono: 'document-text-outline', orden: 10, grupo: 'SUBSIDIOS' },
  ];
  for (const item of items) {
    const data = { moduloId: modulo.id, ...item, activo: true };
    const existente = await prisma.itemMenu.findFirst({ where: { moduloId: modulo.id, ruta: item.ruta } });
    if (existente) await prisma.itemMenu.update({ where: { id: existente.id }, data });
    else await prisma.itemMenu.create({ data });
  }
  console.log('Menús de incapacidad y subsidios sincronizados.');
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
