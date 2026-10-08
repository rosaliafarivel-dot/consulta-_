/**
 * Carga 10 registros de ejemplo en TODAS las tablas del esquema Prisma de INTEGRA,
 * respetando relaciones, restricciones únicas y los vocabularios de estados/tipos
 * que usa el backend. Los registros se enlazan entre sí (una persona tiene su
 * afiliación, su foto, sus reservas, su historia clínica, etc.).
 *
 * Uso (desde /backend):
 *   node seed/datos-ejemplo.js            -> inserta los datos
 *   node seed/datos-ejemplo.js --dry      -> simula sin tocar la base (valida el esquema)
 *   node seed/datos-ejemplo.js --force    -> permite volver a ejecutarlo (duplica los datos)
 *
 * Contraseña de los 10 usuarios de ejemplo: Integra2026!
 */
const bcrypt = require('bcrypt');
const { PrismaClient, Prisma } = require('@prisma/client');

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const FORCE = args.includes('--force');
const N = 10;
const PASSWORD = 'Integra2026!';

// ---------------------------------------------------------------- utilidades
const NOW = new Date();
const dias = (n) => new Date(NOW.getTime() + n * 86400000); // negativo = pasado
const fecha = (n) => new Date(`${dias(n).toISOString().slice(0, 10)}T00:00:00.000Z`);
const pad = (n, w = 4) => String(n).padStart(w, '0');
const sinTildes = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const slug = (s, sep = '.') => sinTildes(s).toLowerCase().replace(/[^a-z0-9]+/g, sep).replace(new RegExp(`^\\${sep}|\\${sep}$`, 'g'), '');
const lowerFirst = (s) => s[0].toLowerCase() + s.slice(1);
const humanizar = (s) => s.replace(/([A-Z])/g, ' $1').toLowerCase().trim();
const hora = (i, base = 8) => `${pad(base + (i % 10), 2)}:${i % 2 ? '30' : '00'}`;
const cyc = (arr, i) => arr[i % arr.length];

// ---------------------------------------------------------------- personas
const NOM = ['Juan Carlos', 'María Elena', 'Luis Alberto', 'Ana Lucía', 'Pedro Antonio', 'Rosa María', 'Carlos Eduardo', 'Carmen Julia', 'Miguel Ángel', 'Patricia Isabel'];
const SEXO = ['M', 'F', 'M', 'F', 'M', 'F', 'M', 'F', 'M', 'F'];
const AP1 = ['Mamani', 'Quispe', 'Flores', 'Gutiérrez', 'Condori', 'Rojas', 'Vargas', 'Choque', 'Fernández', 'Torrez'];
const AP2 = ['Apaza', 'Salinas', 'Cruz', 'Mendoza', 'Limachi', 'Paredes', 'Rivera', 'Huanca', 'Soliz', 'Aguilar'];
const GS = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-', 'B-', 'O+', 'A+', 'O+'];
const LUGAR = ['LP', 'CB', 'SC', 'OR', 'PT', 'CH', 'TJ', 'BN', 'PD', 'LP'];
const CIUDADES = [['La Paz', 'La Paz'], ['Cochabamba', 'Cochabamba'], ['Santa Cruz', 'Santa Cruz de la Sierra'], ['Oruro', 'Oruro'], ['Potosí', 'Potosí'],
  ['Chuquisaca', 'Sucre'], ['Tarija', 'Tarija'], ['Beni', 'Trinidad'], ['Pando', 'Cobija'], ['La Paz', 'El Alto']];
const REGIONALES = ['La Paz', 'Cochabamba', 'Santa Cruz', 'Oruro', 'Potosí', 'Chuquisaca', 'Tarija', 'Beni', 'Pando', 'La Paz'];

const persona = (i) => {
  const k = ((i % N) + N) % N;
  return {
    nombres: NOM[k], ap1: AP1[k], ap2: AP2[k], sexo: SEXO[k], gs: GS[k],
    ci: String(9100001 + k), tel: `7${String(1000001 + k * 111111).slice(0, 7)}`,
    nac: new Date(Date.UTC(1950 + k * 5, k % 12, 5 + k)),
    completo: `${AP1[k]} ${AP2[k]}, ${NOM[k]}`,
    directo: `${NOM[k]} ${AP1[k]} ${AP2[k]}`,
    usuario: `${slug(NOM[k].split(' ')[0])}.${slug(AP1[k])}`,
  };
};
const dr = (i) => `Dr. ${persona(i).nombres.split(' ')[0]} ${persona(i).ap1}`;
const lic = (i) => `Lic. ${persona(i).nombres.split(' ')[0]} ${persona(i).ap1}`;

// PNG de 1x1 píxel para las fotos de ejemplo
const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const TEXTOS = [
  'Control de rutina programado por el servicio', 'Seguimiento de evolución clínica favorable', 'Evaluación solicitada por el médico tratante',
  'Revisión periódica según protocolo institucional', 'Atención derivada desde consulta externa', 'Valoración previa a procedimiento programado',
  'Control posterior al tratamiento indicado', 'Estudio complementario para confirmar diagnóstico', 'Registro de actividad del turno correspondiente',
  'Atención de acuerdo a la normativa vigente',
];
const FRASES = (i) => TEXTOS[i % TEXTOS.length];

// ---------------------------------------------------------------- vocabulario por modelo
const ESTADOS_SEGUN_FLUJO = {
  reserva: ['pendiente', 'confirmada', 'atendida', 'cancelada', 'no_asistio'],
};
const MODS = ['organizacion', 'catalogo_insumos', 'movimientos', 'reportes', 'notificaciones'];
const SERVICIOS = ['Medicina Interna', 'Cirugía General', 'Pediatría', 'Ginecología y Obstetricia', 'Traumatología', 'Cardiología', 'Neonatología', 'Oncología', 'Urología', 'Neurología'];
const PROCEDIMIENTOS = ['Colecistectomía laparoscópica', 'Apendicectomía', 'Herniorrafia inguinal', 'Cesárea segmentaria', 'Reducción de fractura', 'Histerectomía', 'Safenectomía', 'Tiroidectomía', 'Artroscopía de rodilla', 'Colocación de marcapasos'];
const DIAGNOSTICOS = ['Colelitiasis', 'Apendicitis aguda', 'Hernia inguinal', 'Distocia de presentación', 'Fractura de radio', 'Miomatosis uterina', 'Várices de miembros inferiores', 'Bocio multinodular', 'Gonartrosis', 'Bloqueo auriculoventricular'];
const MEDS = [
  ['Paracetamol 500 mg', 'Paracetamol', '500 mg', 'tableta', 'oral', 'analgésico/antipirético'],
  ['Amoxicilina 500 mg', 'Amoxicilina', '500 mg', 'cápsula', 'oral', 'antibiótico'],
  ['Ibuprofeno 400 mg', 'Ibuprofeno', '400 mg', 'tableta', 'oral', 'antiinflamatorio'],
  ['Omeprazol 20 mg', 'Omeprazol', '20 mg', 'cápsula', 'oral', 'gastroprotector'],
  ['Losartán 50 mg', 'Losartán', '50 mg', 'tableta', 'oral', 'antihipertensivo'],
  ['Metformina 850 mg', 'Metformina', '850 mg', 'tableta', 'oral', 'antidiabético'],
  ['Salbutamol 100 mcg', 'Salbutamol', '100 mcg', 'inhalador', 'inhalatoria', 'broncodilatador'],
  ['Ceftriaxona 1 g', 'Ceftriaxona', '1 g', 'ampolla', 'intravenosa', 'antibiótico'],
  ['Diclofenaco 75 mg', 'Diclofenaco', '75 mg', 'ampolla', 'intramuscular', 'antiinflamatorio'],
  ['Cloruro de sodio 0.9%', 'Cloruro de sodio', '0.9%', 'solución', 'intravenosa', 'electrolito'],
];
const CIE = [
  ['I10', 'Hipertensión esencial (primaria)', 'Enfermedades del sistema circulatorio'], ['E11', 'Diabetes mellitus tipo 2', 'Enfermedades endocrinas y metabólicas'],
  ['J45', 'Asma', 'Enfermedades del sistema respiratorio'], ['K29', 'Gastritis y duodenitis', 'Enfermedades del sistema digestivo'],
  ['M54', 'Dorsalgia', 'Enfermedades del sistema osteomuscular'], ['N39', 'Infección de vías urinarias', 'Enfermedades del sistema genitourinario'],
  ['J06', 'Infección aguda de vías respiratorias superiores', 'Enfermedades del sistema respiratorio'], ['A09', 'Gastroenteritis infecciosa', 'Enfermedades infecciosas'],
  ['F41', 'Trastornos de ansiedad', 'Trastornos mentales'], ['G43', 'Migraña', 'Enfermedades del sistema nervioso'],
];
const ESPECIALIDADES = ['Medicina General', 'Cardiología', 'Pediatría', 'Ginecología', 'Traumatología', 'Dermatología', 'Oftalmología', 'Odontología', 'Neurología', 'Endocrinología'];
const ESPEC_COD = ['MGE', 'CAR', 'PED', 'GIN', 'TRA', 'DER', 'OFT', 'ODO', 'NEU', 'END'];
const ESTAB = ['Hospital General del Norte', 'Policlínico Central', 'Centro de Salud San Martín', 'Hospital Materno Infantil', 'Policlínico Sur', 'Centro de Salud Los Pinos', 'Hospital Regional del Valle', 'Consultorio Zonal Villa Fátima', 'Centro Médico Integral', 'Hospital de Especialidades'];
const EMPRESAS = ['Minera Andina S.A.', 'Constructora Altiplano Ltda.', 'Textiles del Valle S.R.L.', 'Transportes Unidos S.A.', 'Comercial El Progreso S.R.L.', 'Agroindustria Oriental S.A.', 'Servicios Gráficos Paceños Ltda.', 'Panificadora La Espiga S.R.L.', 'Lácteos del Sur S.A.', 'Consultora Integral Boliviana S.R.L.'];
const SECTORES = ['MINERIA', 'CONSTRUCCION', 'INDUSTRIA', 'TRANSPORTE', 'COMERCIO', 'AGROPECUARIO', 'SERVICIOS', 'ALIMENTOS', 'ALIMENTOS', 'SERVICIOS'];
const PROVEEDORES = ['Distribuidora Andina S.R.L.', 'Droguería Nacional S.A.', 'Farmacéutica del Valle Ltda.', 'Importadora Médica Boliviana', 'Laboratorios Integrales S.A.', 'Suministros Hospitalarios S.R.L.', 'Insumos Clínicos del Sur', 'BioMed Bolivia S.A.', 'Droguería Santa Cruz S.R.L.', 'Comercial Salud y Vida'];
const ENTES = ['CNS', 'CNS', 'COSSMIL', 'CSBP', 'CORDES', 'CNS', 'CPS', 'COSSEM', 'CNS', 'CSBP'];

const png = () => PNG_1X1;
const jsonSoap = (i) => ({ subjetivo: FRASES(i), objetivo: 'Paciente en buen estado general', plan: 'Continuar tratamiento indicado' });

