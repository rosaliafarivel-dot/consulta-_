/**
 * Audita sedes y referencias sin modificar datos.
 * Desde backend: node scripts/auditar-sedes.js
 * Usa DATABASE_URL del entorno o backend/.env. Escribe JSON en stdout.
 */
const path = require('path');
const { PrismaClient, Prisma } = require('@prisma/client');

const CATALOGOS = new Set(['Establecimiento', 'FarmadocSucursal']);

function dependenciasDeSedes(modelos) {
  return modelos.flatMap(modelo => modelo.fields
    .filter(campo => campo.kind === 'scalar')
    .map(campo => {
      const relacion = modelo.fields.find(f =>
        f.kind === 'object' && CATALOGOS.has(f.type) &&
        f.relationFromFields?.includes(campo.name));
      const destino = relacion?.type ?? (campo.name === 'establecimientoId' ? 'Establecimiento' : null);
      if (!destino) return null;
      return {
        modelo: modelo.name,
        tabla: modelo.dbName || modelo.name,
        campo: campo.dbName || campo.name,
        catalogo: destino,
        relacionDeclaradaEnPrisma: Boolean(relacion),
      };
    })
    .filter(Boolean));
}

function identificador(nombre) {
  return '"' + nombre.replace(/"/g, '""') + '"';
}

async function auditar(prisma) {
  return prisma.$transaction(async tx => {
    // PostgreSQL rechaza cualquier escritura dentro de esta transacción.
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    const [conexion] = await tx.$queryRawUnsafe(
      "SELECT current_database() AS base, current_setting('transaction_read_only') AS solo_lectura");
    const establecimientos = await tx.establecimiento.findMany({
      select: { id: true, nombre: true, tipo: true, enteGestor: true, estado: true, departamento: true, ciudad: true },
      orderBy: { id: 'asc' },
    });
    const sucursales = await tx.farmadocSucursal.findMany({
      select: { id: true, nombre: true, activo: true, departamentoId: true },
      orderBy: { id: 'asc' },
    });
    const departamentosFarmacia = await tx.farmadocDepartamento.findMany({
      select: { id: true, nombre: true, activo: true },
      orderBy: { id: 'asc' },
    });
    const dependencias = [];
    for (const dependencia of dependenciasDeSedes(Prisma.dmmf.datamodel.models)) {
      const columna = identificador(dependencia.campo);
      const tabla = identificador(dependencia.tabla);
      const cantidades = await tx.$queryRawUnsafe(
        `SELECT ${columna} AS "sedeId", COUNT(*)::integer AS cantidad FROM ${tabla} GROUP BY ${columna} ORDER BY ${columna} NULLS LAST`);
      const catalogo = dependencia.catalogo === 'Establecimiento' ? establecimientos : sucursales;
      const ids = new Set(catalogo.map(s => s.id));
      dependencias.push({
        ...dependencia,
        cantidades: cantidades.map(c => ({
          ...c,
          referenciaSinCatalogo: c.sedeId !== null && !ids.has(c.sedeId),
        })),
      });
    }
    return {
      generadoEn: new Date().toISOString(),
      conexion,
      alcance: 'Catálogos y conteos de referencias directas. Las dependencias indirectas requieren revisar cada módulo.',
      revisionInstitucional: 'Pendiente de contrastar con el catálogo oficial proporcionado por la institución.',
      establecimientos,
      sucursalesFarmacia: sucursales,
      departamentosFarmacia,
      dependencias,
    };
  }, { isolationLevel: 'RepeatableRead', timeout: 60000 });
}

async function main() {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const prisma = new PrismaClient();
  try {
    const informe = await auditar(prisma);
    process.stdout.write(JSON.stringify(informe, null, 2) + '\n');
  } catch (error) {
    process.stderr.write(`No se pudo completar la auditoría de sedes (${error.code || error.name}).\n`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) main();
module.exports = { auditar, dependenciasDeSedes };
