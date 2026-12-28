const c = require('./comun');
const { prisma, num, dia } = c;

const DISPOSICIONES = { destruccion: 'Destrucción', devolucion: 'Devolución', resguardo: 'Mantener en resguardo', otro: 'Otra instrucción' };

async function listar() {
  const hoy = c.aFecha(c.hoyTexto());
  const filas = await prisma.alpLote.findMany({
    where: { fechaVencimiento: { lt: hoy }, OR: [{ cantidad: { gt: 0 } }, { disposicion: { isNot: null } }] },
    include: { producto: true, disposicion: true }, orderBy: [{ fechaVencimiento: 'asc' }, { codigoLote: 'asc' }],
  });
  return filas.map((l) => ({
    lote_id: l.id, lote: l.codigoLote, codigo: l.producto.codigo, nombre: l.producto.nombre, unidad: l.producto.unidad, cantidad: num(l.cantidad),
    fecha_vencimiento: dia(l.fechaVencimiento), dias_vencido: Math.round((hoy - l.fechaVencimiento) / 86400000),
    disposicion: l.disposicion && {
      id: l.disposicion.id, tipo: l.disposicion.disposicion, texto: DISPOSICIONES[l.disposicion.disposicion], estado: l.disposicion.estado,
      instruccion: l.disposicion.observacionNacional, creada_por: l.disposicion.creadaPor, creada_en: l.disposicion.creadaEn,
      informe: l.disposicion.observacionAlmacen, cantidad: num(l.disposicion.cantidadEjecutada),
      ejecutada_por: l.disposicion.ejecutadaPor, ejecutada_en: l.disposicion.ejecutadaEn,
    },
  }));
}

function leerNota(valor, mensaje) {
  const nota = c.texto(valor, 2000);
  if (!nota) throw c.invalido(mensaje);
  return nota;
}

async function disponer(loteId, { disposicion, observacion } = {}, usuario) {
  const id = c.leerId(loteId);
  if (!Object.hasOwn(DISPOSICIONES, disposicion ?? '')) throw c.invalido('Selecciona la disposición.');
  const nota = leerNota(observacion, 'Escribe la instrucción oficial u observación.');
  await prisma.$transaction(async (tx) => {
    const lote = await tx.alpLote.findUnique({ where: { id } });
    if (!lote) throw c.noExiste('El lote no existe.');
    await c.bloquearProducto(tx, lote.productoId);
    const actual = await tx.alpLote.findUnique({ where: { id }, include: { disposicion: true } });
    if (actual.cantidad.lte(0) || dia(actual.fechaVencimiento) >= c.hoyTexto()) throw c.conflicto('El lote ya no tiene cantidad pendiente o no está vencido.');
    if (actual.disposicion) throw c.conflicto('Este lote ya tiene una disposición registrada. Revisa su historial.');
    await tx.alpDisposicion.create({ data: { loteId: id, disposicion, observacionNacional: nota, creadaPorId: usuario.id, creadaPor: usuario.nombre } });
    await c.auditar(tx, usuario, 'disposicion_registrada', `Registró disposición ${DISPOSICIONES[disposicion]} para lote vencido ${lote.codigoLote}.`);
  }, c.OPCIONES_TX);
}

/** Destrucción y devolución descuentan el lote completo; resguardo y «otro» solo dejan constancia. */
async function cumplir(disposicionId, { observacion } = {}, usuario) {
  const id = c.leerId(disposicionId);
  const nota = leerNota(observacion, 'Registra observaciones sobre el cumplimiento.');
  await prisma.$transaction(async (tx) => {
    const previa = await tx.alpDisposicion.findUnique({ where: { id }, include: { lote: true } });
    if (!previa) throw c.noExiste('La disposición no existe.');
    await c.bloquearProducto(tx, previa.lote.productoId);
    const d = await tx.alpDisposicion.findUnique({ where: { id }, include: { lote: { include: { producto: true } } } });
    if (d.estado !== 'pendiente_accion') throw c.conflicto('Esta disposición ya fue atendida.');
    let ejecutada = c.CERO;
    if (['destruccion', 'devolucion'].includes(d.disposicion)) {
      const hoy = c.aFecha(c.hoyTexto());
      const gestion = await c.resolverGestion(null, tx);
      await c.exigirGestionAbierta(tx, gestion);
      if (hoy.getUTCFullYear() !== gestion) throw c.conflicto(`La salida se registra con fecha de hoy y no corresponde a la gestión ${gestion}.`);
      if (d.lote.cantidad.lte(0)) throw c.conflicto('El lote ya no tiene cantidad pendiente.');
      ({ cantidad: ejecutada } = await c.registrarSalida(tx, {
        productoId: d.lote.productoId, gestion, partes: [{ loteId: d.loteId, cantidad: d.lote.cantidad }], referencia: `Disposición #${id}`,
        observacion: nota, destino: d.disposicion === 'devolucion' ? 'Oficina Nacional' : 'Disposición autorizada', fecha: hoy, usuario,
      }));
    }
    await tx.alpDisposicion.update({ where: { id }, data: {
      estado: 'completada', observacionAlmacen: nota, cantidadEjecutada: ejecutada, ejecutadaPorId: usuario.id, ejecutadaPor: usuario.nombre, ejecutadaEn: new Date(),
    } });
    await c.auditar(tx, usuario, 'disposicion_cumplida', `Registró cumplimiento de disposición #${id} para ${d.lote.producto.codigo} · ${d.lote.producto.nombre}.`);
  }, c.OPCIONES_TX);
}

module.exports = { DISPOSICIONES, listar, disponer, cumplir };