// Cada entrada: valor fijo, arreglo (cíclico) o función (i, c) => valor. `undefined`/`SKIP` omite el campo.
const SKIP = Symbol('skip');
const OVR = {
  Rol: {
    nombre: ['Coordinador de Calidad', 'Jefe de Servicio', 'Auditor Médico', 'Gestor de Citas', 'Técnico de Laboratorio', 'Radiólogo', 'Encargado de Almacén', 'Cajero de Cafetería', 'Responsable de Activos', 'Supervisor de Transporte'],
    codigo: (i) => slug(['Coordinador de Calidad', 'Jefe de Servicio', 'Auditor Médico', 'Gestor de Citas', 'Técnico de Laboratorio', 'Radiólogo', 'Encargado de Almacén', 'Cajero de Cafetería', 'Responsable de Activos', 'Supervisor de Transporte'][i], '_') + '_x',
    descripcion: (i) => `Acceso a las funciones de ${['calidad', 'jefatura', 'auditoría médica', 'citas', 'laboratorio', 'radiología', 'almacén', 'cafetería', 'activos', 'transporte'][i]}`,
  },
  Usuario: {
    nombre: (i) => persona(i).nombres, apellido: (i) => `${persona(i).ap1} ${persona(i).ap2}`,
    usuario: (i) => `${persona(i).usuario}${i + 1}`, email: (i) => `${persona(i).usuario}${i + 1}@ejemplo.com`,
    passwordHash: (i, c) => c.passwordHash,
    rolId: (i, c) => c.rolesExistentes.length ? cyc(c.rolesExistentes, i) : c.id('Rol', i),
  },
  Modulo: {
    nombre: ['Gestión de Calidad', 'Jefatura de Servicios', 'Auditoría Médica', 'Programación de Citas', 'Bioseguridad', 'Docencia e Investigación', 'Control de Insumos', 'Atención al Asegurado', 'Seguimiento de Metas', 'Archivo Clínico'],
    ruta: (i) => `/${slug(['gestion-calidad', 'jefatura-servicios', 'auditoria-medica', 'programacion-citas', 'bioseguridad', 'docencia-investigacion', 'control-insumos', 'atencion-asegurado', 'seguimiento-metas', 'archivo-clinico'][i], '-')}`,
    icono: 'folder-outline', orden: (i) => 100 + i, color: ['#1e88e5', '#43a047', '#e53935', '#fb8c00', '#8e24aa'], grupo: 'Administración', descripcion: (i) => `Funciones complementarias ${i + 1}`,
  },
  ItemMenu: {
    nombre: ['Panel general', 'Registro', 'Consulta', 'Reportes', 'Configuración', 'Historial', 'Solicitudes', 'Seguimiento', 'Estadísticas', 'Catálogos'],
    ruta: (i) => `/modulo-${i + 1}/${['panel', 'registro', 'consulta', 'reportes', 'configuracion', 'historial', 'solicitudes', 'seguimiento', 'estadisticas', 'catalogos'][i]}`,
    icono: 'document-text-outline', orden: (i) => i + 1, grupo: 'Administración',
    padreId: (i, c) => (i >= 5 ? c.id('ItemMenu', i - 5) : null),
  },
  Establecimiento: {
    nombre: ESTAB, tipo: ['hospital', 'policlínico', 'centro de salud', 'hospital', 'policlínico', 'centro de salud', 'hospital', 'consultorio', 'centro de salud', 'hospital'],
    departamento: (i) => CIUDADES[i][0], ciudad: (i) => CIUDADES[i][1], direccion: (i) => `Av. ${AP1[i]} Nº ${100 + i * 37}`,
    telefono: (i) => `2${String(2100001 + i * 1111).slice(0, 7)}`, nivel: ['tercer nivel', 'segundo nivel', 'primer nivel', 'tercer nivel', 'segundo nivel', 'primer nivel', 'segundo nivel', 'primer nivel', 'primer nivel', 'tercer nivel'],
    enteGestor: ENTES, adminUsuarioId: SKIP,
  },
  Especialidad: {
    nombre: ESPECIALIDADES, codigo: (i) => `${ESPEC_COD[i]}9`, descripcion: (i) => `Atención de ${ESPECIALIDADES[i].toLowerCase()}`,
    duracionConsulta: [15, 20, 20, 30, 20, 15, 20, 30, 30, 20], fichasVirtuales: (i) => 5 + i, fichasPresenciales: (i) => 15 + i,
  },
  Consultorio: { nombre: (i) => `Consultorio ${201 + i}`, piso: (i) => (i % 4) + 1, numero: (i) => String(201 + i) },
  Medico: {
    ci: (i) => String(9200001 + i), nombre: (i) => persona(i).nombres, apellidoPaterno: (i) => persona(i).ap1, apellidoMaterno: (i) => persona(i).ap2,
    registroProfesional: (i) => `MP-${9001 + i}`, telefono: (i) => persona(i).tel, email: (i) => `dr.${persona(i).usuario}${i + 1}@ejemplo.com`, costoHora: (i) => 150 + i * 15,
  },
  Enfermera: {
    ci: (i) => String(9300001 + i), nombre: (i) => persona(i + 1).nombres, apellidoPaterno: (i) => persona(i + 1).ap1, apellidoMaterno: (i) => persona(i + 1).ap2,
    registroProfesional: (i) => `RE-${9001 + i}`, area: ['Consulta Externa', 'Emergencias', 'Cirugía', 'Pediatría', 'Terapia Intensiva', 'Medicina Interna', 'Maternidad', 'Quirófano', 'Neonatología', 'Vacunación'],
    telefono: (i) => persona(i + 1).tel, email: (i) => `enf.${persona(i + 1).usuario}${i + 1}@ejemplo.com`,
  },
  Diagnostico: { codigoCie10: (i) => CIE[i][0], nombre: (i) => CIE[i][1], categoria: (i) => CIE[i][2] },
  Medicamento: {
    codigo: (i) => `MED-${9001 + i}`, nombreComercial: (i) => MEDS[i][0], principioActivo: (i) => MEDS[i][1], concentracion: (i) => MEDS[i][2],
    formaFarmaceutica: (i) => MEDS[i][3], viaAdministracion: (i) => MEDS[i][4], grupoTerapeutico: (i) => MEDS[i][5],
  },
  Almacen: {
    codigo: (i) => `ALM-${9001 + i}`, nombre: ['Almacén Central', 'Farmacia Consulta Externa', 'Farmacia Internación', 'Farmacia Emergencias', 'Almacén de Insumos', 'Almacén de Material Quirúrgico', 'Farmacia Quirófano', 'Almacén Regional Norte', 'Almacén Regional Sur', 'Farmacia Maternidad'],
    ubicacion: (i) => `Planta ${i % 2 ? 'Baja' : 'Alta'}, Bloque ${String.fromCharCode(65 + (i % 4))}`, tipo: ['central', 'farmacia', 'farmacia', 'farmacia', 'central', 'central', 'farmacia', 'central', 'central', 'farmacia'],
  },
  Empresa: {
    razonSocial: EMPRESAS, nit: (i) => String(1029000001 + i * 17), tipoEmpleador: ['PRIVADO', 'PRIVADO', 'PRIVADO', 'PRIVADO', 'PRIVADO', 'MIXTO', 'PRIVADO', 'PRIVADO', 'PRIVADO', 'PUBLICO'],
    direccion: (i) => `Calle ${AP1[i]} Nº ${200 + i * 13}, ${CIUDADES[i][1]}`, telefono: (i) => `2${String(2200001 + i * 1111).slice(0, 7)}`, sector: SECTORES,
    fechaAfiliacion: (i) => fecha(-(900 + i * 120)), nroResolucionAsuss: (i) => `RA-${2020 + (i % 5)}-${pad(100 + i, 4)}`, fechaEmisionLicencia: (i) => fecha(-(400 + i * 30)),
    representanteLegal: (i) => persona(i + 4).directo,
  },
  PlanillaCotizacion: { periodoGestion: 2026, periodoMes: (i) => (i % 9) + 1, fechaRegistro: (i) => fecha(-(300 - i * 25)), numeroEmpleados: (i) => 20 + i * 15 },
  DetallePlanillaCotizacion: {
    tipoAsegurado: ['TRABAJADOR', 'RENTISTA', 'OTROS', 'TRABAJADOR', 'TRABAJADOR', 'RENTISTA', 'TRABAJADOR', 'OTROS', 'TRABAJADOR', 'RENTISTA'],
    cantidadTitulares: (i) => 10 + i * 4, cantidadBeneficiarios: (i) => 18 + i * 6, montoTitulares: (i) => 8500 + i * 1200, montoBeneficiarios: (i) => 3200 + i * 450,
  },
  Persona: {
    tipoDocumento: 'CI', numeroDocumento: (i) => persona(i).ci, complemento: SKIP, lugarExpedicion: (i) => LUGAR[i], nombres: (i) => persona(i).nombres.toUpperCase(),
    primerApellido: (i) => persona(i).ap1.toUpperCase(), segundoApellido: (i) => persona(i).ap2.toUpperCase(), fechaNacimiento: (i) => persona(i).nac, sexo: (i) => persona(i).sexo,
    nacionalidad: 'BOLIVIANA', estadoCivil: ['CASADO', 'SOLTERO', 'CASADO', 'DIVORCIADO', 'VIUDO', 'CASADO', 'SOLTERO', 'CASADO', 'SOLTERO', 'DIVORCIADO'],
    matricula: (i) => `${String(persona(i).nac.getUTCFullYear()).slice(2)}${pad(persona(i).nac.getUTCMonth() + 1, 2)}${pad(persona(i).nac.getUTCDate(), 2)}${persona(i).ap1[0]}${persona(i).nombres[0]}${persona(i).ap2[0]}`,
    estadoIdentidad: ['VALIDADO', 'VALIDADO', 'VALIDADO', 'OBSERVADO', 'VALIDADO', 'NO_VALIDADO', 'VALIDADO', 'VALIDADO', 'PENDIENTE', 'VALIDADO'], fechaDefuncion: SKIP, telefono: (i) => persona(i).tel, telefonoMovil: (i) => persona(i).tel, direccion: (i) => `Calle ${AP2[i]} Nº ${10 + i * 21}, ${CIUDADES[i][1]}`, grupoSanguineo: (i) => GS[i],
  },
  FotoPersona: { mime: 'image/png', datos: png, actualizadoPor: (i, c) => c.id('Usuario', i) },
  PadronLegado: {
    legadoId: (i) => 900001 + i, estadoImportacion: ['IMPORTADO', 'IMPORTADO', 'IMPORTADO', 'IMPORTADO', 'IMPORTADO', 'IMPORTADO', 'IMPORTADO', 'IMPORTADO', 'RECHAZADO', 'RECHAZADO'],
    motivoRechazo: (i) => (i >= 8 ? 'DATOS_INCOMPLETOS' : SKIP), detalleRechazo: (i) => (i >= 8 ? 'Falta fecha de nacimiento válida' : SKIP), coincideConPersonaId: SKIP,
    personaId: (i, c) => c.id('Persona', i), matriculaLegada: (i) => `L-${900001 + i}`, tipoAfiliado: ['TITULAR', 'BENEFICIARIO'], estadoLegado: 'ACTIVO',
    datos: (i) => ({ fila: i + 1, origen: 'registro anterior', nombre: persona(i).directo }),
  },
  Afiliacion: {
    enteGestor: ENTES, condicion: ['TRABAJADOR', 'TRABAJADOR', 'RENTISTA', 'TRABAJADOR', 'DERECHOHABIENTE', 'TRABAJADOR', 'OTROS', 'TRABAJADOR', 'RENTISTA', 'TRABAJADOR'],
    condicionDetalle: SKIP, numeroPatronal: (i) => `CNS-${pad(100 + i, 3)}-2026`, totalGanado: (i) => 4500 + i * 650,
    cargo: ['Operador de planta', 'Contadora', 'Chofer', 'Secretaria', 'Técnico electricista', 'Docente', 'Enfermera', 'Administrador', 'Soldador', 'Auxiliar de oficina'],
    regional: (i) => REGIONALES[i], fechaInicio: (i) => fecha(-(1500 - i * 90)), fechaFin: SKIP, estado: ['ACTIVA', 'ACTIVA', 'ACTIVA', 'ACTIVA', 'ACTIVA', 'ACTIVA', 'ACTIVA', 'PENDIENTE', 'INACTIVA', 'ACTIVA'], cesantiaHasta: SKIP, motivo: SKIP,
  },
  RelacionFamiliar: {
    parentesco: ['CONYUGE', 'HIJO', 'HIJO', 'PADRE', 'MADRE', 'HIJO', 'CONYUGE', 'HERMANO', 'HIJO', 'CONYUGE'], fechaInicio: (i) => fecha(-(1200 - i * 60)), fechaFin: SKIP,
    estado: ['VALIDADA', 'VALIDADA', 'VALIDADA', 'PENDIENTE', 'VALIDADA', 'OBSERVADA', 'VALIDADA', 'VALIDADA', 'PENDIENTE', 'VALIDADA'], prorrogaEstudiosHasta: SKIP, observacion: SKIP,
    beneficiarioPersonaId: (i, c) => c.id('Persona', i + 5),
  },
  DocumentoRespaldo: {
    tipoDocumento: ['CERTIFICADO_MATRIMONIO', 'CERTIFICADO_NACIMIENTO', 'CERTIFICADO_NACIMIENTO', 'CI_TITULAR', 'CI_TITULAR', 'CERTIFICADO_NACIMIENTO', 'CERTIFICADO_MATRIMONIO', 'CERTIFICADO_NACIMIENTO', 'CI_TITULAR', 'CERTIFICADO_MATRIMONIO'],
    numeroDocumento: (i) => `DOC-2026-${pad(4500 + i, 6)}`, fechaEmision: (i) => fecha(-(2000 - i * 100)), entidadEmisora: 'SERECI',
    estadoValidacion: ['VALIDADO', 'VALIDADO', 'VALIDADO', 'PENDIENTE', 'VALIDADO', 'PENDIENTE', 'VALIDADO', 'VALIDADO', 'PENDIENTE', 'VALIDADO'], observacion: SKIP,
    usuarioRegistro: (i, c) => c.id('Usuario', i), bajaId: SKIP,
  },
  Baja: {
    tipo: ['TITULAR', 'TITULAR', 'TITULAR', 'TITULAR', 'BENEFICIARIO', 'BENEFICIARIO', 'TITULAR', 'BENEFICIARIO', 'TITULAR', 'TITULAR'],
    causal: ['RENUNCIA', 'DESPIDO', 'CESE_FUNCIONES', 'FALLECIMIENTO', 'DIVORCIO', 'LIMITE_EDAD', 'RENUNCIA', 'LIMITE_EDAD', 'OTRO', 'DESPIDO'], causalDetalle: SKIP,
    fechaHechoGenerador: (i) => fecha(-(100 - i * 6)), fechaPresentacion: (i) => fecha(-(90 - i * 6)), empresaId: (i, c) => c.id('Empresa', i), afiliacionId: SKIP, relacionId: SKIP,
    mesesCotizados: (i) => 24 + i * 6, cesantiaHasta: SKIP, bajaOrigenId: SKIP, estado: ['REGISTRADA', 'REGISTRADA', 'REGISTRADA', 'REGISTRADA', 'REGISTRADA', 'REGISTRADA', 'REGISTRADA', 'REGISTRADA', 'REGISTRADA', 'ANULADA'],
    observacion: SKIP, usuarioId: (i, c) => c.id('Usuario', i),
  },
  ValidacionIdentidad: {
    fuente: 'SEGIP', resultado: ['COINCIDE', 'COINCIDE', 'COINCIDE', 'NO_COINCIDE', 'COINCIDE', 'NO_ENCONTRADO', 'COINCIDE', 'COINCIDE', 'ERROR', 'COINCIDE'],
    estadoResultante: ['VALIDADO', 'VALIDADO', 'VALIDADO', 'OBSERVADO', 'VALIDADO', 'NO_VALIDADO', 'VALIDADO', 'VALIDADO', 'PENDIENTE', 'VALIDADO'],
    camposObservados: (i) => (i === 3 ? ['fechaNacimiento'] : []), respuestaCruda: (i) => ({ codigo: i === 5 ? 404 : 200 }), mensaje: (i) => (i === 3 ? 'La fecha de nacimiento no coincide' : 'Consulta realizada correctamente'),
    usuarioId: (i, c) => c.id('Usuario', i), fechaConsulta: (i) => dias(-(30 - i * 2)),
  },
  AuditoriaAfiliacion: {
    fechaHora: (i) => dias(-(20 - i)), usuario: (i) => persona(i).usuario, operacion: ['CREAR', 'ACTUALIZAR', 'ACTUALIZAR', 'CREAR', 'BAJA', 'ACTUALIZAR', 'CREAR', 'ACTUALIZAR', 'CREAR', 'ACTUALIZAR'],
    entidad: ['Afiliacion', 'Persona', 'RelacionFamiliar', 'Afiliacion', 'Baja'], entidadId: (i, c) => c.id('Afiliacion', i), campo: ['cargo', 'telefono', 'estado', 'regional', 'estado'],
    valorAnterior: 'Sin dato', valorNuevo: 'Dato actualizado', motivo: 'Corrección solicitada por el asegurado', documentoRespaldoId: SKIP,
  },
  Reserva: {
    modalidad: ['presencial', 'presencial', 'virtual', 'presencial', 'virtual', 'presencial', 'presencial', 'virtual', 'presencial', 'presencial'], fecha: (i) => fecha(i - 4), hora: (i) => hora(i), turno: (i) => (i % 2 ? 'tarde' : 'mañana'),
    estado: ['pendiente', 'confirmada', 'atendida', 'cancelada', 'no_asistio', 'confirmada', 'atendida', 'pendiente', 'confirmada', 'atendida'], canal: ['web', 'presencial', 'telefono', 'web', 'presencial'],
    observaciones: (i) => FRASES(i), motivoInasistencia: (i) => (i === 4 ? 'No se presentó a la cita' : SKIP), motivoNoAsignada: SKIP,
  },
  Ausencia: { fechaDesde: (i) => fecha(5 + i * 7), fechaHasta: (i) => fecha(7 + i * 7), tipo: ['permiso', 'licencia', 'vacaciones', 'permiso', 'licencia'], motivo: ['Vacaciones anuales', 'Capacitación', 'Trámite personal', 'Licencia por enfermedad', 'Congreso médico'] },
  PlanificacionMedica: {
    fecha: (i) => fecha(i + 1), horaInicio: '08:00', horaFin: '12:00', duracionCitaMinutos: 20, cuposPresenciales: 12, cuposPresencialesOcupados: (i) => i % 6, cuposVirtuales: 6, cuposVirtualesOcupados: (i) => i % 3,
  },
  Interconsulta: {
    pacienteNombre: (i) => persona(i).completo, medicoSolicitante: (i) => dr(i + 1), motivo: (i) => `Evaluación especializada: ${FRASES(i).toLowerCase()}`, urgente: (i) => i % 4 === 0,
    estado: ['pendiente', 'respondida', 'pendiente', 'respondida', 'pendiente', 'respondida', 'pendiente', 'respondida', 'pendiente', 'respondida'], fechaSolicitud: (i) => fecha(-(12 - i)),
    fechaRespuesta: (i) => (i % 2 ? fecha(-(10 - i)) : SKIP), respuesta: (i) => (i % 2 ? 'Se sugiere continuar tratamiento y control en 15 días' : SKIP),
  },
  Prescripcion: { codigo: (i) => `RX-2026-${pad(9001 + i, 5)}`, pacienteNombre: (i) => persona(i).completo, medicoNombre: (i) => dr(i + 2), fecha: (i) => dias(-(15 - i)), estado: ['emitida', 'dispensada', 'emitida', 'anulada', 'dispensada'] },
  ItemPrescripcion: {
    medicamentoNombre: (i) => MEDS[i][0], dosis: ['1 tableta', '1 cápsula', '2 tabletas', '1 ampolla'], frecuencia: ['Cada 8 horas', 'Cada 12 horas', 'Cada 24 horas', 'Cada 6 horas'], duracion: ['5 días', '7 días', '10 días', '3 días'], via: (i) => MEDS[i][4],
  },
  Inventario: { existencia: (i) => 200 + i * 40, stockMinimo: (i) => 40 + i * 5, stockMaximo: (i) => 600 + i * 50, lote: (i) => `LOT-2026-${pad(9001 + i, 5)}`, fechaVencimiento: (i) => fecha(300 + i * 45), proveedor: (i) => PROVEEDORES[i] },
  ReaccionAdversa: {
    paciente: (i) => persona(i).completo, reaccion: ['Urticaria generalizada', 'Náuseas y vómitos', 'Erupción cutánea', 'Mareos', 'Cefalea intensa'], gravedad: ['leve', 'moderada', 'grave', 'leve', 'moderada'], descripcion: (i) => `Reacción observada ${2 + i} horas posteriores a la dosis. ${FRASES(i)}`,
    fecha: (i) => dias(-(25 - i * 2)), estado: ['reportado', 'investigando', 'cerrado', 'reportado', 'investigando'], notasSeguimiento: (i) => (i % 2 ? 'Paciente evoluciona favorablemente' : ''),
  },
  IngresoCabecera: {
    codigo: (i) => `ING-2026-${9001 + i}`, tipo: ['compra', 'donacion', 'compra', 'devolucion', 'compra'], fecha: (i) => dias(-(60 - i * 5)), proveedor: (i) => PROVEEDORES[i],
    observaciones: 'Ingreso de medicamentos esenciales', estado: ['confirmado', 'confirmado', 'pendiente', 'confirmado', 'anulado'],
  },
  IngresoDetalle: { cantidad: (i) => 100 + i * 25, lote: (i) => `LOT-2026-${pad(8001 + i, 5)}`, fechaVencimiento: (i) => fecha(400 + i * 30), costoUnitario: (i) => 1.5 + i * 0.75, ubicacionRack: (i) => `R-${(i % 5) + 1}-${(i % 4) + 1}` },
  RemisionCabecera: {
    codigo: (i) => `REM-2026-${9001 + i}`, tipo: ['dispensacion', 'traslado', 'dispensacion', 'traslado', 'dispensacion'], fecha: (i) => dias(-(40 - i * 3)), destino: (i) => ['Farmacia Dispensación Externa', 'Sala de Internación', 'Emergencias', 'Quirófano', 'Consulta Externa'][i % 5],
    observaciones: 'Remisión mensual de medicamentos', estado: ['confirmada', 'pendiente', 'confirmada', 'anulada', 'confirmada'],
  },
  RemisionDetalle: { cantidad: (i) => 20 + i * 5, lote: (i) => `LOT-2026-${pad(8001 + i, 5)}` },
  Cama: {
    numero: (i) => `${101 + i}-A`, servicio: SERVICIOS, tipo: ['basica', 'basica', 'intermedia', 'basica', 'intermedia', 'basica', 'uci', 'basica', 'intermedia', 'basica'], piso: (i) => (i % 4) + 1, sala: (i) => `Sala ${101 + i}`,
    estado: ['disponible', 'ocupada', 'disponible', 'aislamiento', 'ocupada', 'mantenimiento', 'disponible', 'ocupada', 'disponible', 'ocupada'],
  },
  Quirofano: {
    nombre: (i) => `Quirófano ${i + 1} - ${['General', 'Traumatología', 'Ginecología', 'Cardiovascular', 'Neurocirugía', 'Urología', 'Pediatría', 'Oftalmología', 'Ambulatoria', 'Emergencias'][i]}`,
    tipoCirugia: ['Cirugía General', 'Traumatología', 'Ginecología', 'Cardiovascular', 'Neurocirugía', 'Urología', 'Cirugía Pediátrica', 'Oftalmología', 'Cirugía Ambulatoria', 'Cirugía de Emergencia'],
    estado: ['disponible', 'en_uso', 'disponible', 'mantenimiento', 'disponible', 'en_uso', 'disponible', 'disponible', 'disponible', 'en_uso'],
  },
  EquipoImagen: {
    nombre: ['Equipo de Rayos X Digital', 'Ecógrafo Doppler', 'Tomógrafo 64 cortes', 'Resonador Magnético 1.5T', 'Mamógrafo Digital', 'Densitómetro Óseo', 'Rayos X Portátil', 'Ecógrafo Obstétrico', 'Arco en C', 'Panorámico Dental'],
    tipo: ['radiografia', 'ecografia', 'tomografia', 'resonancia', 'mamografia', 'densitometria', 'radiografia', 'ecografia', 'fluoroscopia', 'radiografia'], marca: ['Siemens', 'Philips', 'GE Healthcare', 'Canon', 'Hologic', 'Hologic', 'Fujifilm', 'Samsung', 'Ziehm', 'Carestream'],
    modelo: (i) => `Modelo ${['MX-100', 'EPIQ-5', 'Revolution', 'Vantage', 'Selenia', 'Discovery', 'FDR-Go', 'HS-70', 'Vision', 'CS-8100'][i]}`, sala: (i) => `Sala ${['Rx', 'Eco', 'TC', 'RM', 'Mamo', 'Dens', 'Rx', 'Eco', 'Qx', 'Odonto'][i]}-${(i % 3) + 1}`,
    estado: ['operativo', 'operativo', 'en_uso', 'mantenimiento', 'operativo', 'operativo', 'operativo', 'fuera_servicio', 'operativo', 'operativo'],
  },
  EquipoLab: {
    codigo: (i) => `LAB-EQ-${9001 + i}`, nombre: ['Analizador Hematológico', 'Analizador de Química Clínica', 'Analizador de Orina', 'Centrífuga Clínica', 'Microscopio Binocular', 'Autoclave', 'Analizador de Electrolitos', 'Incubadora Microbiológica', 'Coagulómetro', 'Refrigerador de Muestras'],
    marca: ['Sysmex', 'Roche', 'Mindray', 'Hettich', 'Olympus', 'Tuttnauer', 'Abbott', 'Memmert', 'Stago', 'Thermo Fisher'], modelo: (i) => `Serie ${100 + i * 7}`, serie: (i) => `SN2026${pad(9001 + i, 5)}`,
    categoria: ['hematologia', 'quimica', 'uroanalisis', 'preparacion', 'microscopia', 'esterilizacion', 'quimica', 'microbiologia', 'coagulacion', 'almacenamiento'], ubicacion: (i) => `Área ${['Hematología', 'Química', 'Uroanálisis', 'Preparación', 'Microscopía', 'Esterilización', 'Electrolitos', 'Microbiología', 'Coagulación', 'Almacén'][i]}`,
    fechaAdquisicion: (i) => fecha(-(1200 - i * 50)), fechaUltimoMantenimiento: (i) => fecha(-(90 - i * 5)), fechaProximoMantenimiento: (i) => fecha(90 + i * 5), estado: ['operativo', 'operativo', 'operativo', 'mantenimiento', 'operativo', 'operativo', 'operativo', 'operativo', 'fuera_servicio', 'operativo'],
  },
  EstudioLab: {
    codigo: ['HMG', 'GLU', 'CRE', 'URE', 'COL', 'TRI', 'EGO', 'PCR', 'TPT', 'GSR'], nombre: ['Hemograma completo', 'Glucosa en ayunas', 'Creatinina', 'Urea', 'Colesterol total', 'Triglicéridos', 'Examen general de orina', 'Proteína C reactiva', 'Tiempo de protrombina', 'Grupo sanguíneo y Rh'],
    categoria: ['Hematología', 'Química', 'Química', 'Química', 'Química', 'Química', 'Uroanálisis', 'Inmunología', 'Coagulación', 'Banco de sangre'], muestra: ['sangre', 'sangre', 'sangre', 'sangre', 'sangre', 'sangre', 'orina', 'sangre', 'sangre', 'sangre'], tiempoHoras: [2, 1, 2, 2, 2, 2, 3, 4, 3, 1],
  },
  CamaUti: {
    numero: (i) => `UTI-${pad(21 + i, 2)}`, sector: ['Adultos', 'Adultos', 'Adultos', 'Adultos', 'Adultos', 'Adultos', 'Adultos', 'Neonatal', 'Neonatal', 'Pediátrica'], paciente: (i) => persona(i).completo, ci: (i) => persona(i).ci,
    diagnostico: DIAGNOSTICOS, medico: (i) => dr(i + 3), diasInternado: (i) => i + 1, estado: ['ocupada', 'ocupada', 'ocupada', 'ocupada', 'ocupada', 'ocupada', 'ocupada', 'ocupada', 'ocupada', 'ocupada'],
    pa: (i) => `${100 + i * 3}/${60 + i}`, spo2: (i) => 90 + (i % 8), fc: (i) => 70 + i * 4, temp: (i) => 36.4 + (i % 5) * 0.4, fr: (i) => 14 + i, esRecienNacido: (i) => i === 7 || i === 8,
  },
  EquipoUti: {
    nombre: ['Ventilador mecánico adulto', 'Monitor multiparámetro', 'Bomba de infusión', 'Desfibrilador', 'Ventilador neonatal', 'Monitor de presión invasiva', 'Cama eléctrica UTI', 'Bomba de jeringa', 'Aspirador de secreciones', 'Ecógrafo portátil'],
    tipo: ['Ventilación', 'Monitoreo', 'Infusión', 'Reanimación', 'Ventilación', 'Monitoreo', 'Mobiliario', 'Infusión', 'Soporte', 'Diagnóstico'], marca: ['Dräger', 'Philips', 'B. Braun', 'Zoll', 'Dräger', 'Edwards', 'Hill-Rom', 'Fresenius', 'Medela', 'Mindray'],
    cama: (i) => `UTI-${pad(21 + i, 2)}`, estado: ['en_uso', 'en_uso', 'operativo', 'operativo', 'en_uso', 'operativo', 'en_uso', 'operativo', 'mantenimiento', 'operativo'], numeroSerie: (i) => `UTI-SN-${pad(5001 + i, 5)}`,
  },
  MonitoreoUti: {
    paciente: (i) => persona(i).completo, cama: (i) => `UTI-${pad(21 + i, 2)}`, ci: (i) => persona(i).ci, pa: (i) => `${105 + i * 2}/${65 + i}`, spo2: (i) => 92 + (i % 7), fc: (i) => 72 + i * 3, temp: (i) => 36.5 + (i % 4) * 0.5, fr: (i) => 15 + i,
    vm: (i) => i % 3 === 0, glasgow: (i) => 8 + i, diuresis: (i) => `${40 + i * 5} ml/h`, ultimaActualizacion: (i) => hora(i, 6), alertas: (i) => (i % 4 === 0 ? ['Saturación en límite inferior'] : []),
  },
  Cirugia: {
    paciente: (i) => persona(i).completo, ci: (i) => persona(i).ci, quirofano: (i) => `Quirófano ${(i % 5) + 1}`, cirujano: (i) => dr(i), procedimiento: PROCEDIMIENTOS, diagnostico: DIAGNOSTICOS,
    fecha: (i) => fecha(i - 5), hora: (i) => hora(i, 7), tipo: ['programada', 'programada', 'urgencia', 'programada', 'programada'], estado: ['completada', 'completada', 'en_proceso', 'programada', 'programada', 'cancelada', 'programada', 'completada', 'programada', 'programada'],
    notaHallazgos: (i) => (i < 3 ? 'Sin hallazgos adicionales' : SKIP), notaTecnica: (i) => (i < 3 ? 'Técnica estándar sin complicaciones' : SKIP), notaIncidentes: (i) => (i < 3 ? 'Ninguno' : SKIP), notaAnestesia: (i) => (i < 3 ? 'General balanceada' : SKIP),
    notaDuracionMin: (i) => (i < 3 ? 60 + i * 20 : SKIP), notaRegistrada: (i) => i < 3,
  },
  ChecklistPreop: {
    paciente: (i) => persona(i).completo, ci: (i) => persona(i).ci, cirugia: PROCEDIMIENTOS, fecha: (i) => fecha(i - 3),
    items: (i) => [{ item: 'Consentimiento informado firmado', ok: true }, { item: 'Ayuno de 8 horas', ok: i % 3 !== 0 }, { item: 'Exámenes preoperatorios completos', ok: true }, { item: 'Marcación del sitio quirúrgico', ok: i % 2 === 0 }],
  },
  PacientePostop: {
    paciente: (i) => persona(i).completo, ci: (i) => persona(i).ci, procedimiento: PROCEDIMIENTOS, cirujano: (i) => dr(i), horaFin: (i) => hora(i, 9), sala: (i) => `Recuperación ${(i % 3) + 1}`,
    estado: ['recuperacion', 'estable', 'alta_post', 'recuperacion', 'estable'], horasPostop: (i) => i + 1, pa: (i) => `${110 + i}/${70 + (i % 5)}`, spo2: (i) => 94 + (i % 5), fc: (i) => 70 + i * 2,
  },
  PacienteInternado: {
    nombre: (i) => persona(i).completo, ci: (i) => persona(i).ci, edad: (i) => 2026 - persona(i).nac.getUTCFullYear(), cama: (i) => `${101 + i}-A`, servicio: SERVICIOS, medico: (i) => dr(i + 2), diagnostico: DIAGNOSTICOS,
    fechaIngreso: (i) => fecha(-(i + 2)), diasInternado: (i) => i + 2, estado: ['internado', 'internado', 'internado', 'internado', 'internado'], fechaAlta: SKIP, observacionCenso: SKIP, esRecienNacido: false,
    camaId: SKIP, observacionId: SKIP, triajeId: SKIP,
  },
  MovimientoCensoEnfermeria: {
    fecha: (i) => dias(-(10 - i)), paciente: (i) => persona(i).completo, ci: (i) => persona(i).ci, tipo: ['ingreso', 'traslado', 'ingreso', 'egreso', 'traslado'], servicioOrigen: (i) => SERVICIOS[i], camaOrigen: (i) => `${101 + i}-A`,
    servicioDestino: (i) => SERVICIOS[(i + 1) % 10], camaDestino: (i) => `${111 + i}-B`, observacion: (i) => FRASES(i), pacienteId: SKIP,
  },
  CierreCensoEnfermeria: { fecha: (i) => fecha(-(10 - i)), detalle: (i) => SERVICIOS.slice(0, 4).map((s, k) => ({ servicio: s, ocupadas: 6 + ((i + k) % 5), disponibles: 4 - ((i + k) % 4) })) },
  EvolucionMedica: { hora: (i) => hora(i), medico: (i) => dr(i), subjetivo: (i) => `Paciente refiere ${['mejoría', 'dolor leve', 'buen descanso', 'náuseas ocasionales', 'sin molestias'][i % 5]}`, objetivo: 'Signos vitales estables, buen estado general', plan: 'Continuar manejo indicado y control en 24 horas', fecha: (i) => fecha(-(5 - (i % 5))) },
  AsignacionDieta: {
    nombre: (i) => persona(i).completo, cama: (i) => `${101 + i}-A`, dieta: ['Dieta blanda', 'Dieta hipocalórica', 'Dieta hiposódica', 'Dieta líquida', 'Dieta para diabético', 'Dieta general', 'Dieta hipograsa', 'Dieta blanda', 'Dieta hipocalórica', 'Dieta general'],
    restricciones: ['Sin sal', 'Sin azúcar', 'Sin lácteos', 'Sin gluten', 'Ninguna'], desde: (i) => fecha(-(i + 1)), historial: (i) => [{ fecha: fecha(-(i + 3)).toISOString().slice(0, 10), dieta: 'Dieta líquida' }],
  },
  KardexPaciente: { nombre: (i) => persona(i).completo, cama: (i) => `${101 + i}-A`, diagnostico: DIAGNOSTICOS, medicamentos: (i) => [{ nombre: MEDS[i][0], dosis: '1 unidad', frecuencia: 'Cada 8 horas', via: MEDS[i][4] }, { nombre: MEDS[(i + 1) % 10][0], dosis: '1 unidad', frecuencia: 'Cada 12 horas', via: MEDS[(i + 1) % 10][4] }] },
  SolicitudAlta: {
    nombre: (i) => persona(i).completo, ci: (i) => persona(i).ci, cama: (i) => `${101 + i}-A`, medico: (i) => dr(i + 1), diagnostico: DIAGNOSTICOS, fechaIngreso: (i) => fecha(-(8 + i)), diasInternado: (i) => 8 + i,
    epicrisis: (i) => `Paciente evoluciona de forma favorable. ${FRASES(i)}`, tipoAlta: ['medica', 'medica', 'voluntaria', 'medica', 'traslado'], condicionEgreso: ['mejorado', 'mejorado', 'estable', 'mejorado', 'estable'], indicaciones: 'Control ambulatorio en 7 días', fechaProcesada: SKIP,
  },
  Triaje: {
    nombre: (i) => persona(i).completo, ci: (i) => persona(i).ci, edad: (i) => 2026 - persona(i).nac.getUTCFullYear(), genero: (i) => persona(i).sexo, nivel: ['I', 'II', 'III', 'IV', 'V', 'III', 'II', 'IV', 'III', 'V'],
    color: ['rojo', 'naranja', 'amarillo', 'verde', 'azul', 'amarillo', 'naranja', 'verde', 'amarillo', 'azul'], motivo: ['Dolor torácico', 'Dificultad respiratoria', 'Fractura expuesta', 'Fiebre alta', 'Control de herida', 'Dolor abdominal', 'Trauma craneal', 'Vómitos persistentes', 'Cefalea intensa', 'Curación'],
    horaIngreso: (i) => hora(i, 6), estado: ['espera', 'en_atencion', 'observacion', 'derivado', 'alta', 'espera', 'en_atencion', 'observacion', 'alta', 'espera'], urgente: (i) => i < 3, procedimientos: SKIP, diagnosticoId: SKIP, observaciones: (i) => FRASES(i),
    estadoEgreso: (i) => (i === 4 || i === 8 ? 'alta' : SKIP),
  },
  PacienteObservacion: {
    triajeId: SKIP, nombre: (i) => persona(i).completo, ci: (i) => persona(i).ci, cama: (i) => `OBS-${pad(i + 1, 2)}`, diagnostico: DIAGNOSTICOS, horaIngreso: (i) => hora(i, 5), medico: (i) => dr(i + 4),
    estado: ['estable', 'critico', 'mejorando', 'estable', 'mejorando'], horasEnObservacion: (i) => i + 2, historial: (i) => [{ hora: hora(i, 5), nota: 'Ingreso a observación' }, { hora: hora(i, 7), nota: 'Evolución estable' }], dadoDeAlta: false, fechaAlta: SKIP,
  },
  RecursoEmergencia: {
    nombre: ['Camillas', 'Sillas de ruedas', 'Desfibriladores', 'Ventiladores', 'Monitores de signos vitales', 'Oxígeno portátil', 'Carros de paro', 'Bombas de infusión', 'Ambulancias', 'Equipos de sutura'],
    categoria: ['Mobiliario', 'Mobiliario', 'Equipos', 'Equipos', 'Equipos', 'Equipos', 'Equipos', 'Equipos', 'Transporte', 'Instrumental'], disponible: (i) => 3 + (i % 5), total: (i) => 8 + (i % 4), unidad: 'unidades',
  },
  SolicitudLab: {
    paciente: (i) => persona(i).completo, ci: (i) => persona(i).ci, estudios: (i) => [['Hemograma completo', 'Glucosa en ayunas'], ['Creatinina', 'Urea'], ['Perfil lipídico'], ['Examen general de orina'], ['Proteína C reactiva']][i % 5], medicoSolicitante: (i) => dr(i + 1),
    fecha: (i) => fecha(-(6 - (i % 6))), hora: (i) => hora(i), estado: ['pendiente', 'en_proceso', 'completada', 'completada', 'pendiente', 'en_proceso', 'completada', 'cancelada', 'completada', 'pendiente'], urgente: (i) => i % 5 === 0,
  },
  Muestra: { paciente: (i) => persona(i).completo, ci: (i) => persona(i).ci, tipo: ['sangre', 'orina', 'sangre', 'suero', 'heces'], estudio: ['Hemograma completo', 'Examen general de orina', 'Glucosa', 'Perfil lipídico', 'Coproparasitológico'], hora: (i) => hora(i, 6), estado: ['pendiente', 'tomada', 'tomada', 'rechazada', 'tomada'] },
  ResultadoLab: {
    paciente: (i) => persona(i).completo, ci: (i) => persona(i).ci, estudio: ['Hemograma completo', 'Glucosa en ayunas', 'Creatinina', 'Perfil lipídico', 'Examen general de orina'], fecha: (i) => fecha(-(5 - (i % 5))),
    valores: (i) => [{ parametro: 'Hemoglobina', valor: String(12 + (i % 4)), unidad: 'g/dL', referencia: '12 - 16' }, { parametro: 'Glucosa', valor: String(80 + i * 3), unidad: 'mg/dL', referencia: '70 - 110' }],
    estado: ['completo', 'parcial', 'completo', 'pendiente', 'completo'], medicoSolicitante: (i) => dr(i + 1),
  },
  SolicitudImagen: {
    paciente: (i) => persona(i).completo, ci: (i) => persona(i).ci, estudio: ['Radiografía de tórax PA', 'Ecografía abdominal', 'Tomografía de cráneo', 'Resonancia de rodilla', 'Mamografía bilateral', 'Radiografía de columna lumbar', 'Ecografía obstétrica', 'Tomografía de abdomen', 'Radiografía de mano', 'Ecografía renal'],
    tipo: ['radiografia', 'ecografia', 'tomografia', 'resonancia', 'mamografia', 'radiografia', 'ecografia', 'tomografia', 'radiografia', 'ecografia'], medicoSolicitante: (i) => dr(i + 2), fecha: (i) => fecha(-(8 - i % 8)), urgente: (i) => i % 4 === 0,
  },
  EstudioDicom: {
    studyInstanceUid: (i) => `1.2.826.0.1.3680043.8.498.${10000001 + i}`, accessionNumber: (i) => `ACC-${9001 + i}`, modality: ['CR', 'US', 'CT', 'MR', 'MG', 'CR', 'US', 'CT', 'CR', 'US'],
    patientId: (i) => persona(i).ci, studyDate: (i) => fecha(-(8 - i % 8)), studyDescription: ['Radiografía de tórax PA', 'Ecografía abdominal', 'Tomografía de cráneo', 'Resonancia de rodilla', 'Mamografía bilateral', 'Radiografía de columna lumbar', 'Ecografía obstétrica', 'Tomografía de abdomen', 'Radiografía de mano', 'Ecografía renal'],
  },
  InstanciaDicom: { seriesInstanceUid: (i) => `1.2.826.0.1.3680043.8.498.2${pad(i + 1, 6)}`, sopInstanceUid: (i) => `1.2.826.0.1.3680043.8.498.3${pad(i + 1, 6)}`, rutaArchivo: (i) => `uploads/dicom/estudio-${pad(i + 1, 3)}/imagen-001.dcm`, tamanioBytes: (i) => 524288 + i * 40960 },
  EventoDicom: {
    studyInstanceUid: (i) => `1.2.826.0.1.3680043.8.498.${10000001 + i}`, sopInstanceUid: (i) => `1.2.826.0.1.3680043.8.498.3${pad(i + 1, 6)}`, estado: ['recibido', 'recibido', 'recibido', 'recibido', 'recibido', 'recibido', 'recibido', 'recibido', 'sin_emparejar', 'sin_emparejar'],
    emparejado: (i) => i < 8, motivo: (i) => (i >= 8 ? 'No se encontró solicitud asociada' : SKIP),
  },
  ProgramacionImagen: { paciente: (i) => persona(i).completo, ci: (i) => persona(i).ci, estudio: ['Radiografía de tórax PA', 'Ecografía abdominal', 'Tomografía de cráneo', 'Resonancia de rodilla', 'Mamografía bilateral'], equipo: ['Rayos X Digital', 'Ecógrafo Doppler', 'Tomógrafo 64 cortes', 'Resonador 1.5T', 'Mamógrafo Digital'], fecha: (i) => fecha(i), hora: (i) => hora(i) },
  InformeImagen: {
    paciente: (i) => persona(i).completo, ci: (i) => persona(i).ci, estudio: ['Radiografía de tórax PA', 'Ecografía abdominal', 'Tomografía de cráneo', 'Resonancia de rodilla', 'Mamografía bilateral'], fecha: (i) => fecha(-(6 - i % 6)),
    radiologo: (i) => dr(i + 5), hallazgos: 'Estructuras dentro de límites normales para la edad', conclusion: 'Estudio sin hallazgos patológicos significativos',
  },
  EventoTrazabilidad: {
    fecha: (i) => fecha(-(10 - i)), hora: (i) => hora(i, 7), usuario: (i) => persona(i).usuario, tipo: ['acceso', 'creación', 'modificación', 'consulta', 'exportación'], accion: ['Inicio de sesión', 'Registro de reserva', 'Actualización de datos', 'Consulta de historia clínica', 'Exportación de reporte'],
    modulo: ['Seguridad', 'Reservas', 'Afiliaciones', 'Historia clínica', 'Reportes'], detalle: (i) => FRASES(i), ip: (i) => `192.168.1.${10 + i}`,
  },
  IndicadorAsuss: {
    nombre: ['Cobertura de vacunación', 'Tiempo de espera en consulta', 'Ocupación de camas', 'Cumplimiento de citas', 'Satisfacción del usuario', 'Mortalidad hospitalaria', 'Infecciones intrahospitalarias', 'Partos institucionales', 'Rotación de medicamentos', 'Atención en emergencias'],
    valor: (i) => 70 + i * 2.5, meta: (i) => 80 + (i % 4) * 5, unidad: '%', tendencia: ['sube', 'baja', 'estable'], categoria: ['Prevención', 'Calidad', 'Gestión', 'Calidad', 'Calidad', 'Resultados', 'Seguridad', 'Materno infantil', 'Farmacia', 'Emergencias'],
    descripcion: (i) => `Indicador mensual de seguimiento institucional ${i + 1}`, cumple: (i) => 70 + i * 2.5 >= 80 + (i % 4) * 5,
  },
  EventoAuditoria: {
    fecha: (i) => fecha(-(10 - i)), hora: (i) => hora(i, 7), usuario: (i) => persona(i).usuario, tipo: ['seguridad', 'datos', 'configuración', 'acceso', 'datos'], modulo: ['Usuarios', 'Pacientes', 'Roles', 'Seguridad', 'Reportes'],
    descripcion: ['Inicio de sesión exitoso', 'Actualización de datos de paciente', 'Cambio de permisos de rol', 'Intento de acceso fallido', 'Descarga de reporte'], resultado: ['exitoso', 'exitoso', 'exitoso', 'fallido', 'exitoso'],
  },
  ReporteAsuss: {
    nombre: ['Reporte mensual de atenciones', 'Reporte de morbilidad', 'Reporte de vacunación', 'Reporte de partos', 'Reporte de egresos hospitalarios', 'Reporte de emergencias', 'Reporte de referencias', 'Reporte de consumo de medicamentos', 'Reporte de ocupación', 'Reporte de calidad'],
    descripcion: (i) => `Informe periódico ${i + 1} para la autoridad de fiscalización`, categoria: ['Atención', 'Epidemiología', 'Prevención', 'Materno infantil', 'Internación', 'Emergencias', 'Referencia', 'Farmacia', 'Gestión', 'Calidad'],
    formato: ['PDF', 'Excel', 'PDF', 'Excel', 'PDF'], periodicidad: ['mensual', 'mensual', 'trimestral', 'anual', 'mensual'], ultimaGeneracion: (i) => fecha(-(30 - i * 2)),
  },
  ArchivoAdjunto: {
    entidadTipo: ['persona', 'documento_respaldo', 'persona', 'documento_respaldo', 'persona'], entidadId: (i, c) => c.id('Persona', i), nombre: (i) => `documento_${i + 1}.pdf`, ruta: (i) => `uploads/archivos/documento_${i + 1}.pdf`,
    mime: 'application/pdf', tamano: (i) => 20480 + i * 1024, subidoPor: (i, c) => c.id('Usuario', i),
  },
  Ambulancia: {
    placa: (i) => `${3001 + i}-AMB`, marca: ['Mercedes-Benz', 'Toyota', 'Ford', 'Nissan', 'Renault', 'Hyundai', 'Volkswagen', 'Chevrolet', 'Peugeot', 'Fiat'], modelo: ['Sprinter', 'Hiace', 'Transit', 'Urvan', 'Master', 'H1', 'Crafter', 'N300', 'Boxer', 'Ducato'],
    anio: (i) => 2016 + i, tipo: ['tipo I', 'tipo II', 'tipo III'], estado: ['disponible', 'disponible', 'en_servicio', 'disponible', 'mantenimiento', 'disponible', 'en_servicio', 'disponible', 'disponible', 'disponible'],
    numeroChasis: (i) => `CH-AMB-${pad(7001 + i, 5)}`, numeroMotor: (i) => `MT-AMB-${pad(7001 + i, 5)}`, capacidadPacientes: (i) => 1 + (i % 2), equipamiento: () => ['Camilla', 'Oxígeno', 'Desfibrilador', 'Botiquín de emergencia'],
    kilometraje: (i) => 20000 + i * 8500, fechaAdquisicion: (i) => fecha(-(1500 - i * 60)), fechaUltimoMantenimiento: (i) => fecha(-(60 - i * 3)), fechaProximoMantenimiento: (i) => fecha(60 + i * 3),
    ubicacionLat: (i) => -16.5 + i * 0.01, ubicacionLng: (i) => -68.15 + i * 0.01, ubicacionActualizadaEn: (i) => dias(-i), vehiculoId: SKIP,
  },
  ServicioAmbulancia: {
    tipoServicio: ['emergencia', 'traslado_interhospitalario', 'traslado_programado', 'otro', 'emergencia'], paciente: (i) => persona(i).completo, ci: (i) => persona(i).ci,
    origen: (i) => `Domicilio zona ${AP1[i]}`, destino: (i) => ESTAB[i], fechaSalida: (i) => dias(-(i + 1)), fechaLlegada: (i) => (i % 3 === 2 ? SKIP : dias(-(i + 1) + 0.04)),
    estado: ['completado', 'completado', 'en_curso', 'completado', 'cancelado', 'completado', 'completado', 'en_curso', 'completado', 'completado'], observaciones: (i) => FRASES(i),
  },
  PersonalAmbulancia: {
    ci: (i) => String(9400001 + i), nombre: (i) => persona(i + 2).nombres, apellidoPaterno: (i) => persona(i + 2).ap1, apellidoMaterno: (i) => persona(i + 2).ap2,
    tipo: ['conductor', 'paramedico', 'enfermero', 'conductor', 'paramedico', 'medico', 'conductor', 'enfermero', 'paramedico', 'conductor'], especialidad: ['Emergencias', 'Atención prehospitalaria', 'Cuidados críticos'],
    licenciaConducir: (i) => (i % 3 === 0 ? `LIC-${pad(5001 + i, 6)}` : SKIP), telefono: (i) => persona(i + 2).tel,
  },
  AmbulanciaProgramacion: {
    diaSemana: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo', 'lunes', 'martes', 'miércoles'], fecha: (i) => fecha(i + 1), horaInicio: '08:00', horaFin: '16:00',
    destino: (i) => ESTAB[i], motivo: ['Traslado programado', 'Cobertura de evento', 'Turno de guardia'], personalIds: (i, c) => [c.id('PersonalAmbulancia', i), c.id('PersonalAmbulancia', i + 1)], vehiculoId: SKIP,
  },
  Vehiculo: {
    placa: (i) => `${5001 + i}-XYZ`, marca: ['Toyota', 'Nissan', 'Suzuki', 'Ford', 'Mitsubishi', 'Honda', 'Hyundai', 'Isuzu', 'Chevrolet', 'Kia'], modelo: ['Hilux', 'Frontier', 'Vitara', 'Ranger', 'L200', 'CR-V', 'Tucson', 'D-Max', 'Dmax', 'Sportage'],
    anio: (i) => 2015 + i, color: ['Blanco', 'Gris', 'Negro', 'Azul', 'Rojo'], tipo: ['camioneta', 'camioneta', 'automovil', 'camioneta', 'camioneta', 'automovil', 'automovil', 'camioneta', 'furgon', 'automovil'],
    numeroMotor: (i) => `MT-VEH-${pad(4001 + i, 5)}`, numeroChasis: (i) => `CH-VEH-${pad(4001 + i, 5)}`, capacidadPasajeros: (i) => 4 + (i % 3), kilometraje: (i) => 15000 + i * 7300,
    estado: ['disponible', 'asignado', 'asignado', 'disponible', 'en_mantenimiento', 'asignado', 'disponible', 'asignado', 'disponible', 'fuera_de_servicio'], fechaAdquisicion: (i) => fecha(-(1800 - i * 100)),
    ubicacionLat: (i) => -16.49 + i * 0.008, ubicacionLng: (i) => -68.13 + i * 0.008, ubicacionActualizadaEn: (i) => dias(-i),
  },
  Conductor: {
    nombreCompleto: (i) => persona(i + 3).directo, ci: (i) => String(9500001 + i), numeroLicencia: (i) => `LIC-${pad(8001 + i, 6)}`, categoriaLicencia: ['A', 'B', 'C', 'M', 'B'], fechaVencimientoLicencia: (i) => fecha(200 + i * 80),
    telefono: (i) => persona(i + 3).tel, correo: (i) => `cond.${persona(i + 3).usuario}${i + 1}@ejemplo.com`, estado: ['activo', 'activo', 'activo', 'inactivo', 'activo'],
  },
  AsignacionVehiculo: { fechaInicio: (i) => dias(-(60 - i * 4)), fechaFin: SKIP, observacionesInicio: 'Entrega del vehículo en buen estado', observacionesCierre: SKIP },
  SalidaVehiculo: {
    fechaHoraSalida: (i) => dias(-(9 - i)), kilometrajeSalida: (i) => 15000 + i * 7300, destino: (i) => `Visita a ${ESTAB[i]}`, motivo: ['Traslado de personal', 'Entrega de insumos', 'Trámite administrativo', 'Supervisión', 'Comisión de servicio'],
    unidadSolicitante: ['Administración', 'Farmacia', 'Dirección', 'Almacén', 'Enfermería'], nombreAutoriza: (i) => lic(i + 1), valeCombustible: (i) => `VC-${pad(3001 + i, 5)}`, litrosCombustible: (i) => 20 + i * 2.5, observaciones: SKIP, usuarioRegistroId: (i, c) => c.id('Usuario', i),
  },
  EntradaVehiculo: { fechaHoraEntrada: (i) => dias(-(9 - i) + 0.3), kilometrajeEntrada: (i) => 15040 + i * 7300, observaciones: SKIP, usuarioRegistroId: (i, c) => c.id('Usuario', i) },
  Taller: { nombre: ['Taller Central', 'Mecánica Automotriz El Sol', 'Servicio Técnico Andino', 'Taller Eléctrico Moderno', 'Frenos y Suspensión del Valle', 'Carrocería y Pintura Express', 'Lubricentro Norte', 'Taller de Motores Sur', 'Alineación y Balanceo', 'Taller Mecánico Integral'], tipo: ['interno', 'externo', 'externo', 'externo', 'externo', 'externo', 'externo', 'externo', 'externo', 'interno'], empresaExterna: (i) => (i % 9 === 0 ? SKIP : `Servicios Automotrices ${AP1[i]} S.R.L.`), especialidad: ['General', 'Mecánica', 'Electricidad', 'Frenos', 'Carrocería'], telefono: (i) => persona(i).tel },
  Repuesto: {
    codigo: (i) => `REP-${9001 + i}`, nombre: ['Filtro de aceite', 'Pastillas de freno', 'Batería 12V', 'Llanta 16 pulgadas', 'Amortiguador delantero', 'Bujías', 'Correa de distribución', 'Filtro de aire', 'Aceite de motor 15W40', 'Escobillas limpiaparabrisas'],
    categoria: ['Filtros', 'Frenos', 'Eléctrico', 'Neumáticos', 'Suspensión', 'Motor', 'Motor', 'Filtros', 'Lubricantes', 'Accesorios'], tipoVehiculo: ['camioneta', 'automovil', 'ambulancia'], ubicacion: (i) => `Estante ${(i % 5) + 1}`, stockActual: (i) => 8 + i * 3, stockMinimo: (i) => 4 + (i % 3), costoUnitario: (i) => 35 + i * 28.5,
  },
  Mantenimiento: { tipo: ['preventivo', 'correctivo'], descripcion: ['Cambio de aceite y filtros', 'Reparación del sistema de frenos', 'Revisión general', 'Cambio de batería', 'Alineación y balanceo'], fechaIngreso: (i) => dias(-(40 - i * 3)), kilometrajeIngreso: (i) => 15000 + i * 7300, fechaSalida: (i) => (i % 3 === 2 ? SKIP : dias(-(38 - i * 3))), costoManoObra: (i) => 120 + i * 35, usuarioRegistroId: (i, c) => c.id('Usuario', i) },
  MantenimientoRepuesto: { cantidad: (i) => 1 + (i % 4), costoUnitarioMomento: (i) => 35 + i * 28.5, usuarioRegistroId: (i, c) => c.id('Usuario', i) },
  HL7Mensaje: {
    tipo: ['ADT^A04', 'ORM^O01', 'ORU^R01', 'ADT^A01', 'ORM^O01'], entidadTipo: ['persona', 'solicitud_lab', 'resultado_lab', 'persona', 'solicitud_lab'], entidadId: (i, c) => c.id('Persona', i),
    contenido: (i) => `MSH|^~\\&|INTEGRA|HOSPITAL|LIS|LAB|${NOW.toISOString().slice(0, 10).replace(/-/g, '')}||ADT^A04|MSG${pad(i + 1, 5)}|P|2.5`, estado: ['enviado', 'pendiente', 'enviado', 'error', 'enviado'], intentos: (i) => (i % 5 === 3 ? 3 : 1),
    ultimoError: (i) => (i % 5 === 3 ? 'Tiempo de espera agotado' : SKIP), enviadoEn: (i) => (i % 5 === 1 || i % 5 === 3 ? SKIP : dias(-i)),
  },
  ConfiguracionInteroperabilidad: { hl7Habilitado: (i) => i % 2 === 0, hl7Host: (i) => `10.0.0.${10 + i}`, hl7Puerto: (i) => 2575 + i, hl7TimeoutMs: 5000, dicomHabilitado: (i) => i % 2 === 0, dicomAeTitleLocal: (i) => `INTEGRA${i + 1}`, actualizadoPor: (i, c) => c.id('Usuario', i) },
  CasoSocial: {
    motivo: ['Situación de abandono familiar', 'Adulto mayor sin red de apoyo', 'Violencia intrafamiliar', 'Recursos insuficientes para tratamiento', 'Discapacidad sin cobertura', 'Menor en situación de riesgo', 'Persona en situación de calle', 'Duelo y soporte familiar', 'Dificultad de acceso a medicamentos', 'Orfandad reciente'],
    tipoVulnerabilidad: ['abandono', 'adulto_mayor', 'violencia', 'pobreza', 'discapacidad', 'menor_riesgo', 'situacion_calle', 'duelo', 'pobreza', 'orfandad'], valoracionSocioeconomica: 'Ingresos familiares por debajo del promedio', valoracionFamiliar: 'Red de apoyo limitada',
    trabajadorSocial: (i) => lic(i + 6), estado: ['abierto', 'en_seguimiento', 'cerrado', 'abierto', 'en_seguimiento', 'abierto', 'cerrado', 'en_seguimiento', 'abierto', 'en_seguimiento'], fechaApertura: (i) => fecha(-(60 - i * 4)), fechaCierre: (i) => (i === 2 || i === 6 ? fecha(-5) : SKIP),
  },
  CasoSocialSeguimiento: { fecha: (i) => dias(-(30 - i * 2)), nota: (i) => `Visita de seguimiento. ${FRASES(i)}`, trabajadorSocial: (i) => lic(i + 6) },
  CasoSocialDerivacion: { institucion: ['Defensoría de la Niñez', 'Servicio Legal Integral', 'Hogar de Ancianos San José', 'Gobierno Municipal', 'Centro de Rehabilitación', 'Policía Comunitaria', 'Albergue Transitorio', 'Programa Social Estatal', 'Fundación de Apoyo', 'Defensoría del Pueblo'], motivo: (i) => FRASES(i), fecha: (i) => dias(-(20 - i)), estado: ['pendiente', 'atendida', 'pendiente', 'atendida'] },
  ConsentimientoAcceso: { otorgadoPor: (i) => persona(i).completo, alcance: ['historia_clinica', 'laboratorio', 'imagenologia', 'recetas', 'historia_clinica'], expiracion: (i) => fecha(60 + i * 20), estado: ['otorgado', 'otorgado', 'pendiente', 'otorgado', 'rechazado', 'otorgado', 'expirado', 'otorgado', 'pendiente', 'otorgado'] },
  NotaConsulta: {
    fecha: (i) => dias(-(10 - i)), subjetivo: ['Dolor de cabeza de 3 días', 'Tos persistente', 'Dolor lumbar', 'Fiebre y malestar general', 'Control de presión arterial'], objetivo: 'Paciente consciente, orientado, signos vitales dentro de parámetros', analisis: 'Cuadro compatible con diagnóstico presuntivo',
    plan: 'Tratamiento sintomático y control en una semana', diagnosticoTipo: ['presuntivo', 'definitivo'], indicaciones: 'Reposo relativo, hidratación y control médico', peso: (i) => 58 + i * 2.5, talla: (i) => 1.55 + i * 0.02, perimetroCefalico: SKIP,
    temperatura: (i) => 36.4 + (i % 4) * 0.3, presionArterial: (i) => `${110 + i * 2}/${70 + (i % 5) * 2}`, saturacion: (i) => 95 + (i % 5), frecuenciaCardiaca: (i) => 68 + i * 2, frecuenciaRespiratoria: (i) => 14 + (i % 5),
  },
  Vacuna: {
    nombre: ['BCG', 'Pentavalente', 'Antipolio', 'Rotavirus', 'Neumococo', 'SRP (Sarampión, Rubéola, Paperas)', 'Influenza', 'Fiebre Amarilla', 'Antitetánica', 'Hepatitis B'],
    fabricante: ['Serum Institute', 'Biological E', 'Sanofi', 'GSK', 'Pfizer', 'Merck', 'Sinovac', 'Bio-Manguinhos', 'Bharat Biotech', 'Valneva'],
    enfermedadPrevenida: ['Tuberculosis', 'Difteria, tétanos, tos ferina, hepatitis B y Hib', 'Poliomielitis', 'Diarrea por rotavirus', 'Neumonía', 'Sarampión, rubéola y paperas', 'Influenza estacional', 'Fiebre amarilla', 'Tétanos', 'Hepatitis B'],
    dosisRequeridas: [1, 3, 3, 2, 3, 2, 1, 1, 3, 3],
  },
  AplicacionVacuna: { ci: (i) => persona(i).ci, paciente: (i) => persona(i).completo, dosisNumero: (i) => (i % 3) + 1, fechaAplicacion: (i) => fecha(-(80 - i * 6)), lote: (i) => `VAC-${2026}-${pad(9001 + i, 4)}`, sitioAplicacion: ['Brazo izquierdo', 'Muslo derecho', 'Brazo derecho', 'Muslo izquierdo'], aplicadoPor: (i) => lic(i + 1), reaccionAdversa: SKIP },
  ConsultaOdontologica: {
    ci: (i) => persona(i).ci, paciente: (i) => persona(i).completo, odontologoId: SKIP, fecha: (i) => dias(-(14 - i)), motivo: ['Dolor dental', 'Limpieza dental', 'Control de ortodoncia', 'Extracción', 'Revisión general'], diagnostico: ['Caries profunda', 'Gingivitis', 'Maloclusión', 'Pieza no restaurable', 'Salud bucal estable'],
    procedimientosRealizados: ['Obturación con resina', 'Profilaxis dental', 'Ajuste de brackets', 'Exodoncia simple', 'Aplicación de flúor'], odontograma: (i) => ({ 11: 'sano', 16: i % 2 ? 'caries' : 'obturado', 26: 'sano', 36: i % 3 ? 'sano' : 'extraccion_indicada', 46: 'obturado' }), notaConsultaId: SKIP,
  },
  DonanteSangre: { ci: (i) => String(9600001 + i), nombre: (i) => persona(i + 1).directo, tipoSangre: (i) => GS[i], telefono: (i) => persona(i + 1).tel, fechaUltimaDonacion: (i) => fecha(-(120 - i * 8)), apto: (i) => i !== 9 },
  UnidadSangre: {
    codigo: (i) => `UB-2026-${pad(9001 + i, 5)}`, tipoSangre: (i) => GS[i], componente: ['sangre_total', 'plasma', 'plaquetas', 'globulos_rojos'], fechaExtraccion: (i) => fecha(-(20 - i)), fechaVencimiento: (i) => fecha(20 + i * 3),
    estado: ['disponible', 'disponible', 'reservada', 'disponible', 'transfundida', 'disponible', 'disponible', 'reservada', 'disponible', 'disponible'],
  },
  SolicitudTransfusion: { ci: (i) => persona(i).ci, paciente: (i) => persona(i).completo, tipoSangreRequerido: (i) => GS[i], componenteRequerido: ['sangre_total', 'plasma', 'plaquetas', 'globulos_rojos'], cantidadUnidades: (i) => 1 + (i % 3), urgente: (i) => i % 4 === 0, estado: ['pendiente', 'autorizada', 'transfundida', 'cancelada', 'pendiente'], unidadAsignadaId: SKIP },
  EnfermedadNotificable: { codigoCie10: ['A15', 'A90', 'B05', 'A00', 'B20', 'A37', 'B16', 'A01', 'B50', 'A82'], nombre: ['Tuberculosis respiratoria', 'Dengue', 'Sarampión', 'Cólera', 'VIH', 'Tos ferina', 'Hepatitis B aguda', 'Fiebre tifoidea', 'Paludismo', 'Rabia'], tipoNotificacion: ['semanal', 'inmediata', 'inmediata', 'inmediata', 'semanal', 'semanal', 'semanal', 'semanal', 'semanal', 'inmediata'] },
  NotificacionEpidemiologica: { ci: (i) => persona(i).ci, paciente: (i) => persona(i).completo, fechaDiagnostico: (i) => fecha(-(15 - i)), origenTipo: 'consulta', origenId: SKIP, estado: ['notificada', 'confirmada', 'descartada', 'notificada', 'confirmada'], observaciones: (i) => FRASES(i) },
  ConsentimientoProcedimiento: {
    ci: (i) => persona(i).ci, paciente: (i) => persona(i).completo, origenTipo: ['cirugia', 'procedimiento_invasivo'], origenId: (i) => i + 1, procedimientoDescripcion: PROCEDIMIENTOS, riesgosExplicados: 'Se explicaron riesgos, beneficios y alternativas del procedimiento',
    ciConfirmacion: (i) => persona(i).ci, estado: ['otorgado', 'otorgado', 'pendiente', 'otorgado', 'rechazado'], fechaOtorgado: (i) => (i % 5 === 2 || i % 5 === 4 ? SKIP : dias(-(10 - i))),
  },
  FichaGinecologica: {
    ci: (i) => persona(i * 2 + 1).ci, paciente: (i) => persona(i * 2 + 1).completo, fecha: (i) => dias(-(14 - i)), menarquiaEdad: (i) => 11 + (i % 4), fum: (i) => fecha(-(20 + i)), cicloDuracionDias: 5, cicloFrecuenciaDias: 28, cicloRegular: true, caracteristicasSangrado: 'Moderado', dismenorrea: 'Leve', menopausia: false,
    edadMenopausia: SKIP, metodoAnticonceptivo: ['Ninguno', 'Preservativo', 'Píldora', 'DIU', 'Implante'], antecedentesGinecologicos: 'Sin antecedentes relevantes', antecedentesIts: 'Niega', inspeccionGenital: 'Normal', especuloscopia: 'Sin hallazgos', cuelloUterino: 'Eutrófico', flujoVaginal: 'Fisiológico',
    tactoVaginal: 'Normal', uteroAnexos: 'Sin alteraciones', hallazgos: 'Examen ginecológico normal', papFecha: (i) => fecha(-(200 + i)), papResultado: 'Negativo', hpvFecha: (i) => fecha(-(200 + i)), hpvResultado: 'Negativo', mamografiaFecha: (i) => fecha(-(300 + i)), mamografiaResultado: 'BI-RADS 1', procedimientos: 'Ninguno', notaConsultaId: SKIP,
  },
  FichaObstetrica: {
    ci: (i) => persona(i * 2 + 1).ci, paciente: (i) => persona(i * 2 + 1).completo, fecha: (i) => dias(-(14 - i)), gestaciones: (i) => 1 + (i % 4), partos: (i) => i % 3, cesareas: (i) => i % 2, abortos: 0, hijosVivos: (i) => i % 3, complicacionesPrevias: 'Ninguna', fum: (i) => fecha(-(100 + i * 7)),
    edadGestacionalSemanas: (i) => 12 + i * 2, edadGestacionalDias: (i) => i % 7, fpp: (i) => fecha(180 - i * 14), tipoEmbarazo: 'Único', embarazoRiesgo: (i) => i % 4 === 0, motivoRiesgo: (i) => (i % 4 === 0 ? 'Edad materna avanzada' : SKIP), numeroControles: (i) => 2 + i,
    peso: (i) => 60 + i * 1.2, presionArterial: '110/70', alturaUterina: (i) => 18 + i, frecuenciaCardiacaFetal: (i) => 140 + i, movimientosFetales: true, presentacionFetal: 'Cefálica', edema: 'Ausente', sangrado: false, contracciones: false, signosAlarma: 'Ninguno', grupoRh: (i) => GS[i], laboratorios: 'Dentro de parámetros normales', ecografia: 'Embarazo intrauterino de evolución normal', tamizajes: 'Negativos', notaConsultaId: SKIP,
  },
  FichaPediatrica: {
    ci: (i) => persona(i).ci, paciente: (i) => persona(i).completo, fecha: (i) => dias(-(14 - i)), desarrolloMotor: 'Acorde a la edad', desarrolloLenguaje: 'Acorde a la edad', desarrolloSocial: 'Adecuado', desarrolloCognitivo: 'Adecuado', hitosAlcanzados: 'Sostén cefálico, sedestación y marcha', lactancia: 'Exclusiva hasta los 6 meses',
    alimentacionComplementaria: 'Iniciada a los 6 meses', alimentacionActual: 'Dieta variada', evaluacionNutricional: 'Eutrófico', prematuridad: false, semanasGestacionNacer: (i) => 38 + (i % 3), pesoNacer: (i) => 3.0 + i * 0.1, complicacionesNeonatales: 'Ninguna', hospitalizaciones: 'Ninguna',
    responsableNombre: (i) => persona(i + 5).directo, responsableParentesco: ['Madre', 'Padre', 'Abuela'], notaConsultaId: SKIP,
  },
  FichaOftalmologica: {
    ci: (i) => persona(i).ci, paciente: (i) => persona(i).completo, fecha: (i) => dias(-(14 - i)), avScOd: '20/40', avScOi: '20/50', avCcOd: '20/20', avCcOi: '20/25', esferaOd: (i) => -0.5 - i * 0.25, cilindroOd: -0.5, ejeOd: 90, adicionOd: (i) => (i > 5 ? 1.5 : SKIP),
    esferaOi: (i) => -0.75 - i * 0.25, cilindroOi: -0.25, ejeOi: 85, adicionOi: (i) => (i > 5 ? 1.5 : SKIP), distanciaPupilar: 62, examenOd: { cornea: 'transparente', cristalino: 'claro', fondo: 'normal' }, examenOi: { cornea: 'transparente', cristalino: 'claro', fondo: 'normal' },
    pioOd: (i) => 14 + (i % 4), pioOi: (i) => 14 + (i % 3), pioMetodo: 'Aplanación', movimientosOculares: 'Conservados', alineacion: 'Ortotropía', diplopia: false, camposVisuales: 'Normales', diagnosticoLateralidad: ['od', 'oi', 'bilateral'], diagnosticoDetalle: 'Error refractivo', notaConsultaId: SKIP,
  },
  Proveedor: { nombre: PROVEEDORES, direccion: (i) => `Av. ${AP2[i]} Nº ${300 + i * 17}, ${CIUDADES[i][1]}`, telefono: (i) => `2${String(2300001 + i * 1111).slice(0, 7)}`, correo: (i) => `ventas${i + 1}@proveedor-ejemplo.com` },
  LoteAlmacen: { lote: (i) => `LT-2026-${pad(9001 + i, 5)}`, cantidadInicial: (i) => 300 + i * 50, existencia: (i) => 200 + i * 30, costoUnitario: (i) => 2 + i * 0.85, fechaFabricacion: (i) => fecha(-(200 - i * 5)), fechaVencimiento: (i) => fecha(300 + i * 40), ubicacionRack: (i) => `R-${(i % 5) + 1}-${(i % 4) + 1}`, ingresoDetalleId: SKIP },
  MovimientoAlmacen: { fecha: (i) => dias(-(30 - i * 2)), tipo: ['ingreso', 'remision', 'ingreso', 'baja', 'ajuste_entrada', 'transferencia_salida', 'ingreso', 'remision', 'transferencia_entrada', 'ajuste_salida'], cantidad: (i) => 20 + i * 5, saldoLote: (i) => 200 + i * 30, documento: (i) => `DOC-${pad(9001 + i, 5)}`, usuario: (i) => persona(i).usuario, observaciones: (i) => FRASES(i) },
  TransferenciaCabecera: {
    codigo: (i) => `TRF-2026-${9001 + i}`, fecha: (i) => dias(-(25 - i * 2)), usuario: (i) => persona(i).usuario, observaciones: 'Transferencia entre almacenes', estado: ['completada', 'pendiente', 'en_transito', 'completada', 'anulada', 'completada', 'pendiente', 'completada', 'en_transito', 'completada'],
    despachadaEn: (i) => (i % 5 === 1 || i === 6 ? SKIP : dias(-(24 - i * 2))), despachadaPor: (i) => persona(i).usuario, recibidaEn: (i) => (i % 3 === 0 ? dias(-(23 - i * 2)) : SKIP), recibidaPor: (i) => (i % 3 === 0 ? persona(i + 1).usuario : ''), anuladaEn: SKIP, anuladaPor: '', motivoAnulacion: '',
  },
  TransferenciaDetalle: { cantidad: (i) => 30 + i * 5, cantidadRecibida: (i) => 30 + i * 5, costoUnitario: (i) => 2 + i * 0.85, loteOrigenId: (i, c) => c.id('LoteAlmacen', i), loteDestinoId: SKIP },
  BajaCabecera: { codigo: (i) => `BAJ-2026-${9001 + i}`, fecha: (i) => dias(-(20 - i)), motivo: ['Vencimiento', 'Deterioro', 'Rotura', 'Vencimiento', 'Contaminación'], observaciones: 'Baja registrada según protocolo', usuario: (i) => persona(i).usuario },
  BajaDetalle: { cantidad: (i) => 5 + i, costoUnitario: (i) => 2 + i * 0.85 },
  StockMinimoAlmacen: { minimo: (i) => 50 + i * 10, maximo: (i) => 500 + i * 50 },
  FarmadocDepartamento: { nombre: ['Región Altiplano', 'Región Valles', 'Región Llanos', 'Región Chaco', 'Región Amazonía', 'Región Norte', 'Región Sur', 'Región Este', 'Región Oeste', 'Región Central'], descripcion: (i) => `Agrupa las sucursales de la región ${i + 1}` },
  FarmadocSucursal: { nombre: ['Sucursal Centro', 'Sucursal Norte', 'Sucursal Sur', 'Sucursal Este', 'Sucursal Oeste', 'Sucursal Plaza', 'Sucursal Mercado', 'Sucursal Terminal', 'Sucursal Hospital', 'Sucursal Universitaria'], direccion: (i) => `Av. ${AP1[i]} Nº ${50 + i * 23}` },
  FarmadocCategoria: { nombre: ['Material de curación', 'Antisépticos y desinfectantes', 'Material de inyección', 'Soluciones parenterales', 'Insumos de laboratorio', 'Material de protección', 'Instrumental descartable', 'Material odontológico', 'Material de sutura', 'Insumos de limpieza'] },
  FarmadocInsumo: { nombre: ['Gasa estéril', 'Alcohol al 70%', 'Jeringa descartable 5 ml', 'Suero fisiológico 500 ml', 'Tubo de ensayo', 'Guantes de látex', 'Bisturí descartable', 'Cemento dental', 'Hilo de sutura', 'Hipoclorito de sodio'], unidadMedida: ['paquete', 'litro', 'unidad', 'frasco', 'unidad', 'caja', 'unidad', 'sobre', 'unidad', 'litro'], stockMinimo: (i) => 10 + i * 5 },
  FarmadocMovimiento: { mes: (i) => (i % 9) + 1, anio: 2026, estado: ['borrador', 'enviado', 'validado', 'rechazado', 'validado', 'enviado', 'validado', 'borrador', 'validado', 'enviado'], fechaEnvio: (i) => (['borrador'].includes(['borrador', 'enviado', 'validado', 'rechazado', 'validado', 'enviado', 'validado', 'borrador', 'validado', 'enviado'][i]) ? SKIP : dias(-(30 - i * 2))), comentarioRechazo: (i) => (i === 3 ? 'Existen diferencias en los saldos reportados' : SKIP), validadoPorId: (i, c) => ([2, 4, 6, 8].includes(i) ? c.id('Usuario', i + 1) : SKIP), validadoEn: (i) => ([2, 4, 6, 8].includes(i) ? dias(-(28 - i * 2)) : SKIP) },
  FarmadocMovimientoLinea: { saldoAnterior: (i) => 100 + i * 10, ingresos: (i) => 50 + i * 5, egresos: (i) => 40 + i * 4, saldoActual: (i) => 100 + i * 10 + 50 + i * 5 - (40 + i * 4) },
  FarmadocPermiso: { modulo: (i) => MODS[i % 5], ver: true, crear: (i) => i % 2 === 0, editar: (i) => i % 3 === 0, eliminar: false },
  FarmadocPerfil: { legadoId: SKIP, cargoLegadoId: SKIP, fotoPerfil: SKIP, debeCambiarPassword: false },
  FarmadocNotificacion: { tipo: ['recordatorio_cierre', 'atrasado'], periodoMes: (i) => (i % 9) + 1, periodoAnio: 2026, mensaje: ['Recuerde cerrar el movimiento mensual', 'El movimiento del mes se encuentra atrasado'], urlDestino: '/farmadoc/movimientos', leida: (i) => i % 3 === 0 },
  CafCategoria: { nombre: ['Bebidas calientes', 'Bebidas frías', 'Sándwiches', 'Postres', 'Ensaladas', 'Almuerzos', 'Snacks', 'Jugos naturales', 'Desayunos', 'Panadería'] },
  CafArticulo: { nombre: ['Café americano', 'Limonada', 'Sándwich de pollo', 'Torta de chocolate', 'Ensalada mixta', 'Almuerzo del día', 'Galletas integrales', 'Jugo de naranja', 'Desayuno continental', 'Empanada de queso'], descripcion: (i) => `Producto de cafetería ${i + 1}`, imagen: SKIP, precio: [8, 7, 15, 12, 14, 25, 6, 10, 20, 7], stock: (i) => 30 + i * 5, stockMinimo: 10 },
  CafCliente: { nombre: (i) => persona(i).nombres, apellido: (i) => persona(i).ap1, telefono: (i) => persona(i).tel, email: (i) => `cliente${i + 1}@ejemplo.com`, puntos: (i) => i * 15 },
  CafCaja: { montoApertura: 200, montoCierreSistema: (i) => (i < 9 ? 650 + i * 40 : SKIP), montoCierreReal: (i) => (i < 9 ? 650 + i * 40 : SKIP), diferencia: (i) => (i < 9 ? 0 : SKIP), abiertaEn: (i) => dias(-(10 - i)), cerradaEn: (i) => (i < 9 ? dias(-(10 - i) + 0.4) : SKIP), estado: (i) => (i < 9 ? 'cerrada' : 'abierta'), observaciones: SKIP },
  CafPromocion: { nombre: ['Combo desayuno', 'Café 2x1', 'Descuento estudiantes', 'Happy hour jugos', 'Postre gratis', 'Almuerzo ejecutivo', 'Cliente frecuente', 'Día del trabajador', 'Descuento del 10%', 'Merienda familiar'], tipo: ['porcentaje', 'monto_fijo'], valor: (i) => (i % 2 ? 2 : 10), montoMinimoCompra: (i) => (i % 3 === 0 ? 30 : SKIP), soloClientesFrecuentes: (i) => i === 6, fechaInicio: (i) => fecha(-30), fechaFin: (i) => fecha(60 + i * 5), articuloId: SKIP },
  CafVenta: { promocionId: SKIP, tipoEntrega: ['mesa', 'para_llevar'], numeroMesa: (i) => (i % 2 === 0 ? String((i % 8) + 1) : SKIP), subtotal: (i) => 20 + i * 4, descuento: 0, total: (i) => 20 + i * 4, metodoPago: ['efectivo', 'tarjeta', 'transferencia'], fecha: (i) => dias(-(9 - i)) },
  CafDetalleVenta: { cantidad: (i) => 1 + (i % 3), precioUnitario: (i) => 8 + i, subtotal: (i) => (1 + (i % 3)) * (8 + i) },
  CafMovimiento: { tipo: ['entrada', 'salida', 'ajuste'], cantidad: (i) => 10 + i * 2, motivo: ['Reposición de stock', 'Venta', 'Ajuste de inventario', 'Merma'], fecha: (i) => dias(-(9 - i)) },
  CafNotificacion: { rolDestino: ['admin', 'cajero', 'cocina'], tipo: ['stock_bajo', 'pedido_nuevo', 'caja_abierta'], mensaje: ['El artículo está por debajo del stock mínimo', 'Nuevo pedido recibido', 'Se abrió una caja'], fecha: (i) => dias(-(9 - i)), leida: (i) => i % 2 === 0 },
  ActivoCategoria: { nombre: ['Equipos médicos', 'Mobiliario', 'Equipos de computación', 'Vehículos', 'Instrumental quirúrgico', 'Equipos de oficina', 'Electrodomésticos', 'Herramientas', 'Equipos de laboratorio', 'Equipos de comunicación'] },
  ActivoZona: { nombre: ['Zona Norte', 'Zona Sur', 'Zona Este', 'Zona Oeste', 'Zona Central', 'Bloque A', 'Bloque B', 'Bloque C', 'Planta Baja', 'Primer Piso'] },
  ActivoArea: { nombre: ['Dirección', 'Administración', 'Farmacia', 'Laboratorio', 'Emergencias', 'Imagenología', 'Enfermería', 'Almacén', 'Sistemas', 'Archivo'], ubicacion: (i) => `Bloque ${String.fromCharCode(65 + (i % 4))}, Piso ${(i % 3) + 1}`, observaciones: SKIP },
  ActivoCustodio: { nombre: (i) => persona(i).nombres, apellido: (i) => `${persona(i).ap1} ${persona(i).ap2}`, ci: (i) => String(9700001 + i), cargo: ['Jefe de área', 'Técnico', 'Auxiliar', 'Administrador', 'Encargado'], modalidad: ['planta', 'contrato'], fechaNacimiento: (i) => persona(i).nac, fechaRegistro: (i) => fecha(-(300 - i * 10)), observaciones: SKIP, usuarioId: SKIP },
  ActivoFijo: {
    codigo: (i) => `AF-${9001 + i}`, nombre: ['Monitor de signos vitales', 'Escritorio ejecutivo', 'Computadora de escritorio', 'Camioneta institucional', 'Set de instrumental', 'Impresora multifunción', 'Refrigerador', 'Taladro industrial', 'Microscopio', 'Radio base'], marca: ['Mindray', 'Muebles Andes', 'HP', 'Toyota', 'Aesculap', 'Epson', 'LG', 'Bosch', 'Olympus', 'Motorola'],
    modelo: (i) => `M-${100 + i * 11}`, serie: (i) => `SER-${pad(6001 + i, 6)}`, calidad: ['BUENO', 'BUENO', 'REGULAR', 'BUENO', 'MALO'], descripcion: (i) => `Activo fijo asignado al área ${i + 1}`, estado: 'ASIGNACION', fechaAlta: (i) => fecha(-(900 - i * 40)), fechaTransferencia: SKIP, fechaBaja: SKIP, motivoBaja: SKIP,
  },
  ActivoAsignacion: { custodioAnterior: SKIP, tipo: ['ASIGNACION', 'NUEVA_ADQUISICION', 'TRANSFERENCIA', 'MANTENIMIENTO'], observaciones: 'Entrega con acta de recepción', fechaAsignacion: (i) => fecha(-(300 - i * 10)), fechaDevolucion: SKIP, usuarioId: (i, c) => c.id('Usuario', i) },
  ActivoSalida: { motivo: ['MANTENIMIENTO', 'REPARACION_EXTERNA', 'PRESTAMO_EVENTO', 'CALIBRACION', 'OTRO'], destino: ['Taller externo', 'Servicio técnico', 'Evento institucional', 'Laboratorio de calibración', 'Otra sede'], fechaSalida: (i) => fecha(-(30 - i * 2)), fechaRetornoEstimada: (i) => fecha(-(20 - i * 2)), fechaRetornoReal: SKIP, estadoAnterior: 'ASIGNACION', observaciones: SKIP, registradoPor: (i) => persona(i).usuario, usuarioId: (i, c) => c.id('Usuario', i) },
  NotaEnfermeria: { tipo: ['general', 'evolucion', 'incidente'], contenido: (i) => `Paciente ${['tranquilo', 'con dolor leve', 'afebril', 'estable', 'colaborador'][i % 5]} durante el turno. ${FRASES(i)}`, turno: ['mañana', 'tarde', 'noche'] },
  PlanCuidados: { diagnostico: ['Riesgo de infección', 'Dolor agudo', 'Deterioro de la movilidad física', 'Riesgo de caídas', 'Ansiedad', 'Déficit de autocuidado', 'Patrón respiratorio ineficaz', 'Riesgo de deterioro de la integridad cutánea', 'Desequilibrio nutricional', 'Alteración del sueño'], factores: (i) => FRASES(i), resultadosNoc: (i) => [{ codigo: '1902', nombre: 'Control del riesgo' }], intervencionesNic: (i) => [{ codigo: '6540', nombre: 'Control de infecciones' }], evaluacion: (i) => FRASES(i) },
  BalanceHidrico: { tipo: ['ingreso', 'egreso'], via: ['oral', 'endovenosa', 'diuresis', 'drenaje', 'oral'], volumenMl: (i) => 100 + i * 50, observacion: SKIP, registradoEn: (i) => dias(-(i * 0.2)) },
  ValoracionEnfermeria: { escala: ['Braden', 'Glasgow', 'Norton', 'Barthel', 'EVA', 'Downton', 'Braden', 'Glasgow', 'Norton', 'Barthel'], respuestas: (i) => ({ item1: i % 4, item2: (i + 1) % 4, item3: (i + 2) % 4 }), puntaje: (i) => 10 + i, nivel: ['bajo', 'moderado', 'alto'], observacion: (i) => FRASES(i) },
  AdministracionMedicamento: { programadaPara: (i) => dias(-(i * 0.1)), administradaEn: (i) => (i % 3 === 2 ? SKIP : dias(-(i * 0.1))), lote: (i) => `LT-2026-${pad(9001 + i, 5)}`, observacion: SKIP, verificacion: { pacienteCorrecto: true, medicamentoCorrecto: true, dosisCorrecta: true, viaCorrecta: true, horaCorrecta: true } },
  AsignacionTurnoEnfermeria: { fecha: (i) => fecha(i - 3), turno: ['mañana', 'tarde', 'noche'], area: ['Emergencias', 'Medicina Interna', 'Cirugía', 'Pediatría', 'UTI', 'Maternidad'], observacion: SKIP },
  ProduccionEnfermeriaDiaria: { fecha: (i) => fecha(-i), servicio: SERVICIOS, tipoAtencion: ['curaciones', 'inyectables', 'control de signos vitales', 'administración de medicamentos', 'nebulizaciones'], cantidad: (i) => 12 + i * 3, detalles: (i) => ({ mañana: 4 + i, tarde: 4, noche: 4 }), observacion: SKIP },
  PedidoEnfermeria: { departamento: SERVICIOS, fecha: (i) => fecha(-(20 - i * 2)), solicitante: (i) => lic(i), totalBs: (i) => 250 + i * 80, aprobadoPor: (i) => lic(i + 3), autorizadoPor: (i) => dr(i + 2), recibidoConforme: (i) => lic(i + 1) },
  DetallePedidoEnfermeria: { cantidadPedido: (i) => 20 + i * 5, cantidadEntregada: (i) => 20 + i * 5, unidad: ['caja', 'paquete', 'unidad', 'frasco'], articulo: ['Gasa estéril', 'Jeringa descartable 5 ml', 'Guantes de látex', 'Alcohol al 70%', 'Esparadrapo', 'Suero fisiológico 500 ml', 'Catéter venoso', 'Mascarilla quirúrgica', 'Algodón', 'Venda elástica'], codigo: (i) => `ART-${9001 + i}`, valorUnitario: (i) => 3 + i * 1.5, total: (i) => (20 + i * 5) * (3 + i * 1.5) },
  InventarioFisicoCabecera: { codigo: (i) => `INV-2026-${9001 + i}`, fecha: (i) => dias(-(30 - i * 2)), periodoMes: (i) => `2026-${pad((i % 9) + 1, 2)}`, fechaProgramada: (i) => fecha(-(32 - i * 2)), ciego: (i) => i % 2 === 0, observaciones: 'Inventario periódico de existencias', usuario: (i) => persona(i).usuario, cerradoEn: (i) => (i % 3 === 0 ? SKIP : dias(-(28 - i * 2))), cerradoPor: (i) => (i % 3 === 0 ? '' : persona(i).usuario) },
  InventarioFisicoDetalle: { existenciaSistema: (i) => 200 + i * 30, existenciaContada: (i) => 198 + i * 30, costoUnitario: (i) => 2 + i * 0.85, observaciones: SKIP },
  BitacoraAlmacen: { fecha: (i) => dias(-(20 - i)), usuario: (i) => persona(i).usuario, accion: ['crear', 'actualizar', 'confirmar', 'anular', 'ajustar'], entidad: ['Ingreso', 'Transferencia', 'Remisión', 'Baja', 'Inventario'], documento: (i) => `DOC-${pad(9001 + i, 5)}`, resumen: (i) => `Operación registrada en el almacén ${i + 1}`, datos: (i) => ({ cantidad: 10 + i }), origen: 'sistema', origenId: (i) => `ref-${i + 1}`, ip: (i) => `192.168.1.${20 + i}` },
  IinPartida: { codigo: ['25100', '25200', '25300', '25400', '25500', '25600', '25700', '25800', '25900', '26100'], nombre: ['Productos farmacéuticos', 'Material de curación', 'Material de laboratorio', 'Material odontológico', 'Instrumental menor', 'Material de limpieza', 'Material de escritorio', 'Productos químicos', 'Repuestos y accesorios', 'Insumos de imagenología'] },
  IinProducto: {
    codigo: (i) => `IIN-${9001 + i}`, nombre: (i) => MEDS[i][0], tipoProducto: ['medicamento', 'medicamento', 'medicamento', 'medicamento', 'medicamento', 'medicamento', 'medicamento', 'medicamento', 'medicamento', 'insumo'], grupoProducto: (i) => MEDS[i][5], concentracion: (i) => MEDS[i][2], formaFarmaceutica: (i) => MEDS[i][3],
    unidadPresentacion: ['caja', 'frasco', 'ampolla', 'blister', 'unidad'], stockMinimo: (i) => 20 + i * 5, descripcion: (i) => `Producto del catálogo institucional ${i + 1}`,
  },
  IinProveedor: { nombre: PROVEEDORES, nit: (i) => String(1029100001 + i * 19), contacto: (i) => persona(i + 2).directo, telefono: (i) => `2${String(2400001 + i * 1111).slice(0, 7)}`, direccion: (i) => `Calle ${AP1[i]} Nº ${150 + i * 9}` },
  IinUnidad: { nombre: ['Consulta Externa', 'Internación', 'Emergencias', 'Quirófano', 'Laboratorio', 'Imagenología', 'Farmacia', 'Odontología', 'Maternidad', 'Administración'], sigla: ['CEX', 'INT', 'EME', 'QUI', 'LAB', 'IMG', 'FAR', 'ODO', 'MAT', 'ADM'], tipo: ['asistencial', 'asistencial', 'asistencial', 'asistencial', 'apoyo', 'apoyo', 'apoyo', 'asistencial', 'asistencial', 'administrativa'] },
  IinIngreso: {
    almacen: ['Almacén Central', 'Almacén de Insumos'], fechaIngreso: (i) => fecha(-(80 - i * 6)), numeroNota: (i) => `NI-2026-${9001 + i}`, numeroRemision: (i) => `REM-${pad(3001 + i, 5)}`, numeroFactura: (i) => `FAC-${pad(7001 + i, 5)}`, numeroOrdenCompra: (i) => `OC-${pad(2001 + i, 5)}`,
    tipoIngreso: ['compra_local', 'transferencia', 'compra_local', 'donacion', 'compra_local', 'transferencia_regional', 'compra_local', 'devolucion', 'compra_local', 'otro'], observacion: SKIP, recibidoPor: (i) => lic(i), autorizadoPor: (i) => dr(i + 1), usuarioId: (i, c) => c.id('Usuario', i),
  },
  IinLote: { codigoLote: (i) => `L-2026-${pad(9001 + i, 5)}`, fechaVencimiento: (i) => fecha(300 + i * 40), cantidadInicial: (i) => 500 + i * 50, cantidadActual: (i) => 400 + i * 40, precioUnitario: (i) => 2.5 + i * 0.9, importeTotal: (i) => (500 + i * 50) * (2.5 + i * 0.9) },
  IinSalida: { numeroSalida: (i) => 900001 + i, fechaSalida: (i) => fecha(-(40 - i * 3)), almacenOrigen: ['Almacén Central', 'Almacén de Insumos'], numeroPedido: (i) => `PED-${pad(4001 + i, 5)}`, solicitadoPor: (i) => lic(i + 2), entregadoA: (i) => persona(i + 3).directo, observaciones: SKIP, usuarioId: (i, c) => c.id('Usuario', i) },
  IinSalidaDetalle: { cantidad: (i) => 20 + i * 3 },
  IinCierre: {
    almacen: 'Almacén Central', periodo: (i) => new Date(Date.UTC(2024, i, 1)), fechaDesde: (i) => new Date(Date.UTC(2024, i, 1)), fechaHasta: (i) => new Date(Date.UTC(2024, i + 1, 0)), usuarioId: (i, c) => c.id('Usuario', i), totalItems: (i) => 10 + i,
    importeSaldoAnterior: (i) => 10000 + i * 500, importeIngresosTransferencia: (i) => 2000 + i * 100, importeIngresosCompraLocal: (i) => 3000 + i * 150, importeTotalIngresos: (i) => 5000 + i * 250, importeEgresos: (i) => 4000 + i * 200, importeSaldoMes: (i) => 10000 + i * 500 + 5000 + i * 250 - 4000 - i * 200,
    observacion: SKIP, cerradoEn: (i) => new Date(Date.UTC(2024, i + 1, 2)),
  },
  IinCierreDetalle: {
    partidaCodigo: (i) => `2${5100 + i * 100}`, codigo: (i) => `IIN-${9001 + i}`, descripcion: (i) => MEDS[i][0], formaFarmaceutica: (i) => MEDS[i][3], grupoProducto: (i) => MEDS[i][5],
    saldoAnteriorCantidad: (i) => 100 + i * 5, saldoAnteriorPrecio: (i) => 2 + i * 0.5, saldoAnteriorImporte: (i) => (100 + i * 5) * (2 + i * 0.5), transferenciaCantidad: 50, transferenciaPrecio: (i) => 2 + i * 0.5, transferenciaImporte: (i) => 50 * (2 + i * 0.5),
    compraLocalCantidad: 30, compraLocalPrecio: (i) => 2 + i * 0.5, compraLocalImporte: (i) => 30 * (2 + i * 0.5), totalIngresosCantidad: 80, totalIngresosPrecio: (i) => 2 + i * 0.5, totalIngresosImporte: (i) => 80 * (2 + i * 0.5),
    egresoCantidad: 60, egresoImporte: (i) => 60 * (2 + i * 0.5), saldoMesCantidad: (i) => 100 + i * 5 + 20, saldoMesPrecio: (i) => 2 + i * 0.5, saldoMesImporte: (i) => (100 + i * 5 + 20) * (2 + i * 0.5),
  },
};

