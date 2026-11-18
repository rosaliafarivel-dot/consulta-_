/**
 * Revisa o corrige el catálogo EN UNA COPIA creada con crear-copia-revision-sedes.js.
 * Uso: node scripts/preparar-catalogo-sedes.js <base_copia> [--aplicar] [--eliminar-sucursales-prueba]
 * La configuración de la aplicación y la base origen permanecen fuera de este proceso.
 */
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const catalogo = require('../config/sedes-institucionales.json');

function prepararPlan(establecimientos, sucursales, departamentos) {
  const nombres = new Set(catalogo.sedes.map(s => s.nombre));
  const plan = {
    establecimientos: catalogo.sedes.map(sede => ({
      codigo: sede.codigo,
      nombre: sede.nombre,
      coincidencias: establecimientos.filter(e => e.nombre === sede.nombre).map(e => e.id),
    })),
    sucursalesFarmacia: catalogo.sedes.map(sede => {
      const departamento = departamentos.find(d => d.nombre === sede.departamento);
      const candidatos = sucursales.filter(s => [sede.nombre, ...sede.aliasFarmacia].includes(s.nombre) &&
        s.departamentoId === departamento?.id);
      return { codigo: sede.codigo, nombre: sede.nombre, coincidencias: candidatos.map(s => s.id) };
    }),
    establecimientosFueraCatalogo: establecimientos.filter(e => !nombres.has(e.nombre)),
    sucursalesFueraCatalogo: [],
  };
  const reconocidas = new Set(plan.sucursalesFarmacia.flatMap(s => s.coincidencias));
  plan.sucursalesFueraCatalogo = sucursales.filter(s => !reconocidas.has(s.id));
  for (const grupo of [plan.establecimientos, plan.sucursalesFarmacia]) {
    if (grupo.some(s => s.coincidencias.length > 1)) {
      throw new Error('Hay varias coincidencias para una sede. Revisa los IDs antes de corregir el catálogo.');
    }
  }
  return plan;
}

async function preparar(prisma, aplicar, eliminarPruebas = false) {
  return prisma.$transaction(async tx => {
    if (!aplicar) await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    const establecimientos = await tx.establecimiento.findMany({
      select: { id: true, nombre: true, estado: true }, orderBy: { id: 'asc' },
    });
    const sucursales = await tx.farmadocSucursal.findMany({
      select: { id: true, nombre: true, departamentoId: true, activo: true }, orderBy: { id: 'asc' },
    });
    const departamentos = await tx.farmadocDepartamento.findMany({ select: { id: true, nombre: true } });
    const plan = prepararPlan(establecimientos, sucursales, departamentos);
    const sucursalesPruebaIds = plan.sucursalesFueraCatalogo.map(s => s.id);
    let borradoPruebas;
    if (eliminarPruebas) {
      const whereMovimientos = { sucursalId: { in: sucursalesPruebaIds } };
      borradoPruebas = {
        sucursales: sucursalesPruebaIds,
        movimientos: await tx.farmadocMovimiento.count({ where: whereMovimientos }),
        lineas: await tx.farmadocMovimientoLinea.count({ where: { movimiento: whereMovimientos } }),
        perfilesQueQuedaranSinSucursal: await tx.farmadocPerfil.count({ where: whereMovimientos }),
      };
    }
    if (!aplicar) return { modo: 'revision', ...plan, borradoPruebas };
    const correspondencias = [];
    for (const sede of catalogo.sedes) {
      const existenteId = plan.establecimientos.find(s => s.codigo === sede.codigo).coincidencias[0];
      const data = {
        nombre: sede.nombre, tipo: sede.tipo, departamento: sede.departamento, ciudad: sede.ciudad,
        direccion: sede.direccion, telefono: sede.telefono, nivel: sede.nivel,
        enteGestor: catalogo.institucion, estado: 'activo',
      };
      const establecimiento = existenteId
        ? await tx.establecimiento.update({ where: { id: existenteId }, data })
        : await tx.establecimiento.create({ data });
      const departamento = await tx.farmadocDepartamento.upsert({
        where: { nombre: sede.departamento },
        create: { nombre: sede.departamento, activo: true },
        update: { activo: true },
      });
      const sucursalId = plan.sucursalesFarmacia.find(s => s.codigo === sede.codigo).coincidencias[0];
      const datosSucursal = { nombre: sede.nombre, departamentoId: departamento.id, activo: true };
      if (sede.direccion) datosSucursal.direccion = sede.direccion;
      const sucursal = sucursalId
        ? await tx.farmadocSucursal.update({ where: { id: sucursalId }, data: datosSucursal })
        : await tx.farmadocSucursal.create({ data: datosSucursal });
      correspondencias.push({
        codigo: sede.codigo, establecimientoId: establecimiento.id, sucursalFarmaciaId: sucursal.id,
      });
    }
    await tx.establecimiento.updateMany({
      where: { id: { in: plan.establecimientosFueraCatalogo.map(e => e.id) } },
      data: { estado: 'inactivo' },
    });
    if (eliminarPruebas) {
      // Se conservan las cuentas y sus permisos. No se les inventa una sede nueva.
      await tx.farmadocPerfil.updateMany({
        where: { sucursalId: { in: sucursalesPruebaIds } }, data: { sucursalId: null },
      });
      await tx.farmadocMovimientoLinea.deleteMany({
        where: { movimiento: { sucursalId: { in: sucursalesPruebaIds } } },
      });
      await tx.farmadocMovimiento.deleteMany({ where: { sucursalId: { in: sucursalesPruebaIds } } });
      await tx.farmadocSucursal.deleteMany({ where: { id: { in: sucursalesPruebaIds } } });
    } else {
      await tx.farmadocSucursal.updateMany({
        where: { id: { in: sucursalesPruebaIds } }, data: { activo: false },
      });
    }
    return {
      modo: 'aplicado_en_copia',
      correspondencias,
      establecimientosDesactivados: plan.establecimientosFueraCatalogo.map(e => e.id),
      sucursalesDesactivadas: eliminarPruebas ? [] : sucursalesPruebaIds,
      borradoPruebas,
      pendiente: 'Clasificar los registros asociados a las sedes anteriores. La corrección de catálogo no extrae datos de hospital ni sincroniza servidores.',
    };
  }, { isolationLevel: 'Serializable', timeout: 60000 });
}

async function main() {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  let prisma;
  try {
    const nombre = process.argv[2];
    if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(nombre || '')) {
      throw new Error('Indica una base de revisión con prefijo integra_revision_sedes_.');
    }
    const conexion = new URL(process.env.DATABASE_URL);
    if (decodeURIComponent(conexion.pathname.slice(1)) === nombre) {
      throw new Error('La copia no puede coincidir con la base configurada en backend/.env.');
    }
    conexion.pathname = '/' + nombre;
    prisma = new PrismaClient({ datasources: { db: { url: conexion.toString() } } });
    const resultado = await preparar(prisma, process.argv.includes('--aplicar'),
      process.argv.includes('--eliminar-sucursales-prueba'));
    process.stdout.write(JSON.stringify({ base: nombre, ...resultado }, null, 2) + '\n');
  } catch (error) {
    process.stderr.write((error.code ? 'Error PostgreSQL ' + error.code : error.message) + '\n');
    process.exitCode = 1;
  } finally {
    await prisma?.$disconnect();
  }
}

if (require.main === module) main();
module.exports = { prepararPlan, preparar };
