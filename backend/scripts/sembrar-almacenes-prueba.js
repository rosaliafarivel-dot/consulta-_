/**
 * Carga los datos de ejemplo de «Almacenes Prueba» en una sede.
 *
 *   npm run seed:almacenes-prueba                 lista las sedes
 *   npm run seed:almacenes-prueba -- --sede=17    carga los datos en esa sede
 *
 * Solo agrega datos en tablas alp_, y no hace nada si la sede ya tiene productos. No asigna funciones a nadie.
 */
require('dotenv').config({ quiet: true });
const prisma = require('../src/config/prisma-client');
const datos = require('./datos/almacenes-prueba-ejemplo.json');

const GESTION = 2026;

async function cargar(sedeId) {
  const sede = await prisma.establecimiento.findUnique({ where: { id: sedeId }, select: { nombre: true } });
  if (!sede) throw new Error(`No existe la sede ${sedeId}.`);
  await prisma.$transaction(async (tx) => {
    if (await tx.alpProducto.count({ where: { sedeId } })) throw new Error(`${sede.nombre} ya tiene productos en Almacenes Prueba: no se cargó nada.`);
    const gestiones = await tx.alpGestion.findMany({ where: { sedeId } });
    const gestion = gestiones.find((g) => g.anio === GESTION);
    if (gestion?.cerradaEn || gestiones.some((g) => g.anio !== GESTION)) throw new Error(`Los datos de ejemplo son de ${GESTION} y ${sede.nombre} ya usa otra gestión: no se cargó nada.`);
    if (!gestion) await tx.alpGestion.create({ data: { sedeId, anio: GESTION } });

    // Los identificadores los pone la base; aquí se recuerda a cuál corresponde cada uno del archivo.
    const nuevos = {};
    const crear = async (clave, modelo, adaptar = (x) => x) => {
      nuevos[clave] = new Map();
      for (const { id, ...fila } of datos[clave]) {
        const creado = await tx[modelo].create({ data: { ...adaptar(fila), sedeId }, select: { id: true } });
        nuevos[clave].set(id, creado.id);
      }
    };
    const conProducto = (x) => ({ ...x, productoId: nuevos.productos.get(x.productoId) });
    const conLote = (x) => ({ ...x, loteId: nuevos.lotes.get(x.loteId) });
    const conSolicitud = (x) => ({ ...x, solicitudId: nuevos.solicitudes.get(x.solicitudId) });
    const referencias = (texto) => texto
      .replace(/SOL-(\d{4})-(\d{6})/g, (_, anio, n) => `SOL-${anio}-${String(nuevos.solicitudes.get(Number(n))).padStart(6, '0')}`)
      .replace(/Disposición #(\d+)/g, (_, n) => `Disposición #${nuevos.disposiciones.get(Number(n))}`);

    await crear('productos', 'alpProducto');
    await crear('existencias', 'alpExistencia', conProducto);
    await crear('lotes', 'alpLote', conProducto);
    await crear('solicitudes', 'alpSolicitud');
    await crear('items', 'alpSolicitudItem', (x) => conSolicitud(conProducto(x)));
    await crear('eventos', 'alpSolicitudEvento', conSolicitud);
    await crear('disposiciones', 'alpDisposicion', conLote);
    await crear('movimientos', 'alpMovimiento', (x) => ({ ...conProducto(x), referencia: referencias(x.referencia), observacion: referencias(x.observacion) }));
    await crear('movimientoLotes', 'alpMovimientoLote', (x) => ({ ...conLote(x), movimientoId: nuevos.movimientos.get(x.movimientoId) }));
    await tx.alpAuditoria.create({ data: { sedeId, usuario: 'Carga de ejemplo', accion: 'datos_ejemplo', detalle: 'Cargó los datos de ejemplo.' } });
  }, { timeout: 60000 });
  console.log(`Listo: ${datos.productos.length} productos de ejemplo en ${sede.nombre}.`);
}

async function main() {
  const sedeId = Number(process.argv.find((a) => a.startsWith('--sede='))?.slice(7));
  if (Number.isInteger(sedeId) && sedeId > 0) return cargar(sedeId);
  console.log('Indica la sede con --sede=NÚMERO:');
  for (const s of await prisma.establecimiento.findMany({ select: { id: true, nombre: true }, orderBy: { id: 'asc' } })) console.log(`  ${s.id}  ${s.nombre}`);
}

main().catch((err) => { console.error(err.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