// ---------------------------------------------------------------- motor genérico
const STEM = {
  usuario: 'Usuario', persona: 'Persona', paciente: 'Persona', medico: 'Medico', cirujano: 'Medico', odontologo: 'Medico', almacen: 'Almacen', farmacia: 'Almacen', establecimiento: 'Establecimiento',
  cama: 'Cama', triaje: 'Triaje', observacion: 'PacienteObservacion', reserva: 'Reserva', notaConsulta: 'NotaConsulta', diagnostico: 'Diagnostico', prescripcion: 'Prescripcion', medicamento: 'Medicamento',
  lote: 'LoteAlmacen', empleador: 'Empresa', area: 'ActivoArea', personal: 'PersonalAmbulancia', ambulancia: 'Ambulancia', vehiculo: 'Vehiculo', afiliacion: 'Afiliacion', relacion: 'RelacionFamiliar',
  empresa: 'Empresa', baja: 'Baja', especialidad: 'Especialidad', conductor: 'Conductor', taller: 'Taller', repuesto: 'Repuesto', categoria: 'ActivoCategoria', zona: 'ActivoZona',
};
const SOLICITUD_POR_MODELO = { Muestra: 'SolicitudLab', ResultadoLab: 'SolicitudLab', ProgramacionImagen: 'SolicitudImagen', InformeImagen: 'SolicitudImagen' };
const OMITIR_SI_OPCIONAL = /defuncion|baja|anulad|rechazo|ultimoError|cesantia|devolucion|transferencia$|retornoReal|cerrad|despachad|recibid/i;
const NO_ENVIAR = /^(creadoEn|actualizadoEn|importadoEn|subidoEn)$/;

