import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // 1. Regionales (14)
  const regionalesData = [
    { codigo: 'LA_PAZ', nombre: 'Regional La Paz', activo: true },
    { codigo: 'SANTA_CRUZ', nombre: 'Regional Santa Cruz', activo: true },
    { codigo: 'COCHABAMBA', nombre: 'Regional Cochabamba', activo: true },
    { codigo: 'ORURO', nombre: 'Regional Oruro', activo: true },
    { codigo: 'POTOSI', nombre: 'Regional Potosí', activo: true },
    { codigo: 'CHUQUISACA', nombre: 'Regional Sucre', activo: true },
    { codigo: 'TARIJA', nombre: 'Regional Tarija', activo: true },
    { codigo: 'BENI', nombre: 'Regional Trinidad', activo: true },
    { codigo: 'PANDO', nombre: 'Regional Cobija', activo: true },
    { codigo: 'OFICINA_NACIONAL', nombre: 'Oficina Nacional', activo: true },
    { codigo: 'TUPIZA', nombre: 'Regional Tupiza', activo: true },
    { codigo: 'BENI_RIBERALTA', nombre: 'Regional Riberalta', activo: true },
    { codigo: 'TARIJA_YACUIBA', nombre: 'Sub Regional Yacuiba', activo: true },
    { codigo: 'HOSPITAL_LA_PAZ', nombre: 'Hospital La Paz', activo: true },
    { codigo: 'EL_ALTO', nombre: 'El Alto', activo: false },
    { codigo: 'HOSPITAL_OBRAJES_14', nombre: 'Hospital Obrajes Calle 14', activo: false },
    { codigo: 'POLICONSULTORIO', nombre: 'Policonsultorio', activo: false },
    { codigo: 'POLICONSULTORIO_EL_ALTO', nombre: 'Policonsultorio El Alto', activo: false },
  ];

  const regionalesMap: Record<string, number> = {};
  for (const reg of regionalesData) {
    const r = await prisma.regional.upsert({
      where: { codigo: reg.codigo },
      update: { nombre: reg.nombre, activo: reg.activo },
      create: reg,
    });
    regionalesMap[reg.codigo] = r.id;
  }

  // 2. Roles
  const rolesData = [
    { nombre: 'Administrador', descripcion: 'Acceso total en su regional: gestión de personal, contratos, vacaciones, file y usuarios' },
    { nombre: 'Supervisor', descripcion: 'Solo lectura (ver todo sin editar ni añadir personal); Gestor Nacional crea usuarios regionales' },
    { nombre: 'Empleado', descripcion: 'Autoservicio: consulta su file y solicita vacaciones o permisos' },
    { nombre: 'Recursos Humanos', descripcion: 'Gestión de personal, contratos, adendas, vacaciones y bajas; portal personal propio' },
  ];
  const rolesMap: Record<string, number> = {};
  for (const rol of rolesData) {
    const r = await prisma.rol.upsert({
      where: { nombre: rol.nombre },
      update: { descripcion: rol.descripcion },
      create: rol,
    });
    rolesMap[rol.nombre] = r.id;
  }

  // 3. Tipos de contrato y modalidades de file
  const tiposContratoData = [
    { nombre: 'ITEM', descripcion: 'Personal de Planta (Ítem)', codigo: 'ITEM' },
    { nombre: 'CONTRATO', descripcion: 'Personal a Contrato Fijo', codigo: 'CONTRATO' },
    { nombre: 'CONSULTORIA', descripcion: 'Consultor en Línea / Producto', codigo: 'CONSULTORIA' },
  ];
  for (const tc of tiposContratoData) {
    const tipo = await prisma.tipoContrato.upsert({
      where: { nombre: tc.nombre },
      update: { descripcion: tc.descripcion },
      create: { nombre: tc.nombre, descripcion: tc.descripcion },
    });
    await prisma.fileModalidad.upsert({
      where: { codigo: tc.codigo },
      update: { nombre: tc.descripcion, idTipoContrato: tipo.id },
      create: { codigo: tc.codigo, nombre: tc.descripcion, idTipoContrato: tipo.id },
    });
  }

  // 4. Categorías y requisitos de File
  const categorias = [
    { nombre: '1. Documentos Institucionales y Declaraciones', orden: 1 },
    { nombre: '2. Documentos Personales', orden: 2 },
    { nombre: '3. Formación Académica y Experiencia', orden: 3 },
    { nombre: '4. Designación y Afiliación', orden: 4 },
  ];
  const catMap: Record<string, number> = {};
  for (const c of categorias) {
    const cat = await prisma.fileCategoria.upsert({
      where: { nombre: c.nombre },
      update: { orden: c.orden },
      create: c,
    });
    catMap[c.nombre] = cat.id;
  }

  const modalidades = await prisma.fileModalidad.findMany();
  const existingReqs = await prisma.fileRequisito.count();
  if (existingReqs === 0) {
    const reqTemplates = [
      { cat: '2. Documentos Personales', nombre: 'Cédula de Identidad vigente', orden: 1, obligatorio: true },
      { cat: '2. Documentos Personales', nombre: 'Certificado de Nacimiento', orden: 2, obligatorio: true },
      { cat: '1. Documentos Institucionales y Declaraciones', nombre: 'Certificado Ley N° 1178 (CGE/EGPP)', orden: 3, obligatorio: true },
      { cat: '1. Documentos Institucionales y Declaraciones', nombre: 'Declaración Jurada de Bienes y Rentas (CGE)', orden: 4, obligatorio: true },
      { cat: '1. Documentos Institucionales y Declaraciones', nombre: 'Certificado REJAP y CENVI', orden: 5, obligatorio: true },
      { cat: '3. Formación Académica y Experiencia', nombre: 'Curriculum Vitae documentado', orden: 6, obligatorio: true },
      { cat: '3. Formación Académica y Experiencia', nombre: 'Título en Provisión Nacional', orden: 7, obligatorio: false },
      { cat: '4. Designación y Afiliación', nombre: 'Memorándum / Contrato de Trabajo', orden: 8, obligatorio: true },
    ];
    for (const mod of modalidades) {
      for (const req of reqTemplates) {
        await prisma.fileRequisito.create({
          data: {
            idModalidad: mod.id,
            idCategoria: catMap[req.cat],
            nombre: req.nombre,
            orden: req.orden,
            obligatorio: req.obligatorio,
            activo: true,
          },
        });
      }
    }
  }

  // 5. Tipos de documento y tipos de permiso
  for (const td of ['Cédula de Identidad', 'Curriculum Vitae', 'Título Profesional', 'Contrato', 'Memorándum', 'Otro']) {
    await prisma.tipoDocumento.upsert({
      where: { nombre: td },
      update: {},
      create: { nombre: td },
    });
  }

  const tiposPermiso = [
    { nombre: 'Vacación Anual (Form. DPN-02)', requiereRespaldo: true, descuentaVacacion: true },
    { nombre: 'Licencia con Goce de Haberes (Form. AF-04)', requiereRespaldo: true, descuentaVacacion: false },
    { nombre: 'Permiso Particular', requiereRespaldo: false, descuentaVacacion: true },
    { nombre: 'Comisión de Servicio', requiereRespaldo: true, descuentaVacacion: false },
  ];
  for (const tp of tiposPermiso) {
    await prisma.tipoPermiso.upsert({
      where: { nombre: tp.nombre },
      update: { requiereRespaldo: tp.requiereRespaldo, descuentaVacacion: tp.descuentaVacacion },
      create: tp,
    });
  }

  // 6. Configuración de asistencia para cada regional activa
  for (const reg of regionalesData.filter((r) => r.activo)) {
    const idReg = regionalesMap[reg.codigo];
    await prisma.configuracionAsistencia.upsert({
      where: { idRegional: idReg },
      update: {},
      create: { idRegional: idReg, horaEntrada: '08:30:00', minutosTolerancia: 10, horaSalida: '16:30:00' },
    });
  }

  // 7. Usuarios iniciales (adminLaPaz, gestor, y admins regionales)
  const hashAdminLaPaz = await bcrypt.hash('adminLaPaz', 10);
  const hashGestor = await bcrypt.hash('*kdu140876$', 10);
  const hashRegional = await bcrypt.hash('kdu140876', 10);

  await prisma.usuario.upsert({
    where: { nombreUsuario: 'adminLaPaz' },
    update: { passwordHash: hashAdminLaPaz, idRol: rolesMap['Administrador'], idRegional: regionalesMap['LA_PAZ'], activo: true, accesoTotal: true },
    create: {
      nombreUsuario: 'adminLaPaz',
      passwordHash: hashAdminLaPaz,
      nombreCompleto: 'Administrador La Paz',
      idRol: rolesMap['Administrador'],
      idRegional: regionalesMap['LA_PAZ'],
      activo: true,
      debeCambiarPassword: false,
      accesoTotal: true,
    },
  });

  await prisma.usuario.upsert({
    where: { nombreUsuario: 'gestor' },
    update: { passwordHash: hashGestor, idRol: rolesMap['Supervisor'], idRegional: regionalesMap['LA_PAZ'], activo: true, accesoTotal: true },
    create: {
      nombreUsuario: 'gestor',
      passwordHash: hashGestor,
      nombreCompleto: 'Gestor Nacional',
      idRol: rolesMap['Supervisor'],
      idRegional: regionalesMap['LA_PAZ'],
      activo: true,
      debeCambiarPassword: false,
      accesoTotal: true,
    },
  });

  const regionalAdmins: Array<{ user: string; codigo: string }> = [
    { user: 'admin.santacruz', codigo: 'SANTA_CRUZ' },
    { user: 'admin.cochabamba', codigo: 'COCHABAMBA' },
    { user: 'admin.oruro', codigo: 'ORURO' },
    { user: 'admin.potosi', codigo: 'POTOSI' },
    { user: 'admin.chuquisaca', codigo: 'CHUQUISACA' },
    { user: 'admin.tarija', codigo: 'TARIJA' },
    { user: 'admin.beni', codigo: 'BENI' },
    { user: 'admin.pando', codigo: 'PANDO' },
    { user: 'admin.nacional', codigo: 'OFICINA_NACIONAL' },
    { user: 'admin.obrajes', codigo: 'HOSPITAL_OBRAJES_14' },
    { user: 'admin.policonsultorio', codigo: 'POLICONSULTORIO' },
    { user: 'admin.policonsultorio_elalto', codigo: 'POLICONSULTORIO_EL_ALTO' },
  ];

  for (const ra of regionalAdmins) {
    await prisma.usuario.upsert({
      where: { nombreUsuario: ra.user },
      update: { passwordHash: hashRegional, idRol: rolesMap['Administrador'], idRegional: regionalesMap[ra.codigo], activo: true, accesoTotal: true },
      create: {
        nombreUsuario: ra.user,
        passwordHash: hashRegional,
        nombreCompleto: `Administrador ${ra.codigo}`,
        idRol: rolesMap['Administrador'],
        idRegional: regionalesMap[ra.codigo],
        activo: true,
        debeCambiarPassword: false,
        accesoTotal: true,
      },
    });
  }

  console.log('Seed completado: 14 regionales, roles, catálogos y usuarios iniciales creados.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
