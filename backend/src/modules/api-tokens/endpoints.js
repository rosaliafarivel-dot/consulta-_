const base = '/api/interop/v1';

function endpoint({ metodo = 'GET', ruta, scope = null, grupo, resumen, descripcion, parametros = [], cuerpo = null, statusRespuesta = 200, ejemploRespuesta, curlRuta = ruta }) {
  const curl = metodo === 'GET'
    ? `curl -H "Authorization: Bearer $TOKEN" "https://<servidor>${base}${curlRuta}"`
    : `curl -X ${metodo} -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json"${cuerpo === null ? '' : ` -d '${JSON.stringify(cuerpo)}'`} "https://<servidor>${base}${curlRuta}"`;
  return {
    metodo,
    ruta,
    scope,
    grupo,
    resumen,
    descripcion,
    parametros,
    cuerpo,
    statusRespuesta,
    ejemploRespuesta,
    curl,
  };
}

const endpoints = [
  endpoint({
    ruta: '/whoami',
    grupo: 'Credenciales',
    resumen: 'Consulta la identidad del consumidor autenticado',
    descripcion: 'Devuelve el tipo de token, la empresa asociada cuando corresponde y los permisos concedidos.',
    ejemploRespuesta: { data: { consumidor: 'ASUSS', tipo: 'institucional', empresa: null, scopes: ['empresas:lectura', 'afiliacion:lectura'] } },
  }),
  endpoint({
    ruta: '/catalogo',
    grupo: 'Credenciales',
    resumen: 'Lista los recursos disponibles',
    descripcion: 'Permite comprobar la versión de la API y los grupos de recursos expuestos.',
    ejemploRespuesta: { data: { version: '1.0', recursos: ['empresas', 'derechos', 'catalogos', 'agenda', 'reservas'] } },
  }),
  endpoint({
    ruta: '/empresas',
    scope: 'empresas:lectura',
    grupo: 'Padrón de empleadores',
    resumen: 'Consulta empresas empleadoras',
    descripcion: 'Un token institucional puede consultar el padrón. Un token de empresa queda limitado a la empresa asociada.',
    ejemploRespuesta: { data: [{ id: 31, razonSocial: 'Empresa de ejemplo', nit: '1020304017', estado: 'activo', tipoEmpleador: 'privado' }] },
  }),
  endpoint({
    ruta: '/derechos',
    scope: 'afiliacion:lectura',
    grupo: 'Afiliación',
    resumen: 'Verifica el derecho vigente por documento',
    descripcion: 'Busca a la persona por número de documento y devuelve si tiene una afiliación activa. Para tokens de empresa, la verificación queda acotada a la empresa del token.',
    parametros: [{ nombre: 'documento', en: 'query', requerido: true, tipo: 'texto', descripcion: 'Número de documento de la persona.', ejemplo: '1234567' }],
    ejemploRespuesta: { data: { personaId: 508, nombre: 'Pérez Ana', vigente: true, empleador: 'Empresa de ejemplo' } },
    curlRuta: '/derechos?documento=1234567',
  }),
  endpoint({
    ruta: '/catalogos/establecimientos',
    scope: 'catalogos:lectura',
    grupo: 'Catálogos',
    resumen: 'Lista establecimientos activos',
    descripcion: 'Devuelve los establecimientos activos registrados en INTEGRA.',
    ejemploRespuesta: { data: [{ id: 1, nombre: 'Hospital de ejemplo', tipo: 'hospital', departamento: 'La Paz', ciudad: 'La Paz', enteGestor: 'CNS', estado: 'activo' }] },
  }),
  endpoint({
    ruta: '/agenda/especialidades', scope: 'agenda:lectura', grupo: 'Reserva de Fichas',
    resumen: 'Lista especialidades activas',
    descripcion: 'Devuelve las especialidades habilitadas para consultar disponibilidad y reservar fichas. Requiere token institucional.',
    ejemploRespuesta: { data: [{ id: 4, nombre: 'Medicina Interna', codigo: 'MI', duracionConsultaMinutos: 20, cuposPresenciales: 20, cuposVirtuales: 0 }] },
  }),
  endpoint({
    ruta: '/agenda/consultorios', scope: 'agenda:lectura', grupo: 'Reserva de Fichas',
    resumen: 'Lista consultorios activos',
    descripcion: 'Devuelve consultorios activos; opcionalmente filtra por especialidad. Requiere token institucional.',
    parametros: [{ nombre: 'especialidadId', en: 'query', requerido: false, tipo: 'entero', descripcion: 'Identificador de la especialidad.', ejemplo: '4' }],
    ejemploRespuesta: { data: [{ id: 12, nombre: 'Consultorio 3', establecimientoId: 1, especialidadId: 4, piso: 2, numero: '3' }] },
    curlRuta: '/agenda/consultorios?especialidadId=4',
  }),
  endpoint({
    ruta: '/agenda/planificaciones', scope: 'agenda:lectura', grupo: 'Reserva de Fichas',
    resumen: 'Consulta planificaciones activas por fecha',
    descripcion: 'Lista bloques activos de agenda para una fecha. Acepta filtros adicionales por médico, especialidad y establecimiento. Máximo 200 registros. Requiere token institucional.',
    parametros: [
      { nombre: 'fecha', en: 'query', requerido: true, tipo: 'fecha', descripcion: 'Día de la agenda en formato YYYY-MM-DD.', ejemplo: '2026-12-15' },
      { nombre: 'medicoId', en: 'query', requerido: false, tipo: 'entero', descripcion: 'Filtra por médico.', ejemplo: '25' },
      { nombre: 'especialidadId', en: 'query', requerido: false, tipo: 'entero', descripcion: 'Filtra por especialidad.', ejemplo: '4' },
      { nombre: 'establecimientoId', en: 'query', requerido: false, tipo: 'entero', descripcion: 'Filtra por establecimiento.', ejemplo: '1' },
    ],
    ejemploRespuesta: { data: [{ id: 82, establecimientoId: 1, especialidadId: 4, consultorioId: 12, medicoId: 25, fecha: '2026-12-15', horaInicio: '08:00', horaFin: '12:00', duracionCitaMinutos: 20, cuposPresenciales: 12, cuposPresencialesOcupados: 3, cuposVirtuales: 0, cuposVirtualesOcupados: 0, estado: 'activo' }], limite: 200 },
    curlRuta: '/agenda/planificaciones?fecha=2026-12-15&especialidadId=4',
  }),
  endpoint({
    ruta: '/agenda/disponibilidad', scope: 'agenda:lectura', grupo: 'Reserva de Fichas',
    resumen: 'Consulta horarios y cupos disponibles',
    descripcion: 'Devuelve bloques con horas disponibles, descontando reservas y ausencias. La fecha es obligatoria; puede combinarse con especialidad, médico y establecimiento. Máximo 200 bloques. Requiere token institucional.',
    parametros: [
      { nombre: 'especialidadId', en: 'query', requerido: false, tipo: 'entero', descripcion: 'Identificador de la especialidad.', ejemplo: '4' },
      { nombre: 'fecha', en: 'query', requerido: true, tipo: 'fecha', descripcion: 'Día exacto en formato YYYY-MM-DD.', ejemplo: '2026-12-15' },
      { nombre: 'medicoId', en: 'query', requerido: false, tipo: 'entero', descripcion: 'Filtra por médico.', ejemplo: '25' },
      { nombre: 'establecimientoId', en: 'query', requerido: false, tipo: 'entero', descripcion: 'Filtra por establecimiento.', ejemplo: '1' },
    ],
    ejemploRespuesta: { data: [{ id: 82, fecha: '2026-12-15', medico: { id: 25, nombre: 'Dr. Pérez, Ana' }, consultorio: { id: 12, nombre: 'Consultorio 3' }, especialidad: { id: 4, nombre: 'Medicina Interna' }, duracionCitaMinutos: 20, cuposPresencialesDisponibles: 9, cuposVirtualesDisponibles: 0, horas: ['08:00', '08:20', '08:40'], horasOcupadas: ['08:20'] }], limite: 200 },
    curlRuta: '/agenda/disponibilidad?especialidadId=4&fecha=2026-12-15',
  }),
  endpoint({
    ruta: '/agenda/ausencias', scope: 'agenda:lectura', grupo: 'Reserva de Fichas',
    resumen: 'Consulta ausencias médicas por periodo',
    descripcion: 'Lista ausencias que se cruzan con el intervalo indicado. El intervalo es inclusivo y no puede superar 90 días. Máximo 200 registros. Requiere token institucional.',
    parametros: [
      { nombre: 'desde', en: 'query', requerido: true, tipo: 'fecha', descripcion: 'Inicio del periodo en formato YYYY-MM-DD.', ejemplo: '2026-12-01' },
      { nombre: 'hasta', en: 'query', requerido: true, tipo: 'fecha', descripcion: 'Fin del periodo en formato YYYY-MM-DD.', ejemplo: '2026-12-31' },
      { nombre: 'medicoId', en: 'query', requerido: false, tipo: 'entero', descripcion: 'Filtra por médico.', ejemplo: '25' },
    ],
    ejemploRespuesta: { data: [{ id: 9, medicoId: 25, desde: '2026-12-12', hasta: '2026-12-13', tipo: 'licencia' }], limite: 200 },
    curlRuta: '/agenda/ausencias?desde=2026-12-01&hasta=2026-12-31',
  }),
  endpoint({
    ruta: '/reservas', scope: 'reservas:lectura', grupo: 'Reserva de Fichas',
    resumen: 'Consulta fichas reservadas por periodo',
    descripcion: 'Devuelve reservas del intervalo inclusivo, con nombre y documento del paciente. El intervalo no puede superar 90 días; los resultados se paginan (100 por defecto, máximo 200). El permiso entrega datos personales y debe asignarse solo a consumidores autorizados. Requiere token institucional.',
    parametros: [
      { nombre: 'desde', en: 'query', requerido: true, tipo: 'fecha', descripcion: 'Inicio del periodo en formato YYYY-MM-DD.', ejemplo: '2026-12-01' },
      { nombre: 'hasta', en: 'query', requerido: true, tipo: 'fecha', descripcion: 'Fin del periodo en formato YYYY-MM-DD.', ejemplo: '2026-12-31' },
      { nombre: 'pagina', en: 'query', requerido: false, tipo: 'entero', descripcion: 'Página de resultados; comienza en 1.', ejemplo: '1' },
      { nombre: 'limite', en: 'query', requerido: false, tipo: 'entero', descripcion: 'Resultados por página; por defecto 100 y máximo 200.', ejemplo: '100' },
    ],
    ejemploRespuesta: { data: [{ id: 410, paciente: { nombre: 'Ana Pérez López', documento: '1234567' }, medicoId: 25, consultorioId: 12, especialidadId: 4, establecimientoId: 1, planificacionId: 82, modalidad: 'presencial', fecha: '2026-12-15', hora: '08:00', turno: 'mañana', estado: 'confirmada', canal: 'ventanilla', creadoEn: '2026-12-10T14:00:00.000Z' }], paginacion: { pagina: 1, limite: 100, total: 1, totalPaginas: 1 } },
    curlRuta: '/reservas?desde=2026-12-01&hasta=2026-12-31&pagina=1&limite=100',
  }),
  endpoint({
    metodo: 'POST', ruta: '/reservas', scope: 'reservas:escritura', grupo: 'Reserva de Fichas',
    resumen: 'Crea una reserva de ficha',
    descripcion: 'Reserva una hora válida dentro de una planificación activa y consume el cupo de la modalidad. Identifique a la persona con personaId o CI. Requiere token institucional.',
    cuerpo: { ci: '1234567', planificacionId: 82, hora: '08:00', modalidad: 'presencial', observaciones: '' },
    statusRespuesta: 201,
    ejemploRespuesta: { data: { id: 411, pacienteId: 508, medicoId: 25, consultorioId: 12, especialidadId: 4, establecimientoId: 1, planificacionId: 82, modalidad: 'presencial', fecha: '2026-12-15', hora: '08:00', turno: 'mañana', estado: 'confirmada', canal: 'interop', creadoEn: '2026-12-10T14:05:00.000Z' } },
  }),
  endpoint({
    metodo: 'PATCH', ruta: '/reservas/:id/estado', scope: 'reservas:escritura', grupo: 'Reserva de Fichas',
    resumen: 'Actualiza el estado de una ficha',
    descripcion: 'Cambia el estado de la reserva (pendiente, confirmada, atendida, cancelada o no_asistio). Al cancelar se libera el cupo. Requiere token institucional.',
    parametros: [{ nombre: 'id', en: 'ruta', requerido: true, tipo: 'entero', descripcion: 'Identificador de la reserva.', ejemplo: '411' }],
    cuerpo: { estado: 'cancelada', motivoNoAsignada: 'Solicitud del paciente' },
    ejemploRespuesta: { data: { id: 411, pacienteId: 508, medicoId: 25, consultorioId: 12, especialidadId: 4, establecimientoId: 1, planificacionId: 82, modalidad: 'presencial', fecha: '2026-12-15', hora: '08:00', turno: 'mañana', estado: 'cancelada', canal: 'ventanilla', creadoEn: '2026-12-10T14:05:00.000Z' } },
    curlRuta: '/reservas/411/estado',
  }),
  endpoint({
    metodo: 'PATCH', ruta: '/reservas/:id/reprogramar', scope: 'reservas:escritura', grupo: 'Reserva de Fichas',
    resumen: 'Reprograma una ficha',
    descripcion: 'Mueve una reserva pendiente o confirmada a otra hora válida de una planificación activa. Requiere que haya cupo disponible. Requiere token institucional.',
    parametros: [{ nombre: 'id', en: 'ruta', requerido: true, tipo: 'entero', descripcion: 'Identificador de la reserva.', ejemplo: '411' }],
    cuerpo: { planificacionId: 83, hora: '09:00' },
    ejemploRespuesta: { data: { id: 411, pacienteId: 508, medicoId: 26, consultorioId: 15, especialidadId: 4, establecimientoId: 1, planificacionId: 83, modalidad: 'presencial', fecha: '2026-12-16', hora: '09:00', turno: 'mañana', estado: 'confirmada', canal: 'ventanilla', creadoEn: '2026-12-10T14:05:00.000Z' } },
    curlRuta: '/reservas/411/reprogramar',
  }),
];

function catalogo() {
  return {
    base,
    soloLectura: false,
    autenticacion: {
      esquema: 'Bearer',
      formato: 'int_<prefijo>_<secreto>',
      encabezado: 'Authorization: Bearer <TOKEN>',
      nota: 'Emita un token desde esta sección y guárdelo al copiarlo: INTEGRA almacena su huella y no vuelve a mostrar el secreto.',
    },
    endpoints,
    errores: [
      { status: 400, code: 'datos_invalidos', cuando: 'Falta un parámetro obligatorio o alguno tiene un formato no válido.' },
      { status: 401, code: 'token_api_invalido', cuando: 'Falta el token, está vencido o fue revocado.' },
      { status: 403, code: 'scope_insuficiente', cuando: 'El token no incluye el permiso requerido por el endpoint.' },
      { status: 403, code: 'token_institucional_requerido', cuando: 'El endpoint de Reserva de Fichas requiere un token institucional.' },
      { status: 404, code: 'planificacion_no_encontrada', cuando: 'La planificación o reserva no existe o no está activa.' },
      { status: 409, code: 'horario_ocupado', cuando: 'El horario ya fue reservado o no quedan cupos.' },
    ],
  };
}

module.exports = { catalogo };