function nombreFijo(model, f, i, c) {
  const n = f.name;
  const p = persona(i + (c.offsetPersona[model] || 0));
  const l = n.toLowerCase();
  if (f.type === 'String') {
    if (/^(paciente|pacienteNombre)$/.test(n)) return p.completo;
    if (/^(medicoSolicitante|medico|medicoNombre|solicitadoPor|otorgadoPor|trabajadorSocial|aplicadoPor|radiologo|cirujano)$/.test(n)) return dr(i + 1);
    if (/^(ci|numeroDocumento|ciConfirmacion)$/.test(n)) return p.ci;
    if (/^(nombres?)$/.test(n)) return `${humanizar(model)} ${i + 1}`;
    if (/apellido|primerApellido/.test(l)) return p.ap1;
    if (/segundoApellido|apellidoMaterno/.test(l)) return p.ap2;
    if (/telefono|celular/.test(l)) return p.tel;
    if (/email|correo/.test(l)) return `contacto${i + 1}@ejemplo.com`;
    if (/direccion/.test(l)) return `Av. ${AP1[i % N]} Nº ${100 + i * 13}`;
    if (/ubicacion/.test(l)) return `Bloque ${String.fromCharCode(65 + (i % 4))}, Piso ${(i % 3) + 1}`;
    if (/^codigo/.test(l)) return `${model.slice(0, 3).toUpperCase()}-${9001 + i}`;
    if (/^(motivo|observacion|observaciones|descripcion|detalle|nota|contenido|comentario|mensaje|resumen)/.test(l)) return FRASES(i);
    if (/^hora/.test(l)) return hora(i);
    if (/^ip$/.test(l)) return `192.168.1.${10 + i}`;
    if (/mime/.test(l)) return 'application/pdf';
    if (/ruta|url/.test(l)) return `/ejemplo/${slug(model, '-')}/${i + 1}`;
    if (/lote/.test(l)) return `LT-2026-${pad(9001 + i, 5)}`;
    if (/^(usuario|creadoPor)$/.test(n)) return p.usuario;
    if (/estado/.test(l)) return 'activo';
    if (/tipo|categoria|clase/.test(l)) return 'general';
    return `${humanizar(n)} ${i + 1}`;
  }
  return undefined;
}

