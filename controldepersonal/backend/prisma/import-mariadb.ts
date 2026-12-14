import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const d = (s: string | null) => (s ? new Date(s) : null);

async function main() {
  console.log('Limpiando tablas existentes en PostgreSQL...');
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      auditoria,
      bienes_rentas_cumpleanos,
      asistencia,
      feriados,
      horarios_referencia,
      configuracion_asistencia,
      bajas_medicas,
      vacaciones_movimientos,
      saldos_vacaciones,
      vacaciones,
      tipos_permiso,
      movimientos_personal,
      historial_modalidades,
      file_documentos,
      expedientes_contratacion,
      file_requisitos,
      file_modalidades,
      file_categorias,
      documentos,
      tipos_documento,
      adendas_contrato,
      contratos,
      usuarios,
      empleados,
      tipos_contrato,
      roles,
      regionales
    RESTART IDENTITY CASCADE;
  `);

  // 1. Regionales (14)
  await prisma.regional.createMany({
    data: [
      { id: 1, codigo: 'LA_PAZ', nombre: 'La Paz', activo: true },
      { id: 2, codigo: 'SANTA_CRUZ', nombre: 'Santa Cruz', activo: true },
      { id: 3, codigo: 'COCHABAMBA', nombre: 'Cochabamba', activo: true },
      { id: 4, codigo: 'ORURO', nombre: 'Oruro', activo: true },
      { id: 5, codigo: 'POTOSI', nombre: 'Potosí', activo: true },
      { id: 6, codigo: 'CHUQUISACA', nombre: 'Chuquisaca', activo: true },
      { id: 7, codigo: 'TARIJA', nombre: 'Tarija', activo: true },
      { id: 8, codigo: 'BENI', nombre: 'Beni', activo: true },
      { id: 9, codigo: 'PANDO', nombre: 'Pando', activo: true },
      { id: 10, codigo: 'OFICINA_NACIONAL', nombre: 'Oficina Nacional', activo: true },
      { id: 11, codigo: 'EL_ALTO', nombre: 'El Alto', activo: false },
      { id: 12, codigo: 'HOSPITAL_OBRAJES_14', nombre: 'Hospital Obrajes Calle 14', activo: true },
      { id: 13, codigo: 'POLICONSULTORIO', nombre: 'Policonsultorio', activo: true },
      { id: 14, codigo: 'POLICONSULTORIO_EL_ALTO', nombre: 'Policonsultorio El Alto', activo: true },
    ],
  });

  // 2. Roles
  await prisma.rol.createMany({
    data: [
      { id: 1, nombre: 'Administrador', descripcion: 'Acceso total: gestión de usuarios/roles, configuración y todos los módulos' },
      { id: 2, nombre: 'Recursos Humanos', descripcion: 'Gestión de personal, contratos, adendas, vacaciones y bajas; portal personal propio' },
      { id: 3, nombre: 'Supervisor', descripcion: 'Ve a su equipo y aprueba o rechaza sus solicitudes de vacaciones y permisos' },
      { id: 4, nombre: 'Empleado', descripcion: 'Autoservicio: consulta su información y solicita vacaciones o permisos' },
      { id: 7, nombre: 'Super Administrador', descripcion: 'Acceso global a las 11 regionales con control total del sistema' },
      { id: 8, nombre: 'Supervisor de Consultoría', descripcion: 'Revisa, observa y aprueba digitalmente informes de consultoría' },
    ],
  });

  // 3. Tipos de contrato
  await prisma.tipoContrato.createMany({
    data: [
      { id: 1, nombre: 'ITEM', descripcion: 'PERSONAL POR ÍTEM' },
      { id: 2, nombre: 'LABORAL', descripcion: 'LABORAL' },
      { id: 3, nombre: 'CONSULTOR', descripcion: 'CONSULTORÍA EN LÍNEA' },
    ],
  });

  // 4. Tipos de documento
  await prisma.tipoDocumento.createMany({
    data: [
      { id: 1, nombre: 'Cédula de identidad', descripcion: 'Cédula de identidad' },
      { id: 2, nombre: 'Currículum vitae', descripcion: 'Currículum vitae' },
      { id: 3, nombre: 'Certificado de antecedentes', descripcion: 'Certificado de antecedentes' },
      { id: 4, nombre: 'Título académico', descripcion: 'Título académico' },
      { id: 5, nombre: 'Otro', descripcion: 'Otro' },
    ],
  });

  // 5. Tipos de permiso
  await prisma.tipoPermiso.createMany({
    data: [
      { id: 1, nombre: 'Vacación Anual', requiereRespaldo: false, descuentaVacacion: true, activo: true },
      { id: 2, nombre: 'Baja Médica (Incapacidad Temporal)', requiereRespaldo: true, descuentaVacacion: false, activo: true },
      { id: 3, nombre: 'Permiso por Fallecimiento (Duelo)', requiereRespaldo: true, descuentaVacacion: false, activo: true },
      { id: 4, nombre: 'Permiso por Matrimonio', requiereRespaldo: true, descuentaVacacion: false, activo: true },
      { id: 5, nombre: 'Permiso por Paternidad / Maternidad', requiereRespaldo: true, descuentaVacacion: false, activo: true },
      { id: 6, nombre: 'Permiso Particular / Otros', requiereRespaldo: false, descuentaVacacion: false, activo: true },
    ],
  });

  // 6. Categorías, Modalidades y Requisitos del File Personal
  await prisma.fileCategoria.createMany({
    data: [
      { id: 1, nombre: '1. Requisitos de Ley', orden: 1 },
      { id: 2, nombre: '2. Documentos Personales y de Filiación', orden: 2 },
      { id: 3, nombre: '3. Respaldos Académicos y Profesionales', orden: 3 },
      { id: 4, nombre: '4. Documentos Administrativos e Internos', orden: 4 },
      { id: 5, nombre: '5. Otros (Módulo de Complementos y Subsidios)', orden: 5 },
    ],
  });

  await prisma.fileModalidad.createMany({
    data: [
      { id: 1, codigo: 'ITEM', nombre: 'Personal por ÍTEM', idTipoContrato: 1 },
      { id: 2, codigo: 'LABORAL', nombre: 'Laboral', idTipoContrato: 2 },
      { id: 3, codigo: 'CONSULTOR', nombre: 'Consultores', idTipoContrato: 3 },
    ],
  });

  const requisitosRaw: Array<[number, number, number, string, string | null, number, number, number]> = [
    [9, 1, 1, 'Certificado de Ley N° 1178', 'Curso CGE o EGPP', 2, 1, 1],
    [10, 1, 1, 'Certificado de Responsabilidad por la Función Pública', null, 3, 1, 1],
    [11, 1, 1, 'Certificado de Idioma Originario', 'Certificado de Idioma Nativo — Avalado por el IPELC', 5, 1, 1],
    [12, 1, 1, 'Declaración Jurada de No Doble Percepción', null, 6, 1, 1],
    [13, 1, 1, 'Declaración Jurada de Bienes y Rentas - CGE', null, 9, 1, 1],
    [14, 1, 1, 'Declaración Jurada de Incompatibilidad', null, 7, 1, 1],
    [15, 1, 1, 'Certificado del CENVI', 'Certificado de No Violencia (CENVI) — Requerimiento de actualización anual', 10, 1, 1],
    [16, 1, 1, 'Certificado del REJAP', 'Certificado de Antecedentes Penales (REJAP) — Requerimiento de actualización anual', 11, 1, 1],
    [17, 1, 2, 'Cédula de Identidad', null, 1, 1, 1],
    [18, 1, 2, 'Certificado de Nacimiento', null, 2, 1, 1],
    [19, 1, 2, 'Libreta de Servicio Militar (Varones)', null, 3, 0, 1],
    [20, 1, 2, 'Certificado del Padrón Electoral', null, 4, 1, 0],
    [21, 1, 3, 'Curriculum Vitae – Formato de la Caja de Salud', null, 1, 0, 1],
    [22, 1, 3, 'Título en Provisión Nacional', null, 2, 0, 1],
    [23, 1, 3, 'Diploma Académico', null, 3, 0, 1],
    [24, 1, 3, 'Matrícula / Carnet de Colegio Profesional', null, 4, 0, 1],
    [25, 1, 3, 'Certificados de Cursos, Postgrados y Seminarios', null, 5, 0, 1],
    [26, 1, 3, 'Certificados de Trabajo y Experiencia Laboral', null, 6, 1, 1],
    [27, 1, 4, 'Memorándums (Designación, Transferencias, Sanciones, etc.)', null, 1, 1, 1],
    [28, 1, 4, 'Formulario / Registro SIGEP', null, 2, 1, 1],
    [29, 1, 4, 'Examen Médico Preocupacional', null, 3, 1, 1],
    [30, 1, 5, 'Certificado de Nacimiento de Hijas/os / Dependientes', null, 1, 0, 1],
    [31, 1, 5, 'Boletas de Vacaciones y Permisos', null, 2, 0, 1],
    [32, 1, 5, 'Documentos Varios / Documentación Complementaria', null, 3, 0, 1],
    [33, 2, 1, 'Contrato de Trabajo', null, 1, 1, 1],
    [34, 2, 1, 'Condiciones de Trabajo', null, 2, 1, 1],
    [35, 2, 1, 'Certificado de Capacitación Ley N° 1178', 'Curso CGE o EGPP', 4, 1, 1],
    [36, 2, 1, 'Certificado de Responsabilidad por la Función Pública', null, 5, 1, 1],
    [37, 2, 1, 'Certificado de Idioma Originario', 'Certificado de Idioma Nativo — Avalado por el IPELC', 7, 1, 1],
    [38, 2, 1, 'Declaración Jurada de Bienes y Rentas (Al Iniciar Contrato)', null, 8, 1, 1],
    [39, 2, 1, 'Declaración Jurada de Incompatibilidad', null, 10, 1, 1],
    [40, 2, 1, 'Declaración Jurada de No Doble Percepción', null, 11, 1, 1],
    [41, 2, 1, 'Certificado del CENVI', 'Certificado de No Violencia (CENVI) — Requerimiento de actualización anual', 13, 1, 1],
    [42, 2, 1, 'Certificado del REJAP', 'Certificado de Antecedentes Penales (REJAP) — Requerimiento de actualización anual', 14, 1, 1],
    [43, 2, 2, 'Cédula de Identidad', null, 1, 1, 1],
    [44, 2, 2, 'Certificado de Nacimiento', null, 2, 1, 1],
    [45, 2, 2, 'Libreta de Servicio Militar (Varones)', null, 3, 1, 1],
    [46, 2, 2, 'Certificado del Padrón Electoral', null, 4, 1, 0],
    [47, 2, 3, 'Curriculum Vitae – Formato de la Caja de Salud', null, 1, 0, 1],
    [48, 2, 3, 'Título en Provisión Nacional', null, 2, 0, 1],
    [49, 2, 3, 'Diploma Académico', null, 3, 0, 1],
    [50, 2, 3, 'Matrícula / Carnet de Colegio Profesional', null, 4, 0, 1],
    [51, 2, 3, 'Certificados de Cursos, Postgrados y Seminarios', null, 5, 0, 1],
    [52, 2, 3, 'Certificados de Trabajo y Experiencia Laboral', null, 6, 1, 1],
    [53, 2, 3, 'Contratos Laborales Previos / Respaldos de Contratación', null, 7, 1, 1],
    [54, 2, 5, 'Certificado de Nacimiento de Hijas/os / Dependientes', null, 1, 1, 1],
    [55, 2, 5, 'Documentos Varios / Documentación Complementaria', null, 2, 0, 1],
    [56, 3, 3, 'Curriculum Vitae', 'CV general', 1, 0, 1],
    [57, 3, 4, 'Certificado POA', 'Certificación POA', 2, 1, 1],
    [58, 3, 4, 'Solicitud de Contrataciones', 'Nota de solicitud', 3, 1, 1],
    [59, 3, 4, 'Formulario Requerimiento', 'Formulario oficial', 4, 1, 1],
    [60, 3, 4, 'Términos de Referencia', 'TDR institucional', 5, 1, 1],
    [61, 3, 3, 'CV Formato Caja', 'Formato CSCyRA', 6, 0, 1],
    [62, 3, 3, 'Respaldo del CV', 'Títulos y certificados', 7, 0, 1],
    [63, 3, 1, 'Certificado de Idiomas', 'Certificado de Idioma Nativo — Avalado por el IPELC', 8, 1, 1],
    [64, 3, 1, 'Certificado Ley 1178', 'CENCAP / EGPP', 9, 1, 1],
    [65, 3, 1, 'Certificado REJAP', 'Certificado de Antecedentes Penales (REJAP) — Requerimiento de actualización anual', 10, 1, 1],
    [66, 3, 2, 'Libreta Militar', 'Varones', 11, 1, 1],
    [67, 3, 2, 'Cédula Identidad', 'C.I. vigente', 12, 1, 1],
    [68, 3, 2, 'Padrón Electoral', 'Certificado OEP', 13, 1, 1],
    [69, 3, 1, 'CUA / NUA', 'Gestora Pública', 14, 1, 1],
    [70, 3, 4, 'Cuenta Banco Unión', 'Registro beneficiario', 15, 1, 1],
    [71, 3, 1, 'Declaración Jurada', 'No incompatibilidad', 16, 1, 1],
    [72, 3, 1, 'NIT', 'Identificación Tributaria', 17, 1, 1],
    [73, 3, 1, 'Registro RUPE', 'Proveedores del Estado', 18, 1, 1],
    [74, 1, 1, 'Declaración Jurada de Veracidad', null, 8, 1, 1],
    [75, 1, 1, 'Políticas Públicas', null, 1, 1, 1],
    [76, 1, 1, 'Certificado en Prevención de Violencia (CGE o EGPP)', 'Curso CGE o EGPP', 11, 1, 0],
    [77, 2, 1, 'Declaración Jurada de Veracidad', null, 12, 1, 1],
    [78, 2, 1, 'Certificado del curso de Políticas Públicas (CGE o EGPP)', 'Curso CGE o EGPP', 3, 1, 1],
    [79, 2, 1, 'Certificado en Prevención de Violencia (CGE o EGPP)', 'Curso CGE o EGPP', 6, 1, 1],
    [80, 3, 1, 'Certificado de No Violencia (CENVI)', 'Requerimiento de actualización anual', 19, 1, 1],
    [81, 3, 1, 'Declaración Jurada de Veracidad', null, 20, 1, 1],
    [82, 3, 1, 'Declaración Jurada de Incompatibilidad', null, 21, 1, 1],
    [83, 3, 1, 'Declaración Jurada de No Doble Percepción', null, 22, 1, 1],
    [84, 3, 1, 'Certificado del curso de Políticas Públicas (CGE o EGPP)', 'Curso CGE o EGPP', 23, 1, 1],
    [85, 3, 1, 'Certificado de Responsabilidad por la Función Pública', null, 24, 1, 1],
    [86, 3, 1, 'Certificado en Prevención de Violencia (CGE o EGPP)', 'Curso CGE o EGPP', 25, 1, 1],
    [87, 2, 1, 'Declaración Jurada de Bienes y Rentas (Al Terminar Contrato)', 'Al concluir el contrato', 9, 1, 1],
    [88, 3, 1, 'Declaración Jurada de Bienes y Rentas (Al Iniciar Contrato)', 'Al iniciar el contrato', 26, 1, 0],
    [89, 3, 1, 'Declaración Jurada de Bienes y Rentas (Al Terminar Contrato)', 'Al concluir el contrato', 27, 1, 0],
    [90, 1, 1, 'Certificado de Prevención de la Violencia', null, 4, 1, 1],
  ];

  await prisma.fileRequisito.createMany({
    data: requisitosRaw.map(([id, idModalidad, idCategoria, nombre, descripcion, orden, obligatorio, activo]) => ({
      id,
      idModalidad,
      idCategoria,
      nombre,
      descripcion,
      orden,
      obligatorio: obligatorio === 1,
      activo: activo === 1,
    })),
  });

  // 7. Feriados 2026 + Configuración de asistencia + Horarios referencia
  await prisma.feriado.createMany({
    data: [
      { id: 1, fecha: new Date('2026-01-01'), descripcion: 'Año Nuevo', nacional: true, idRegional: null },
      { id: 2, fecha: new Date('2026-01-22'), descripcion: 'Día del Estado Plurinacional', nacional: true, idRegional: null },
      { id: 3, fecha: new Date('2026-02-16'), descripcion: 'Carnaval (Lunes)', nacional: true, idRegional: null },
      { id: 4, fecha: new Date('2026-02-17'), descripcion: 'Carnaval (Martes)', nacional: true, idRegional: null },
      { id: 5, fecha: new Date('2026-04-03'), descripcion: 'Viernes Santo', nacional: true, idRegional: null },
      { id: 6, fecha: new Date('2026-05-01'), descripcion: 'Día del Trabajo', nacional: true, idRegional: null },
      { id: 7, fecha: new Date('2026-06-04'), descripcion: 'Corpus Christi', nacional: true, idRegional: null },
      { id: 8, fecha: new Date('2026-06-21'), descripcion: 'Año Nuevo Andino Amazónico', nacional: true, idRegional: null },
      { id: 9, fecha: new Date('2026-07-16'), descripcion: 'Aniversario de La Paz', nacional: false, idRegional: 1 },
      { id: 10, fecha: new Date('2026-08-06'), descripcion: 'Día de la Independencia de Bolivia', nacional: true, idRegional: null },
      { id: 11, fecha: new Date('2026-09-24'), descripcion: 'Aniversario de Santa Cruz', nacional: false, idRegional: 2 },
      { id: 12, fecha: new Date('2026-11-02'), descripcion: 'Día de Todos los Santos', nacional: true, idRegional: null },
      { id: 13, fecha: new Date('2026-12-25'), descripcion: 'Navidad', nacional: true, idRegional: null },
    ],
  });

  await prisma.configuracionAsistencia.create({
    data: { id: 1, idRegional: 1, horaEntrada: '08:30:00', minutosTolerancia: 10, horaSalida: '16:30:00' },
  });

  await prisma.horarioReferencia.create({
    data: { id: 1, idRegional: 1, nombre: 'Jornada estándar', horaEntrada: '08:00:00', horaSalida: '17:00:00', toleranciaMinutos: 10, activo: true },
  });

  // 8. Empleados (modulo_personal)
  await prisma.empleado.createMany({
    data: [
      {
        id: 1,
        nombre: 'VLADIMIR LEONARDO',
        apellido: 'QUISBERT RIOS',
        cargo: 'DESARROLADOR',
        tipoPersonal: 'Administrativo',
        monto: 3000.0,
        ci: '31212',
        fechaNacimiento: d('2002-07-19'),
        fechaIngreso: d('2026-11-13'),
        fechaBaja: null,
        direccion: 'ALTO LA MERCED',
        telefono: '67349403',
        localizacion: 'La Paz',
        idRegional: 1,
        idTipoContrato: 2,
        activo: true,
        noRecontratable: false,
        creadoEn: new Date('2026-11-12T20:49:39Z'),
      },
      {
        id: 2,
        nombre: 'LUIS',
        apellido: 'CUNO',
        cargo: 'DESARROLADOR',
        tipoPersonal: 'Administrativo',
        monto: 30000.0,
        ci: '1234321',
        fechaNacimiento: d('2000-06-06'),
        fechaIngreso: d('2026-11-13'),
        fechaBaja: null,
        direccion: 'OBRAJES',
        telefono: '69854971',
        localizacion: 'La Paz',
        idRegional: 1,
        idTipoContrato: 3,
        activo: true,
        noRecontratable: false,
        creadoEn: new Date('2026-11-13T09:25:20Z'),
      },
      {
        id: 3,
        nombre: 'ROSALIA FARIVEL',
        apellido: 'HUAYHUA MAMANI',
        cargo: 'DESARROLADOR',
        tipoPersonal: 'Administrativo',
        monto: 241221.0,
        ci: '24233',
        fechaNacimiento: d('2004-07-16'),
        fechaIngreso: d('2026-11-13'),
        fechaBaja: d('2026-11-18'),
        direccion: 'ZONA LA MERCED',
        telefono: '63168656',
        localizacion: 'La Paz',
        idRegional: 1,
        idTipoContrato: 1,
        activo: false,
        noRecontratable: false,
        creadoEn: new Date('2026-11-13T10:17:04Z'),
      },
      {
        id: 6,
        nombre: 'RONAL',
        apellido: 'GARCIA',
        cargo: 'DOCTOR',
        tipoPersonal: 'Administrativo',
        monto: 3000.0,
        ci: '13183717',
        fechaNacimiento: d('2000-06-16'),
        fechaIngreso: d('2026-11-16'),
        fechaBaja: null,
        direccion: 'OBRAJES',
        telefono: '68021097',
        localizacion: 'Oficina Nacional',
        idRegional: 10,
        idTipoContrato: 1,
        activo: false,
        noRecontratable: false,
        creadoEn: new Date('2026-11-15T20:30:20Z'),
      },
      {
        id: 7,
        nombre: 'GABRIEL LIBER',
        apellido: 'CLAVIJO FLORES',
        cargo: 'JEFE NACIONAL DE RECURSOS HUMANOS',
        tipoPersonal: 'Administrativo',
        monto: 3000.0,
        ci: '7264349',
        fechaNacimiento: null,
        fechaIngreso: d('2026-11-19'),
        fechaBaja: null,
        direccion: 'BATILLON COLORADOS',
        telefono: '77403132',
        localizacion: 'La Paz',
        idRegional: 1,
        idTipoContrato: 1,
        activo: true,
        noRecontratable: false,
        creadoEn: new Date('2026-11-19T10:55:37Z'),
      },
      {
        id: 8,
        nombre: 'ABAD',
        apellido: 'GUITIRREZ',
        cargo: 'DESARROLLADOR',
        tipoPersonal: 'Administrativo',
        monto: 23211.0,
        ci: '12321',
        fechaNacimiento: d('1996-10-16'),
        fechaIngreso: d('2018-06-19'),
        fechaBaja: null,
        direccion: 'VILLA.FATIMA',
        telefono: '34142112',
        localizacion: 'La Paz',
        idRegional: 1,
        idTipoContrato: 1,
        activo: true,
        noRecontratable: false,
        creadoEn: new Date('2026-11-19T13:50:37Z'),
      },
    ],
  });

  // 9. Usuarios (La Paz + todas las regionales del dump)
  await prisma.usuario.createMany({
    data: [
      // modulo_personal (La Paz)
      { id: 1, nombreUsuario: 'adminLaPaz', passwordHash: '$2y$10$/.2s/CVW3JO7gdMCKCL1VOId8uLT392S2dMXedCL3hwjUiV120RBG', nombreCompleto: 'Administrador Principal', idRol: 1, idEmpleado: null, idRegional: 1, activo: true, debeCambiarPassword: false, accesoTotal: true, creadoEn: new Date('2026-09-07T11:52:07Z') },
      { id: 1024, nombreUsuario: 'vladimir.quisbert', passwordHash: '$2y$10$Aoj0IQS.xG8bFghxTfvVi..lsv8Lzr/7jf.Q9pjjYTOuYViW.LzaK', nombreCompleto: 'VLADIMIR LEONARDO QUISBERT RIOS', idRol: 4, idEmpleado: 1, idRegional: 1, activo: true, debeCambiarPassword: false, accesoTotal: false, creadoEn: new Date('2026-11-12T20:49:39Z') },
      { id: 1025, nombreUsuario: 'luis.cuno', passwordHash: '$2y$10$PVP.i4FsPAgKO8DXf8k4HelsMiIGbLNj8.4ZgrUlcToRFR2C7i35q', nombreCompleto: 'LUIS CUNO', idRol: 4, idEmpleado: 2, idRegional: 1, activo: true, debeCambiarPassword: false, accesoTotal: false, creadoEn: new Date('2026-11-13T09:25:20Z') },
      { id: 1026, nombreUsuario: 'rosalia.huayhua', passwordHash: '$2y$10$/e0RzYb5aGby5GieSXMtg.y4/Y4e7VPXZghetmcFCdlSwUqMgTdRi', nombreCompleto: 'ROSALIA FARIVEL HUAYHUA MAMANI', idRol: 4, idEmpleado: 3, idRegional: 1, activo: false, debeCambiarPassword: false, accesoTotal: false, creadoEn: new Date('2026-11-13T10:17:04Z') },
      { id: 1027, nombreUsuario: 'ignacio', passwordHash: '$2y$10$s9jVOwx2CPoSWqQvKhlD5.s5NE2KJet5HED85IwEK50gcK4APERUa', nombreCompleto: 'ignacio', idRol: 3, idEmpleado: null, idRegional: 1, activo: true, debeCambiarPassword: false, accesoTotal: false, creadoEn: new Date('2026-11-14T19:25:54Z') },
      { id: 1029, nombreUsuario: 'ronal.garcia', passwordHash: '$2y$10$7mVtLALyqWpM5IAzC5fioudih5d3Lhf8BC4Y8j8MxZSPKus6q3iji', nombreCompleto: 'RONAL GARCIA', idRol: 4, idEmpleado: 6, idRegional: 10, activo: false, debeCambiarPassword: false, accesoTotal: false, creadoEn: new Date('2026-11-15T20:30:20Z') },
      { id: 1030, nombreUsuario: 'gestor', passwordHash: '$2y$10$5rJy1ov6C/Fpctc7pL0OSurln0yO.6yvHJ5AxpLpKJVtu6ci/rQc.', nombreCompleto: 'Gestor Nacional', idRol: 3, idEmpleado: null, idRegional: 1, activo: true, debeCambiarPassword: false, accesoTotal: true, creadoEn: new Date('2026-11-18T13:02:24Z') },
      { id: 1031, nombreUsuario: 'gabriel.clavijo', passwordHash: '$2y$10$vrZmoj.9Ra6YdeSIXVJTg.CM7hIIyc3nJTtLa21LBLQyf2ojt837K', nombreCompleto: 'GABRIEL LIBER CLAVIJO FLORES', idRol: 4, idEmpleado: 7, idRegional: 1, activo: true, debeCambiarPassword: true, accesoTotal: false, creadoEn: new Date('2026-11-19T10:55:38Z') },
      { id: 1032, nombreUsuario: 'abad.guitirrez', passwordHash: '$2y$10$y0KL7oyGpQtZunWo0i0xu.SGmPmoq59FRUp5..KvsulQmk9uqEz/.', nombreCompleto: 'ABAD GUITIRREZ', idRol: 4, idEmpleado: 8, idRegional: 1, activo: true, debeCambiarPassword: false, accesoTotal: false, creadoEn: new Date('2026-11-19T13:50:37Z') },

      // Administradores y Super Administradores regionales (del dump de cada regional)
      { id: 1101, nombreUsuario: 'admin.santacruz', passwordHash: '$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 2, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1102, nombreUsuario: 'superadmin.santacruz', passwordHash: '$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 2, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1103, nombreUsuario: 'admin.cochabamba', passwordHash: '$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 3, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1104, nombreUsuario: 'superadmin.cochabamba', passwordHash: '$2y$10$DGnAcy47dbi5sSbEJ8.cReYaM2QUsTlJSaRTktJxw847EUNUCIgYi', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 3, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1105, nombreUsuario: 'admin.oruro', passwordHash: '$2y$10$KQLVYba9ZAhjQXoUXfWfjuVS53ZLVir0LU2uurs2DgXG33sJoJjAe', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 4, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1106, nombreUsuario: 'superadmin.oruro', passwordHash: '$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 4, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1107, nombreUsuario: 'admin.potosi', passwordHash: '$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 5, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1108, nombreUsuario: 'superadmin.potosi', passwordHash: '$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 5, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1109, nombreUsuario: 'admin.chuquisaca', passwordHash: '$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 6, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1110, nombreUsuario: 'superadmin.chuquisaca', passwordHash: '$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 6, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1111, nombreUsuario: 'admin.tarija', passwordHash: '$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 7, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1112, nombreUsuario: 'superadmin.tarija', passwordHash: '$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 7, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1113, nombreUsuario: 'admin.beni', passwordHash: '$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 8, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1114, nombreUsuario: 'superadmin.beni', passwordHash: '$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 8, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1115, nombreUsuario: 'admin.pando', passwordHash: '$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 9, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1116, nombreUsuario: 'superadmin.pando', passwordHash: '$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 9, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1117, nombreUsuario: 'admin.nacional', passwordHash: '$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 10, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1118, nombreUsuario: 'superadmin.nacional', passwordHash: '$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 10, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1119, nombreUsuario: 'admin', passwordHash: '$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 11, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1120, nombreUsuario: 'superadmin', passwordHash: '$2y$10$77repPqnuh5XzwpiueSJEuJ7yKERUL03WAISybODoAY2Qqy7BgoW.', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 11, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1121, nombreUsuario: 'admin.obrajes', passwordHash: '$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 12, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1122, nombreUsuario: 'superadmin.obrajes', passwordHash: '$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 12, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1123, nombreUsuario: 'admin.policonsultorio', passwordHash: '$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 13, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1124, nombreUsuario: 'superadmin.policonsultorio', passwordHash: '$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 13, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1125, nombreUsuario: 'admin.policonsultorio_elalto', passwordHash: '$2y$10$1NRIKpHLOx42KZ68EW6Fc.x5ZC1NWI0/V2duZ46dY3onABaqwO9cS', nombreCompleto: 'Administrador Regional', idRol: 1, idRegional: 14, activo: true, debeCambiarPassword: false, accesoTotal: true },
      { id: 1126, nombreUsuario: 'superadmin.policonsultorio_elalto', passwordHash: '$2y$10$Ceo4WFgRIXpPx8mmQxgVUuMXrpNKA8q7vGuVhgSJNrsu.jBT9dXZO', nombreCompleto: 'Super Administrador Nacional', idRol: 7, idRegional: 14, activo: true, debeCambiarPassword: false, accesoTotal: true },
    ],
  });

  // 10. Contratos (6)
  await prisma.contrato.createMany({
    data: [
      { id: 1, idEmpleado: 1, idRegional: 1, nContrato: '21', cargo: 'DESARROLADOR', monto: 3000.0, fechaInicio: new Date('2026-11-13'), fechaFin: new Date('2027-11-12'), archivoRuta: null, estado: 'Vigente', creadoEn: new Date('2026-11-12T20:49:39Z') },
      { id: 2, idEmpleado: 2, idRegional: 1, nContrato: '12', cargo: 'DESARROLADOR', monto: 241221.0, fechaInicio: new Date('2026-11-13'), fechaFin: new Date('2027-05-12'), archivoRuta: 'archivos/contrato_2_20261116_142804_f8fb6bc8.pdf', estado: 'Vigente', creadoEn: new Date('2026-11-13T09:25:20Z') },
      { id: 3, idEmpleado: 3, idRegional: 1, nContrato: '12', cargo: 'DESARROLADOR', monto: 241221.0, fechaInicio: new Date('2026-11-13'), fechaFin: new Date('2027-11-12'), archivoRuta: null, estado: 'Vigente', creadoEn: new Date('2026-11-13T10:17:04Z') },
      { id: 4, idEmpleado: 6, idRegional: 10, nContrato: '21', cargo: 'DOCTOR', monto: 3000.0, fechaInicio: new Date('2026-11-16'), fechaFin: null, archivoRuta: null, estado: 'Vigente', creadoEn: new Date('2026-11-15T20:30:20Z') },
      { id: 7, idEmpleado: 7, idRegional: 1, nContrato: '21', cargo: 'JEFE NACIONAL DE RECURSOS HUMANOS', monto: 3000.0, fechaInicio: new Date('2026-11-19'), fechaFin: null, archivoRuta: null, estado: 'Vigente', creadoEn: new Date('2026-11-19T10:55:37Z') },
      { id: 8, idEmpleado: 8, idRegional: 1, nContrato: '31', cargo: 'DESARROLLADOR', monto: 23211.0, fechaInicio: new Date('2018-06-19'), fechaFin: null, archivoRuta: 'archivos/contrato_prueba_31_abad.pdf', estado: 'Vigente', creadoEn: new Date('2026-11-19T13:50:37Z') },
    ],
  });

  // 11. Adendas (1)
  await prisma.adendaContrato.create({
    data: {
      id: 1,
      idContrato: 2,
      idEmpleado: 2,
      idRegional: 1,
      nroAdenda: '213',
      fechaInicioAmpliada: new Date('2026-11-13'),
      fechaFinAmpliada: new Date('2027-05-12'),
      montoAjustado: 241221.0,
      objetoAdenda: 'adenda',
      rutaArchivo: 'archivos/adendas/adenda_2_20261113_171834_69b20c.pdf',
      estado: 'Vigente',
      creadoPor: 1,
      creadoEn: new Date('2026-11-13T12:18:34Z'),
    },
  });

  // 12. Expedientes de contratación (6)
  await prisma.expedienteContratacion.createMany({
    data: [
      { id: 1, idEmpleado: 1, idModalidad: 2, idRegional: 1, codigo: 'LABORAL-20261113-0001', estado: 'Incompleto', observaciones: 'Expediente inicial generado automáticamente al registrar empleado en modalidad EVENTUAL', creadoEn: new Date('2026-11-12T20:49:39Z') },
      { id: 2, idEmpleado: 2, idModalidad: 3, idRegional: 1, codigo: 'CONSULTOR-20261113-0002', estado: 'Incompleto', observaciones: 'Expediente inicial generado automáticamente al registrar empleado en modalidad CONSULTOR', creadoEn: new Date('2026-11-13T09:25:20Z') },
      { id: 3, idEmpleado: 3, idModalidad: 1, idRegional: 1, codigo: 'ITEM-20261113-0003', estado: 'Incompleto', observaciones: 'Expediente inicial generado automáticamente al registrar empleado en modalidad ITEM (Ítem N° 13)', creadoEn: new Date('2026-11-13T10:17:04Z') },
      { id: 4, idEmpleado: 6, idModalidad: 1, idRegional: 10, codigo: 'ITEM-20261116-0006', estado: 'Observado', observaciones: 'no tiene la ley1178', creadoEn: new Date('2026-11-15T20:30:20Z') },
      { id: 5, idEmpleado: 7, idModalidad: 1, idRegional: 1, codigo: 'ITEM-20261119-0007', estado: 'Incompleto', observaciones: 'Expediente inicial generado automáticamente al registrar empleado en modalidad ITEM (Ítem N° 21)', creadoEn: new Date('2026-11-19T10:55:37Z') },
      { id: 6, idEmpleado: 8, idModalidad: 1, idRegional: 1, codigo: 'ITEM-20261119-0008', estado: 'Incompleto', observaciones: 'Expediente inicial generado automáticamente al registrar empleado en modalidad ITEM (Ítem N° 32)', creadoEn: new Date('2026-11-19T13:50:37Z') },
    ],
  });

  // 13. Documentos del File (33)
  const fileDocsRaw: Array<[number, number, number, string, string, number, string]> = [
    [1, 1, 33, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015420_9e844ba1694a4ec1642a39b5.pdf', 1, '2026-11-12T20:54:21Z'],
    [2, 1, 34, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015430_f31ddbe80983ebcbdd580788.pdf', 1, '2026-11-12T20:54:30Z'],
    [3, 1, 35, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015439_8a3b5f7155f0bb9c13897f31.pdf', 1, '2026-11-12T20:54:39Z'],
    [4, 1, 43, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015450_683543459740ad8067d78ae6.pdf', 1, '2026-11-12T20:54:50Z'],
    [5, 1, 36, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015458_07ad25aac83323b1853ae752.pdf', 1, '2026-11-12T20:54:58Z'],
    [6, 1, 37, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015509_317e0a74e1cf89605bfe3868.pdf', 1, '2026-11-12T20:55:09Z'],
    [7, 1, 40, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015523_7ba2d4d808b54ea731ea9fc2.pdf', 1, '2026-11-12T20:55:23Z'],
    [8, 1, 55, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015534_747576973f39667b46795015.pdf', 1, '2026-11-12T20:55:34Z'],
    [9, 1, 38, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015545_5899aa0eb189c6d6447a36cd.pdf', 1, '2026-11-12T20:55:45Z'],
    [10, 1, 41, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015554_1b72505217cd809a0c5d9d56.pdf', 1, '2026-11-12T20:55:54Z'],
    [11, 1, 45, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015603_9a59e7862dc766f87afe3a1d.pdf', 1, '2026-11-12T20:56:03Z'],
    [12, 1, 47, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015617_61d4f78e18618797649db311.pdf', 1, '2026-11-12T20:56:17Z'],
    [13, 1, 39, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015634_141b55b35f1ed65ac359c2cc.pdf', 1, '2026-11-12T20:56:34Z'],
    [14, 1, 42, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015644_f490b97dada630ebbb0115f8.pdf', 1, '2026-11-12T20:56:44Z'],
    [15, 1, 46, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_015738_50589bf94bbb51ad1e55b3b7.pdf', 1, '2026-11-12T20:57:38Z'],
    [16, 1, 44, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_020303_5a1f2774e0709492337ea68b.pdf', 1, '2026-11-12T21:03:03Z'],
    [17, 1, 48, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_020313_95f2df554d411c359a2dc4c0.pdf', 1, '2026-11-12T21:03:13Z'],
    [18, 1, 53, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_020323_ffccab9338687478c6c6d2fe.pdf', 1, '2026-11-12T21:03:23Z'],
    [19, 1, 49, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_020403_59407730e5a5a57fe374c59b.pdf', 1, '2026-11-12T21:04:03Z'],
    [20, 1, 50, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_020411_fc1a5f1cd034344f96bb02fd.pdf', 1, '2026-11-12T21:04:11Z'],
    [21, 1, 51, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_020420_fb8ed495eff6a6f9073e889a.pdf', 1, '2026-11-12T21:04:20Z'],
    [22, 1, 52, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_020430_baeefd41278f3f78a017e084.pdf', 1, '2026-11-12T21:04:30Z'],
    [23, 1, 54, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261113_020439_c124b39e9043d0c210044655.pdf', 1, '2026-11-12T21:04:39Z'],
    [25, 2, 63, 'DOCUMENTO DE PRUEBA (1).pdf', 'DOCUMENTO_DE_PRUEBA__1_20261116_135130_c37778281148d46b5b5cd9a3.pdf', 1025, '2026-11-16T08:51:30Z'],
    [26, 2, 65, 'DOCUMENTO DE PRUEBA (1).pdf', 'DOCUMENTO_DE_PRUEBA__1_20261116_135152_961e9c5554e757fb8a1efe24.pdf', 1025, '2026-11-16T08:51:52Z'],
    [27, 2, 63, 'DOCUMENTO DE PRUEBA (1).pdf', 'DOCUMENTO_DE_PRUEBA__1_20261116_135218_935c705287390d4ef5c37c8b.pdf', 1025, '2026-11-16T08:52:18Z'],
    [28, 3, 27, 'DOCUMENTO DE PRUEBA (1).pdf', 'DOCUMENTO_DE_PRUEBA__1_20261117_164709_cd3a528b9b34549ea74d0a2e.pdf', 1026, '2026-11-17T11:47:09Z'],
    [29, 5, 9, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261119_182645_b5c4f105a927a9de7b170d3c.pdf', 1, '2026-11-19T13:26:45Z'],
    [30, 6, 75, 'DOCUMENTO DE PRUEBA (1).pdf', 'DOCUMENTO_DE_PRUEBA__1_20261120_161207_941b32251ed651af77e2ce2a.pdf', 1, '2026-11-20T11:12:07Z'],
    [31, 6, 13, 'DOCUMENTO DE PRUEBA (1).pdf', 'DOCUMENTO_DE_PRUEBA__1_20261120_162747_d5af149a4f8fe065e2218ded.pdf', 1, '2026-11-20T11:27:47Z'],
    [32, 6, 10, 'DOCUMENTO DE PRUEBA (1).pdf', 'DOCUMENTO_DE_PRUEBA__1_20261120_162800_54b291cafcd7ca4a6f133ee7.pdf', 1, '2026-11-20T11:28:00Z'],
    [33, 6, 15, 'DOCUMENTO DE PRUEBA (1).pdf', 'DOCUMENTO_DE_PRUEBA__1_20261120_162831_0f5b1f55b772fa1b95b0199b.pdf', 1, '2026-11-20T11:28:31Z'],
    [34, 6, 16, 'DOCUMENTO DE PRUEBA.pdf', 'DOCUMENTO_DE_PRUEBA_20261120_162849_f52ac053186a5a9294fe67d0.pdf', 1, '2026-11-20T11:28:49Z'],
  ];

  await prisma.fileDocumento.createMany({
    data: fileDocsRaw.map(([id, idExpediente, idRequisito, nombreArchivo, archivo, subidoPor, creadoEn]) => ({
      id,
      idExpediente,
      idRequisito,
      nombreArchivo,
      rutaArchivo: `archivos/files/${archivo}`,
      estado: 'Confirmado',
      subidoPor,
      creadoEn: new Date(creadoEn),
    })),
  });

  // 14. Historial de modalidades (1) + Movimientos de personal (1)
  await prisma.historialModalidad.create({
    data: {
      id: 1,
      idEmpleado: 2,
      modalidadAnterior: 'CONSULTOR',
      modalidadNueva: 'ITEM',
      motivo: 'Cambio de modalidad',
      idUsuario: 1,
      creadoEn: new Date('2026-11-17T09:19:42Z'),
    },
  });

  await prisma.movimientoPersonal.create({
    data: {
      id: 1,
      idEmpleado: 6,
      tipoMovimiento: 'TRASLADO_REGIONAL',
      idRegionalOrigen: 1,
      regionalOrigenNombre: 'La Paz',
      idRegionalDestino: 13,
      regionalDestinoNombre: 'Policonsultorio',
      fechaEfectiva: new Date('2026-11-22'),
      nuevoCargo: 'DOCTOR',
      idUsuarioRegistro: 1,
      creadoEn: new Date('2026-11-22T10:29:53Z'),
    },
  });

  // 15. Saldos de vacaciones (8) + Vacaciones (2) + Movimientos de vacaciones (6)
  await prisma.saldoVacacion.createMany({
    data: [
      { id: 1, idEmpleado: 1, anio: 2026, diasAsignados: 0.0, diasUsados: 0.0, diasAnulados: 0.0, estadoGestion: 'Vigente' },
      { id: 2, idEmpleado: 2, anio: 2026, diasAsignados: 0.0, diasUsados: 0.0, diasAnulados: 0.0, estadoGestion: 'Vigente' },
      { id: 3, idEmpleado: 3, anio: 2026, diasAsignados: 0.0, diasUsados: 0.0, diasAnulados: 0.0, estadoGestion: 'Vigente' },
      { id: 6, idEmpleado: 6, anio: 2026, diasAsignados: 0.0, diasUsados: 0.0, diasAnulados: 0.0, estadoGestion: 'Sin derecho (< 1 año)' },
      { id: 7, idEmpleado: 7, anio: 2026, diasAsignados: 0.0, diasUsados: 0.0, diasAnulados: 0.0, estadoGestion: 'Sin derecho (< 1 año)' },
      { id: 8, idEmpleado: 8, anio: 2026, diasAsignados: 20.0, diasUsados: 0.0, diasAnulados: 0.0, estadoGestion: 'Vigente' },
      { id: 9, idEmpleado: 8, anio: 2024, diasAsignados: 20.0, diasUsados: 0.0, diasAnulados: 20.0, estadoGestion: 'Anulada (> 2 años)' },
      { id: 10, idEmpleado: 8, anio: 2025, diasAsignados: 20.0, diasUsados: 0.0, diasAnulados: 0.0, estadoGestion: 'Vigente' },
    ],
  });

  await prisma.vacacion.createMany({
    data: [
      {
        id: 6,
        idEmpleado: 8,
        idRegional: 1,
        idTipoPermiso: 1,
        tipoSolicitud: 'licencia',
        fechaInicio: new Date('2026-11-23'),
        fechaFin: new Date('2026-11-25'),
        diasSolicitados: 3.0,
        motivo: 'Prueba de licencia con respaldo PDF adjunto',
        rutaArchivo: 'archivos/vacaciones/prueba_licencia_af04_20261120_161202.pdf',
        estado: 'pendiente',
        creadoEn: new Date('2026-11-20T11:12:02Z'),
      },
      {
        id: 7,
        idEmpleado: 8,
        idRegional: 1,
        idTipoPermiso: 1,
        tipoSolicitud: 'vacacion',
        fechaInicio: new Date('2026-12-01'),
        fechaFin: new Date('2026-12-10'),
        diasSolicitados: 8.0,
        motivo: 'Prueba de vacacion anual con respaldo PDF adjunto',
        rutaArchivo: 'archivos/vacaciones/prueba_vacacion_dpn02_20261120_161202.pdf',
        estado: 'pendiente',
        creadoEn: new Date('2026-11-20T11:12:02Z'),
      },
    ],
  });

  await prisma.vacacionMovimiento.createMany({
    data: [
      { id: 1, idEmpleado: 1, tipoMovimiento: 'ASIGNACION', dias: 10.0, saldoAnterior: 0.0, saldoNuevo: 10.0, motivo: 'LABORAL', idUsuario: 1, fechaMovimiento: new Date('2026-11-12T20:49:39Z') },
      { id: 2, idEmpleado: 2, tipoMovimiento: 'ASIGNACION', dias: 0.0, saldoAnterior: 0.0, saldoNuevo: 0.0, motivo: 'Asignación de días de vacaciones', idUsuario: 1, fechaMovimiento: new Date('2026-11-13T09:25:20Z') },
      { id: 3, idEmpleado: 3, tipoMovimiento: 'ASIGNACION', dias: 10.0, saldoAnterior: 0.0, saldoNuevo: 10.0, motivo: 'ITEM', idUsuario: 1, fechaMovimiento: new Date('2026-11-13T10:17:04Z') },
      { id: 4, idEmpleado: 6, tipoMovimiento: 'ASIGNACION', dias: 10.0, saldoAnterior: 0.0, saldoNuevo: 10.0, motivo: 'Asignación de días de vacaciones', idUsuario: 1, fechaMovimiento: new Date('2026-11-15T20:30:20Z') },
      { id: 5, idEmpleado: 7, tipoMovimiento: 'ASIGNACION', dias: 0.0, saldoAnterior: 0.0, saldoNuevo: 0.0, motivo: 'CÁLCULO AUTOMÁTICO POR ESCALA DE VACACIONES (0 AÑO(S) DE ANTIGÜEDAD: Menos de 1 año)', idUsuario: 1, fechaMovimiento: new Date('2026-11-19T10:55:37Z') },
      { id: 6, idEmpleado: 8, tipoMovimiento: 'ASIGNACION', dias: 30.0, saldoAnterior: 0.0, saldoNuevo: 30.0, motivo: 'CÁLCULO AUTOMÁTICO POR ESCALA DE VACACIONES (18 AÑO(S) DE ANTIGÜEDAD: Más de 10 años)', idUsuario: 1, fechaMovimiento: new Date('2026-11-19T13:50:37Z') },
    ],
  });

  // 16. Bajas médicas (2)
  await prisma.bajaMedica.createMany({
    data: [
      {
        id: 1,
        idEmpleado: 1,
        idRegional: 1,
        tipoIncapacidad: 'Enfermedad Común (75%)',
        fechaInicio: new Date('2026-11-13'),
        fechaFin: new Date('2026-11-18'),
        dias: 6,
        nroCertificado: '21',
        centroMedico: 'Caja de Salud de Caminos',
        diagnostico: 'APENDICE',
        rutaArchivo: 'uploads/bajas_medicas/baja_1_20261113_024340_239917.pdf',
        estado: 'Vigente',
        registradoPor: 1024,
        creadoEn: new Date('2026-11-12T21:43:40Z'),
      },
      {
        id: 2,
        idEmpleado: 3,
        idRegional: 1,
        tipoIncapacidad: 'Enfermedad Común (75%)',
        fechaInicio: new Date('2026-11-17'),
        fechaFin: new Date('2026-11-17'),
        dias: 1,
        nroCertificado: '21',
        centroMedico: 'Caja de Salud de Caminos y R.A.',
        diagnostico: 'CIE-10: 21',
        rutaArchivo: 'uploads/bajas_medicas/baja_3_20261117_161802_a090fd.pdf',
        estado: 'Vigente',
        registradoPor: 1026,
        creadoEn: new Date('2026-11-17T11:18:02Z'),
      },
    ],
  });

  // 17. Bienes y Rentas (4)
  await prisma.bienesRentasCumpleanos.createMany({
    data: [
      { id: 2, idEmpleado: 3, idRegional: 1, anio: 2026, estado: 'Pendiente', observacion: 'Anual (Administrativo)' },
      { id: 4, idEmpleado: 1, idRegional: 1, anio: 2026, estado: 'Pendiente', observacion: 'Inicio de Contrato (Administrativo)' },
      { id: 5, idEmpleado: 1, idRegional: 1, anio: 2026, estado: 'Pendiente', observacion: 'Final de Contrato (Administrativo)' },
      { id: 6, idEmpleado: 6, idRegional: 10, anio: 2026, estado: 'Pendiente', observacion: 'Anual (Médico)' },
    ],
  });

  // 18. Auditoría reciente del dump (La Paz + regionales)
  await prisma.auditoria.createMany({
    data: [
      { idUsuario: 1, idRegional: 1, accion: 'CREAR', tablaAfectada: 'empleados', descripcion: 'Empleado creado: GABRIEL LIBER CLAVIJO FLORES (ID 7), Cargo: JEFE NACIONAL DE RECURSOS HUMANOS', fecha: new Date('2026-11-19T10:55:38Z') },
      { idUsuario: 1, idRegional: 1, accion: 'CREAR', tablaAfectada: 'empleados', descripcion: 'Empleado creado: ABAD GUITIRREZ (ID 8), Cargo: DESARROLLADOR, Modalidad: ITEM', fecha: new Date('2026-11-19T13:50:37Z') },
      { idUsuario: 1030, idRegional: 1, accion: 'CAMBIAR_REGIONAL', tablaAfectada: 'usuarios', descripcion: 'El usuario gestor cambió de vista a la regional Santa Cruz', fecha: new Date('2026-11-20T16:09:47Z') },
      { idUsuario: 1030, idRegional: 2, accion: 'CAMBIAR_REGIONAL', tablaAfectada: 'usuarios', descripcion: 'El usuario gestor ingresó a consultar la regional Santa Cruz', fecha: new Date('2026-11-20T16:09:47Z') },
      { idUsuario: 1030, idRegional: 3, accion: 'CAMBIAR_REGIONAL', tablaAfectada: 'usuarios', descripcion: 'El usuario gestor ingresó a consultar la regional Cochabamba', fecha: new Date('2026-11-20T16:10:03Z') },
      { idUsuario: 1030, idRegional: 4, accion: 'CAMBIAR_REGIONAL', tablaAfectada: 'usuarios', descripcion: 'El usuario gestor ingresó a consultar la regional Oruro', fecha: new Date('2026-11-20T16:10:08Z') },
      { idUsuario: 1030, idRegional: 5, accion: 'CAMBIAR_REGIONAL', tablaAfectada: 'usuarios', descripcion: 'El usuario gestor ingresó a consultar la regional Potosí', fecha: new Date('2026-11-20T16:10:13Z') },
      { idUsuario: 1030, idRegional: 6, accion: 'CAMBIAR_REGIONAL', tablaAfectada: 'usuarios', descripcion: 'El usuario gestor ingresó a consultar la regional Chuquisaca', fecha: new Date('2026-11-20T16:10:18Z') },
      { idUsuario: 1030, idRegional: 7, accion: 'CAMBIAR_REGIONAL', tablaAfectada: 'usuarios', descripcion: 'El usuario gestor ingresó a consultar la regional Tarija', fecha: new Date('2026-11-20T16:10:27Z') },
      { idUsuario: 1030, idRegional: 8, accion: 'CAMBIAR_REGIONAL', tablaAfectada: 'usuarios', descripcion: 'El usuario gestor ingresó a consultar la regional Beni', fecha: new Date('2026-11-20T16:10:33Z') },
      { idUsuario: 1030, idRegional: 9, accion: 'CAMBIAR_REGIONAL', tablaAfectada: 'usuarios', descripcion: 'El usuario gestor ingresó a consultar la regional Pando', fecha: new Date('2026-11-20T16:10:39Z') },
      { idUsuario: 1030, idRegional: 10, accion: 'CAMBIAR_REGIONAL', tablaAfectada: 'usuarios', descripcion: 'El usuario gestor ingresó a consultar la regional Oficina Nacional', fecha: new Date('2026-11-20T16:10:47Z') },
      { idUsuario: 1030, idRegional: 1, accion: 'CAMBIAR_REGIONAL', tablaAfectada: 'usuarios', descripcion: 'El usuario gestor cambió de vista a la regional Policonsultorio', fecha: new Date('2026-11-22T10:30:04Z') },
      { idUsuario: 1030, idRegional: 1, accion: 'LOGIN', tablaAfectada: 'usuarios', descripcion: 'Inicio de sesión exitoso (La Paz)', fecha: new Date('2026-11-23T10:58:59Z') },
    ],
  });

  // 19. Sincronizar secuencias SERIAL en PostgreSQL
  const tablas = [
    'regionales', 'roles', 'usuarios', 'tipos_contrato', 'empleados', 'contratos',
    'adendas_contrato', 'tipos_documento', 'documentos', 'file_categorias',
    'file_modalidades', 'file_requisitos', 'expedientes_contratacion', 'file_documentos',
    'historial_modalidades', 'movimientos_personal', 'tipos_permiso', 'vacaciones',
    'saldos_vacaciones', 'vacaciones_movimientos', 'bajas_medicas',
    'configuracion_asistencia', 'horarios_referencia', 'feriados', 'asistencia',
    'bienes_rentas_cumpleanos', 'auditoria',
  ];
  for (const t of tablas) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('${t}', 'id'), COALESCE((SELECT MAX(id) FROM ${t}), 1), true);`
    );
  }

  console.log('Importación desde dump MariaDB completada con éxito.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
