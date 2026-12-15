const { z } = require('zod/v4');
const prisma = require('../../config/prisma-client');
const { falla } = require('./reglas');
const { bloquearEmpresa } = require('./correlatividad');

const designacion = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('TRABAJADOR'), personaId: z.number().int().positive().max(2147483647) }),
  z.strictObject({ tipo: z.literal('OTRO'), nombre: z.string().trim().min(2).max(150).regex(/^[\p{L}\p{M} .’'-]+$/u).refine(v => /\p{L}/u.test(v)),
    documento: z.string().trim().regex(/^[\p{L}\d][\p{L}\d./-]{0,39}$/u),
    complemento: z.string().trim().regex(/^[\p{L}\d/-]{0,16}$/u).optional() }),
]);
const solicitudCambio = z.strictObject({ version: z.number().int().nonnegative(), representante: designacion });
const clave = valor => String(valor || '').trim().toUpperCase().replace(/\s+/g, ' ');

function validar(valor, esquema = designacion) {
  const resultado = esquema.safeParse(valor);
  if (!resultado.success) falla('Complete la designación del representante/pagador con los datos solicitados.', 422);
  return resultado.data;
}

async function candidatos(db, empresaId, planillas) {
  const porPeriodo = planillas.map(({ periodo, detalles }) => {
    const inicio = new Date(periodo + '-01T00:00:00Z');
    const fin = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 1, 0));
    return { inicio, fin, documentos: new Set((detalles || []).map(t => clave(t.ciTrabajador))) };
  });
  if (!porPeriodo.length) return [];
  const afiliaciones = await db.afiliacion.findMany({ where: {
    empleadorId: empresaId, condicion: { in: ['TRABAJADOR', 'RENTISTA', 'OTROS'] },
    OR: porPeriodo.map(({ inicio, fin }) => ({ fechaInicio: { lte: fin }, OR: [
      { estado: { in: ['ACTIVA', 'ACTIVO'] }, fechaFin: null },
      { estado: { in: ['ACTIVA', 'ACTIVO', 'INACTIVA', 'DESAFILIADA'] }, fechaFin: { gte: inicio } },
    ] })),
  }, select: { fechaInicio: true, fechaFin: true, persona: { select: {
    id: true, nombres: true, primerApellido: true, segundoApellido: true,
    numeroDocumento: true, complemento: true, lugarExpedicion: true,
  } } } });
  const opciones = new Map();
  const porDocumento = new Map();
  for (const afiliacion of afiliaciones) {
    const persona = afiliacion.persona;
    if (!persona.numeroDocumento) continue;
    const documento = persona.numeroDocumento + (persona.complemento ? '-' + persona.complemento : '');
    const claves = [clave(documento), clave([documento, persona.lugarExpedicion].filter(Boolean).join(' '))];
    if (!porPeriodo.some(p => afiliacion.fechaInicio <= p.fin && (!afiliacion.fechaFin || afiliacion.fechaFin >= p.inicio)
      && claves.some(ci => p.documentos.has(ci)))) continue;
    const identidad = clave(documento);
    const ids = porDocumento.get(identidad) || new Set();
    ids.add(persona.id);
    porDocumento.set(identidad, ids);
    opciones.set(persona.id, { personaId: persona.id, nombre: [persona.nombres, persona.primerApellido, persona.segundoApellido].filter(Boolean).join(' '),
      documento: persona.numeroDocumento, complemento: persona.complemento || null, identidad });
  }
  return [...opciones.values()].filter(o => porDocumento.get(o.identidad).size === 1)
    .map(({ identidad, ...o }) => o).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

async function guardar(db, empresaId, declaracionId, version, representante, planillas) {
  const datos = validar(representante);
  const persona = datos.tipo === 'TRABAJADOR'
    ? (await candidatos(db, empresaId, planillas)).find(opcion => opcion.personaId === datos.personaId)
    : { nombre: datos.nombre, documento: datos.documento, complemento: datos.complemento || null };
  if (!persona) falla('Seleccione un trabajador identificado en las planillas de este trámite.', 422);
  return db.representantePagadorGestion.create({ data: { ...persona, declaracionId, version,
    tipo: datos.tipo, actor: 'empleador-' + empresaId } });
}

async function expediente(db, d) {
  const grupo = d.datos?.portal?.grupo?.id;
  if (!grupo) return { id: d.id, declaraciones: [d] };
  const declaraciones = await db.declaracionGestion.findMany({ where: { empresaId: d.empresaId, OR: [
    { envioId: 'PORTAL:' + grupo }, { envioId: { startsWith: 'PORTAL:' + grupo + ':' } },
  ] } });
  return { id: declaraciones.find(p => p.envioId === 'PORTAL:' + grupo)?.id || d.id, declaraciones };
}
const vigente = (db, declaracionId) => db.representantePagadorGestion.findFirst({
  where: { declaracionId }, orderBy: { version: 'desc' },
});
async function propio(db, empresaId, codigo) {
  const d = await db.declaracionGestion.findFirst({ where: { codigo, empresaId } });
  if (!d) falla('Declaración no encontrada en su empresa.', 404);
  return expediente(db, d);
}
const planillas = declaraciones => declaraciones.map(d => ({ periodo: d.periodo, detalles: d.datos?.detalles || [] }));

async function consultar(empresaId, codigo) {
  const tramite = await propio(prisma, empresaId, codigo);
  return { representante: await vigente(prisma, tramite.id), trabajadores: await candidatos(prisma, empresaId, planillas(tramite.declaraciones)) };
}

async function cambiar(empresaId, codigo, body) {
  const { version, representante } = validar(body, solicitudCambio);
  return prisma.$transaction(async db => {
    await bloquearEmpresa(db, empresaId);
    const tramite = await propio(db, empresaId, codigo);
    const actual = await vigente(db, tramite.id);
    if ((actual?.version || 0) !== version) falla('La designación cambió. Vuelva a consultar el trámite.', 409);
    const nuevo = await guardar(db, empresaId, tramite.id, version + 1, representante, planillas(tramite.declaraciones));
    await db.sincronizacionPortal.upsert({ where: { empresaId }, create: { empresaId, version: 1n },
      update: { version: { increment: 1n } } });
    return nuevo;
  });
}

module.exports = { validar, candidatos, guardar, expediente, vigente, consultar, cambiar };