function valorGenerico(model, f, i, c) {
  const l = f.name.toLowerCase();
  const p = persona(i);
  switch (f.type) {
    case 'String': return nombreFijo(model, f, i, c);
    case 'Int': {
      if (/anio|gestion/.test(l)) return 2026;
      if (/^mes$|periodomes/.test(l)) return (i % 9) + 1;
      if (/piso/.test(l)) return (i % 4) + 1;
      if (/edad/.test(l)) return 20 + i * 5;
      if (/minimo/.test(l)) return 10 + i;
      if (/maximo/.test(l)) return 500 + i * 10;
      if (/cantidad|existencia|stock|total|disponible/.test(l)) return 10 + i * 3;
      if (/dias|horas|minutos|duracion/.test(l)) return 1 + i;
      if (/tamano|bytes/.test(l)) return 10240 + i * 512;
      if (/puerto/.test(l)) return 2575 + i;
      if (/orden/.test(l)) return i + 1;
      return i + 1;
    }
    case 'Float': case 'Decimal': {
      if (/temp/.test(l)) return 36.5 + (i % 4) * 0.3;
      if (/peso/.test(l)) return 60 + i;
      if (/talla/.test(l)) return 1.6 + i * 0.01;
      if (/lat/.test(l)) return -16.5 + i * 0.01;
      if (/lng|lon/.test(l)) return -68.15 + i * 0.01;
      if (/costo|precio|monto|total|valor|importe|saldo/.test(l)) return Math.round((10 + i * 5.5) * 100) / 100;
      return 10 + i;
    }
    case 'Boolean': return f.default === true ? true : (f.default === false ? false : true);
    case 'DateTime': {
      if (/nacimiento/.test(l)) return p.nac;
      if (/vencimiento|proxim|hasta|fin$|expiracion|retorno|programada/.test(l)) return fecha(30 + i * 10);
      return dias(-(i * 2 + 1));
    }
    case 'Json': return f.isList ? [] : {};
    case 'Bytes': return PNG_1X1;
    default: return undefined;
  }
}

