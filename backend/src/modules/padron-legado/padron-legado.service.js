const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { MOTIVOS_RECHAZO, parsearTelefono } = require('../../utils/padron-legado');

const LIMITE_MAXIMO = 100;
const MOTIVOS = [...Object.values(MOTIVOS_RECHAZO), 'DATOS_INCOMPLETOS'];

/** Lo que el saneamiento necesita ver de una fila rechazada, sin volcar `datos` entero. */
function mapRechazada(f) {
  const d = f.datos || {};
  return {
    id: f.id,
    legadoId: f.legadoId,
    motivo: f.motivoRechazo,
    detalle: f.detalleRechazo,
    coincideConPersonaId: f.coincideConPersonaId,
    matriculaLegada: f.matriculaLegada,
    tipoAfiliado: f.tipoAfiliado,
    estadoLegado: f.estadoLegado,
    cedula: d.cedula ?? null,
    nombres: d.name ?? null,
    apellidos: d.lastname ?? null,
    fechaNacimiento: d.day_of_birth ?? null,
    sexo: d.gender ?? null,
  };
}

/** Totales de la importación: cuánto entró, cuánto quedó en cola y por qué. */
async function resumen() {
  const [porEstado, porMotivo, porTipo] = await Promise.all([
    prisma.padronLegado.groupBy({ by: ['estadoImportacion'], _count: { _all: true } }),
    prisma.padronLegado.groupBy({
      by: ['motivoRechazo'],
      where: { estadoImportacion: 'RECHAZADO' },
      _count: { _all: true },
    }),
    prisma.padronLegado.groupBy({
      by: ['tipoAfiliado', 'estadoLegado'],
      where: { estadoImportacion: 'IMPORTADO' },
      _count: { _all: true },
    }),
  ]);

  const total = (filas) => filas.reduce((n, f) => n + f._count._all, 0);
  const cuenta = (estado) => porEstado.find((f) => f.estadoImportacion === estado)?._count._all ?? 0;

  return {
    total: total(porEstado),
    importadas: cuenta('IMPORTADO'),
    rechazadas: cuenta('RECHAZADO'),
    rechazadasPorMotivo: porMotivo.map((f) => ({ motivo: f.motivoRechazo, cantidad: f._count._all })),
    importadasPorTipo: porTipo.map((f) => ({
      tipoAfiliado: f.tipoAfiliado,
      estadoLegado: f.estadoLegado,
      cantidad: f._count._all,
    })),
  };
}

/** Cola de filas que no entraron a `personas`, con filtro por motivo y búsqueda. */
async function listarRechazadas({ motivo, q, page = 1, limit = 25 } = {}) {
  if (motivo && !MOTIVOS.includes(motivo)) {
    throw new ApiError(400, 'motivo_invalido', `motivo debe ser uno de: ${MOTIVOS.join(', ')}`);
  }
  const tomar = Math.min(Number(limit) || 25, LIMITE_MAXIMO);
  const pagina = Math.max(Number(page) || 1, 1);

  const condiciones = [{ estadoImportacion: 'RECHAZADO' }];
  if (motivo) condiciones.push({ motivoRechazo: motivo });

  const termino = (q || '').trim();
  if (termino) {
    // El legado guardaba todo en mayúsculas.
    const mayus = termino.toUpperCase();
    const alternativas = [
      { matriculaLegada: { startsWith: mayus } },
      { datos: { path: ['cedula'], string_contains: mayus } },
      { datos: { path: ['lastname'], string_contains: mayus } },
      { datos: { path: ['name'], string_contains: mayus } },
    ];
    if (/^\d+$/.test(termino)) alternativas.push({ legadoId: Number(termino) });
    condiciones.push({ OR: alternativas });
  }

  const where = { AND: condiciones };
  const [total, filas] = await Promise.all([
    prisma.padronLegado.count({ where }),
    prisma.padronLegado.findMany({
      where,
      orderBy: { legadoId: 'asc' },
      skip: (pagina - 1) * tomar,
      take: tomar,
    }),
  ]);
  return { total, page: pagina, limit: tomar, items: filas.map(mapRechazada) };
}

/**
 * Rastro legado de una persona ya importada: matrícula anterior, tipo y estado, y
 * el teléfono de contacto de emergencia (`numref` del sistema anterior), que
 * `personas` no modela y el carnet imprime. Solo se devuelve si es un teléfono
 * válido; lo demás (`N/A`, basura) es "sin contacto".
 */
async function dePersona(personaId) {
  const fila = await prisma.padronLegado.findUnique({ where: { personaId: Number(personaId) } });
  if (!fila) throw new ApiError(404, 'sin_rastro_legado', 'La persona no proviene del padrón legado');
  const { telefono, telefonoMovil } = parsearTelefono(fila.datos?.numref);
  return {
    legadoId: fila.legadoId,
    matriculaLegada: fila.matriculaLegada,
    tipoAfiliado: fila.tipoAfiliado,
    estadoLegado: fila.estadoLegado,
    importadoEn: fila.importadoEn,
    telefonoEmergencia: telefonoMovil ?? telefono ?? null,
  };
}

module.exports = { resumen, listarRechazadas, dePersona, MOTIVOS };
