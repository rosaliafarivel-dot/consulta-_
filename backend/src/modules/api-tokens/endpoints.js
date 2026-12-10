const base = '/api/interop/v1';

function endpoint({ ruta, scope = null, grupo, resumen, descripcion, parametros = [], ejemploRespuesta, curlRuta = ruta }) {
  return {
    metodo: 'GET',
    ruta,
    scope,
    grupo,
    resumen,
    descripcion,
    parametros,
    cuerpo: null,
    ejemploRespuesta,
    curl: `curl -H "Authorization: Bearer $TOKEN" "https://<servidor>${base}${curlRuta}"`,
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
    ejemploRespuesta: { data: { version: '1.0', recursos: ['empresas', 'derechos', 'catalogos'] } },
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
];

function catalogo() {
  return {
    base,
    soloLectura: true,
    autenticacion: {
      esquema: 'Bearer',
      formato: 'int_<prefijo>_<secreto>',
      encabezado: 'Authorization: Bearer <TOKEN>',
      nota: 'Emita un token desde esta sección y guárdelo al copiarlo: INTEGRA almacena su huella y no vuelve a mostrar el secreto.',
    },
    endpoints,
    errores: [
      { status: 400, code: 'datos_invalidos', cuando: 'El parámetro documento es obligatorio.' },
      { status: 401, code: 'token_api_invalido', cuando: 'Falta el token, está vencido o fue revocado.' },
      { status: 403, code: 'scope_insuficiente', cuando: 'El token no incluye el permiso requerido por el endpoint.' },
    ],
  };
}

module.exports = { catalogo };