function cargarModelo() {
  const dm = Prisma.dmmf && Prisma.dmmf.datamodel;
  if (dm && Array.isArray(dm.models)) return Object.fromEntries(dm.models.map((m) => [m.name, m]));
  const rt = process.env.DM_JSON ? require(process.env.DM_JSON) : (Prisma.dmmf || {}).datamodel;
  if (rt && rt.models && !Array.isArray(rt.models)) return Object.fromEntries(Object.entries(rt.models).map(([n, m]) => [n, { name: n, ...m }]));
  throw new Error('No se pudo leer el modelo de Prisma. Ejecute `npx prisma generate` primero.');
}

function calcularOrden(modelos) {
  const dur = {}; const blando = {};
  for (const [n, m] of Object.entries(modelos)) {
    dur[n] = new Set(); blando[n] = new Set();
    for (const f of m.fields) {
      if (f.kind === 'object' && f.relationFromFields && f.relationFromFields.length && f.type !== n) {
        (f.isRequired ? dur : blando)[n].add(f.type);
      } else if (f.kind === 'scalar' && f.type === 'Int' && /Id$/.test(f.name) && !f.isId) {
        const declarado = m.fields.some((g) => g.relationFromFields && g.relationFromFields.includes(f.name));
        if (!declarado) { const t = destinoInferido(n, f.name); if (t && t !== n) blando[n].add(t); }
      }
    }
  }
  const hecho = new Set(); const orden = []; const restantes = new Set(Object.keys(modelos));
  while (restantes.size) {
    let sig = [...restantes].filter((n) => [...dur[n]].every((d) => hecho.has(d)) && [...blando[n]].every((d) => hecho.has(d) || !restantes.has(d)));
    if (!sig.length) {
      const cand = [...restantes].filter((n) => [...dur[n]].every((d) => hecho.has(d)));
      if (!cand.length) throw new Error(`Ciclo de dependencias obligatorias: ${[...restantes].join(', ')}`);
      cand.sort((a, b) => [...blando[a]].filter((d) => !hecho.has(d)).length - [...blando[b]].filter((d) => !hecho.has(d)).length);
      sig = [cand[0]];
    }
    for (const n of sig) { orden.push(n); hecho.add(n); restantes.delete(n); }
  }
  return orden;
}

