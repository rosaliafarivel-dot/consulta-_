const prisma = require('../src/config/prisma-client');

async function main() {
  const admin = await prisma.rol.findUnique({ where: { codigo: 'admin' } });
  if (!admin) throw new Error('No existe el rol Administrador. No se modificó el menú.');
  let modulo = await prisma.modulo.findFirst({ where: { ruta: '/rrhh' } });
  if (!modulo) modulo = await prisma.modulo.create({ data: { nombre: 'Recursos Humanos', descripcion: 'Gestión de personal, contratos, asistencia y vacaciones', icono: 'people-outline', ruta: '/rrhh', orden: 90, color: '#f28c28', grupo: 'ADMINISTRACIÓN', activo: true } });
  await prisma.moduloRol.upsert({ where: { moduloId_rolId: { moduloId: modulo.id, rolId: admin.id } }, create: { moduloId: modulo.id, rolId: admin.id }, update: {} });
  let menu = await prisma.itemMenu.findFirst({ where: { moduloId: modulo.id, ruta: '/rrhh' } });
  if (menu) await prisma.itemMenu.update({ where: { id: menu.id }, data: { nombre: 'Personal, contratos y asistencia', activo: true } });
  else await prisma.itemMenu.create({ data: { moduloId: modulo.id, nombre: 'Personal, contratos y asistencia', icono: 'people-outline', ruta: '/rrhh', orden: 1, activo: true } });
  console.log('Menú de Recursos Humanos habilitado para Administrador.');
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
