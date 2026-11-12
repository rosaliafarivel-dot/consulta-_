const prisma = require('../src/config/prisma-client');

async function main() {
  const admin = await prisma.rol.findUnique({ where: { codigo: 'admin' } });
  if (!admin) throw new Error('No existe el rol Administrador. No se modificó el menú.');
  let modulo = await prisma.modulo.findFirst({ where: { ruta: '/rrhh' } });
  if (!modulo) modulo = await prisma.modulo.create({ data: { nombre: 'Recursos Humanos', descripcion: 'Gestión de personal, contratos, asistencia y vacaciones', icono: 'people-outline', ruta: '/rrhh', orden: 90, color: '#f28c28', grupo: 'ADMINISTRACIÓN', activo: true } });
  await prisma.moduloRol.upsert({ where: { moduloId_rolId: { moduloId: modulo.id, rolId: admin.id } }, create: { moduloId: modulo.id, rolId: admin.id }, update: {} });
  const menus = [
    { ruta: '/rrhh?seccion=inicio', nombre: 'Inicio RR.HH.', icono: 'home-outline', orden: 1, grupo: 'PERSONAL' },
    { ruta: '/rrhh?seccion=personal', nombre: 'Gestión de personal', icono: 'people-outline', orden: 2, grupo: 'PERSONAL' },
    { ruta: '/rrhh?seccion=contratos', nombre: 'Contratos', icono: 'document-text-outline', orden: 3, grupo: 'GESTIÓN LABORAL' },
    { ruta: '/rrhh?seccion=expedientes', nombre: 'File y contrataciones', icono: 'folder-open-outline', orden: 4, grupo: 'GESTIÓN LABORAL' },
    { ruta: '/rrhh?seccion=licencias', nombre: 'Licencias y papeletas', icono: 'calendar-outline', orden: 5, grupo: 'GESTIÓN LABORAL' },
    { ruta: '/rrhh?seccion=cit', nombre: 'Bajas médicas (CIT)', icono: 'medkit-outline', orden: 6, grupo: 'GESTIÓN LABORAL' },
    { ruta: '/rrhh?seccion=consultoria', nombre: 'Consultoría en línea', icono: 'briefcase-outline', orden: 7, grupo: 'CONSULTORÍA' },
    { ruta: '/rrhh?seccion=adendas', nombre: 'Adendas de consultoría', icono: 'document-attach-outline', orden: 8, grupo: 'CONSULTORÍA' },
    { ruta: '/rrhh?seccion=informes', nombre: 'Informes de consultoría', icono: 'clipboard-outline', orden: 9, grupo: 'CONSULTORÍA' },
    { ruta: '/rrhh?seccion=declaraciones', nombre: 'Declaraciones juradas', icono: 'ribbon-outline', orden: 10, grupo: 'CUMPLIMIENTO' },
    { ruta: '/rrhh?seccion=asistencia', nombre: 'Asistencia', icono: 'time-outline', orden: 11, grupo: 'GESTIÓN LABORAL' },
    { ruta: '/rrhh?seccion=vacaciones', nombre: 'Vacaciones anuales', icono: 'sunny-outline', orden: 12, grupo: 'GESTIÓN LABORAL' },
    { ruta: '/rrhh?seccion=configuracion', nombre: 'Configuración', icono: 'settings-outline', orden: 13, grupo: 'CONFIGURACIÓN' },
  ];
  // Desactiva el acceso anterior sin query para no duplicar Gestión de personal.
  await prisma.itemMenu.updateMany({ where: { moduloId: modulo.id, ruta: '/rrhh' }, data: { activo: false } });
  for (const item of menus) {
    const existente = await prisma.itemMenu.findFirst({ where: { moduloId: modulo.id, ruta: item.ruta } });
    if (existente) await prisma.itemMenu.update({ where: { id: existente.id }, data: { ...item, activo: true } });
    else await prisma.itemMenu.create({ data: { moduloId: modulo.id, ...item, activo: true } });
  }
  console.log('Menú de Recursos Humanos sincronizado con sus flujos operativos.');
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