function destinoInferido(model, campo) {
  if (campo === 'solicitudId') return SOLICITUD_POR_MODELO[model] || null;
  const raiz = campo.replace(/Id$/, '');
  return STEM[raiz] || (raiz ? raiz[0].toUpperCase() + raiz.slice(1) : null);
}

function esPool(c, m) { return c.pool[m] && c.pool[m].length; }

function construirFila(model, mdef, i, c) {
  const datos = {};
  const usados = {};
  const ov = OVR[model] || {};
  const enlazado = (f) => {
    const rel = mdef.fields.find((g) => g.kind === 'object' && g.relationFromFields && g.relationFromFields.includes(f.name));
    if (rel) return { destino: rel.type, requerido: rel.isRequired };
    if (f.type === 'Int' && /Id$/.test(f.name) && !f.isId) return { destino: destinoInferido(model, f.name), requerido: f.isRequired, inferido: true };
    return null;
  };
  for (const f of mdef.fields) {
    if (f.kind === 'object') continue;
    if (f.isUpdatedAt || NO_ENVIAR.test(f.name)) continue;
    if (f.isId && f.hasDefaultValue) continue;
    let v;
    if (f.name in ov) {
      const spec = ov[f.name];
      v = typeof spec === 'function' ? spec(i, c) : Array.isArray(spec) ? spec[i % spec.length] : spec;
    } else {
      const lk = enlazado(f);
      if (lk && lk.destino && c.pool[lk.destino] !== undefined) {
        if (esPool(c, lk.destino)) {
          const paso = lk.destino === 'Persona' ? 5 : 1;
          const k = usados[lk.destino] || 0; usados[lk.destino] = k + 1;
          v = c.id(lk.destino, i + k * paso);
        } else v = SKIP;
      } else if (lk && lk.destino && lk.inferido) v = SKIP;
      else if (f.kind === 'enum') v = f.default;
      else if (!f.isRequired && (OMITIR_SI_OPCIONAL.test(f.name) || f.isUnique)) v = SKIP;
      else if (/^estado/i.test(f.name) && f.hasDefaultValue && typeof f.default === 'string') v = f.default;
      else v = valorGenerico(model, f, i, c);
      if (f.isList && v !== SKIP && v !== undefined && !Array.isArray(v)) v = [v];
    }
    if (v === SKIP || v === undefined) {
      if (f.isRequired && !f.hasDefaultValue && !(f.name in ov && ov[f.name] === SKIP)) {
        // requerido sin valor: último recurso
        const g = valorGenerico(model, f, i, c);
        if (g === undefined) throw new Error(`Sin valor para ${model}.${f.name}`);
        datos[f.name] = g;
      }
      continue;
    }
    datos[f.name] = v;
  }
  return datos;
}

async function main() {
  const modelos = cargarModelo();
  const orden = calcularOrden(modelos);
  const prisma = DRY ? crearSimulador(modelos) : new PrismaClient();
  const ctx = {
    pool: {}, offsetPersona: { Usuario: 0, Medico: 0 }, rolesExistentes: [],
    passwordHash: await bcrypt.hash(PASSWORD, 10),
    id(model, i) { const a = this.pool[model]; return a[((i % a.length) + a.length) % a.length]; },
  };
  for (const n of Object.keys(modelos)) ctx.pool[n] = [];

  if (!DRY) {
    const ya = await prisma.proveedor.findUnique({ where: { nombre: PROVEEDORES[0] } });
    if (ya && !FORCE) {
      console.error('Los datos de ejemplo ya fueron cargados (use --force para volver a cargarlos).');
      process.exit(1);
    }
  }
  ctx.rolesExistentes = (await prisma.rol.findMany({ select: { id: true } })).map((r) => r.id);

  const resumen = []; const fallos = [];
  for (const model of orden) {
    const mdef = modelos[model];
    const delegado = prisma[lowerFirst(model)];
    const campoId = mdef.fields.find((f) => f.isId);
    // alinear la secuencia del id con los datos ya existentes
    if (!DRY && campoId && campoId.hasDefaultValue && campoId.default && campoId.default.name === 'autoincrement') {
      try {
        const t = mdef.dbName || model; const col = campoId.dbName || campoId.name;
        await prisma.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"${t}"','${col}'), COALESCE((SELECT MAX("${col}") FROM "${t}"),0)+1, false)`);
      } catch (e) { /* tabla sin secuencia */ }
    }
    let ok = 0;
    for (let i = 0; i < N; i++) {
      let datos;
      try { datos = construirFila(model, mdef, i, ctx); } catch (e) { fallos.push(`${model}[${i}]: ${e.message}`); continue; }
      let creado = null;
      for (let intento = 0; intento < 3 && !creado; intento++) {
        try { creado = await delegado.create({ data: datos }); }
        catch (e) {
          if (e.code === 'P2002' && e.meta && e.meta.target) {
            const objetivo = [].concat(e.meta.target);
            const campo = mdef.fields.find((f) => f.type === 'String' && !f.isList && (objetivo.includes(f.name) || objetivo.includes(f.dbName)));
            if (campo && datos[campo.name]) { datos[campo.name] = `${datos[campo.name]} ${intento + 2}`; continue; }
          }
          fallos.push(`${model}[${i}]: ${String(e.message).split('\n').filter(Boolean).slice(-1)[0]}`);
          break;
        }
      }
      if (creado) {
        ok++;
        if (campoId) ctx.pool[model].push(creado[campoId.name]);
        else ctx.pool[model].push(creado[mdef.fields.find((f) => f.kind === 'scalar').name]);
      }
    }
    resumen.push([model, ok]);
  }

  // vínculos que dependen de un orden circular: administrador de establecimiento
  if (!DRY && ctx.pool.Establecimiento.length && ctx.pool.Usuario.length) {
    for (let i = 0; i < ctx.pool.Establecimiento.length; i++) {
      try { await prisma.establecimiento.update({ where: { id: ctx.pool.Establecimiento[i] }, data: { adminUsuarioId: ctx.pool.Usuario[i % ctx.pool.Usuario.length] } }); } catch (e) { /* opcional */ }
    }
  }

  const completos = resumen.filter(([, k]) => k === N).length;
  console.log(`\nTablas con ${N} registros: ${completos} de ${resumen.length}`);
  const incompletas = resumen.filter(([, k]) => k !== N);
  if (incompletas.length) console.log('Incompletas:', incompletas.map(([m, k]) => `${m}=${k}`).join(', '));
  if (fallos.length) { console.log(`\nAvisos (${fallos.length}):`); fallos.slice(0, 80).forEach((x) => console.log(' -', x)); }
  console.log(`\nContraseña de los usuarios de ejemplo: ${PASSWORD}`);
  if (DRY && process.env.DUMP) require('fs').writeFileSync(process.env.DUMP, JSON.stringify(prisma._filas));
  if (!DRY) await prisma.$disconnect();
}

// Simulador para validar sin base de datos (--dry): comprueba requeridos, tipos, únicos y claves foráneas.
function crearSimulador(modelos) {
  const filas = {}; const seq = {};
  const nombre = (m) => lowerFirst(m);
  const mapa = Object.fromEntries(Object.keys(modelos).map((m) => [nombre(m), m]));
  const tipoOk = (f, v) => {
    if (f.isList) return Array.isArray(v);
    switch (f.type) {
      case 'Int': return Number.isInteger(v);
      case 'Float': case 'Decimal': return typeof v === 'number' || typeof v === 'string';
      case 'String': return typeof v === 'string';
      case 'Boolean': return typeof v === 'boolean';
      case 'DateTime': return v instanceof Date && !isNaN(v);
      case 'Json': return v !== undefined;
      case 'Bytes': return Buffer.isBuffer(v);
      default: return true;
    }
  };
  const base = new Proxy({}, {
    get(_, prop) {
      if (prop === '_filas') return filas;
      if (prop === '$disconnect') return async () => {};
      if (prop === '$executeRawUnsafe') return async () => {};
      const model = mapa[prop]; if (!model) return undefined;
      const mdef = modelos[model]; filas[model] = filas[model] || [];
      return {
        findMany: async () => (model === 'Rol' ? [] : []),
        findUnique: async () => null,
        update: async () => ({}),
        create: async ({ data }) => {
          const fila = { ...data };
          for (const f of mdef.fields) {
            if (f.kind === 'object') continue;
            if (f.isId && f.hasDefaultValue) { seq[model] = (seq[model] || 0) + 1; fila[f.name] = seq[model]; continue; }
            const v = data[f.name];
            if (v === undefined || v === null) {
              if (f.isRequired && !f.hasDefaultValue && !f.isUpdatedAt) throw new Error(`Campo requerido vacío: ${f.name}`);
              continue;
            }
            if (!tipoOk(f, v)) throw new Error(`Tipo inválido en ${f.name} (${f.type}): ${JSON.stringify(v)}`);
          }
          for (const f of mdef.fields) {
            if (f.kind !== 'object' || !f.relationFromFields || !f.relationFromFields.length) continue;
            f.relationFromFields.forEach((c, k) => {
              const v = fila[c]; if (v === undefined || v === null) return;
              const to = f.relationToFields[k];
              if (!(filas[f.type] || []).some((r) => r[to] === v)) throw new Error(`FK rota: ${model}.${c}=${v} -> ${f.type}.${to}`);
            });
          }
          const unicos = [];
          mdef.fields.filter((f) => f.isUnique && f.kind === 'scalar').forEach((f) => unicos.push([f.name]));
          (mdef.uniqueFields || []).forEach((u) => unicos.push(u));
          if (mdef.primaryKey && mdef.primaryKey.fields) unicos.push(mdef.primaryKey.fields);
          const pk = mdef.fields.filter((f) => f.isId);
          if (pk.length) unicos.push(pk.map((f) => f.name));
          for (const u of unicos) {
            if (u.some((k) => fila[k] === undefined || fila[k] === null)) continue;
            const clave = JSON.stringify(u.map((k) => (fila[k] instanceof Date ? fila[k].toISOString() : fila[k])));
            if (filas[model].some((r) => JSON.stringify(u.map((k) => (r[k] instanceof Date ? r[k].toISOString() : r[k]))) === clave)) {
              const e = new Error(`Único duplicado ${u.join('+')}=${clave}`); e.code = 'DUP'; throw e;
            }
          }
          filas[model].push(fila);
          return fila;
        },
      };
    },
  });
  base._filas = filas;
  return base;
}

main().catch((e) => { console.error(e); process.exit(1); });
