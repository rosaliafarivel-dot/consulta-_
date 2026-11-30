const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const isoFecha = (valor) => {
  const f = String(valor || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || Number.isNaN(Date.parse(`${f}T00:00:00Z`))) throw new ApiError(400, 'fecha_invalida', 'Indique una fecha válida.');
  return f;
};
const dia = (f) => new Date(`${f}T00:00:00.000Z`);
const texto = (v, campo, max = 2000) => {
  const s = String(v ?? '').trim();
  if (!s || s.length > max) throw new ApiError(400, 'datos_invalidos', `${campo} es obligatorio y admite hasta ${max} caracteres.`);
  return s;
};
const normalizar = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

async function obtenerCenso(fecha) {
  const f = isoFecha(fecha || new Date().toISOString().slice(0, 10));
  const desde = dia(f);
  const hasta = new Date(desde.getTime() + 86400000);
  const [camas, uti, pacientes, cirugias, movimientos, cierres] = await Promise.all([
    prisma.cama.findMany({ orderBy: [{ servicio: 'asc' }, { piso: 'asc' }, { sala: 'asc' }, { numero: 'asc' }] }),
    prisma.camaUti.findMany({ where: { eliminado: false }, orderBy: [{ sector: 'asc' }, { numero: 'asc' }] }),
    prisma.pacienteInternado.findMany({ where: { estado: 'activa' }, orderBy: [{ servicio: 'asc' }, { cama: 'asc' }] }),
    prisma.cirugia.findMany({ where: { fecha: { gte: desde, lt: hasta }, eliminado: false, estado: { in: ['programada', 'en_proceso'] } }, orderBy: [{ hora: 'asc' }] }),
    prisma.movimientoCensoEnfermeria.findMany({ where: { fecha: { gte: desde, lt: hasta } }, orderBy: { fecha: 'desc' } }),
    prisma.cierreCensoEnfermeria.findMany({ where: { fecha: desde }, orderBy: { cerradoEn: 'desc' }, take: 20 }),
  ]);
  const porCama = new Map();
  for (const p of pacientes) {
    const k = p.camaId ? `id:${p.camaId}` : `numero:${normalizar(p.cama)}:${normalizar(p.servicio)}`;
    porCama.set(k, p);
  }
  const filas = camas.map((c) => {
    const p = porCama.get(`id:${c.id}`) || porCama.get(`numero:${normalizar(c.numero)}:${normalizar(c.servicio)}`);
    return { id: c.id, tipoCama: c.tipo, cama: c.numero, servicio: c.servicio, sala: c.sala, piso: c.piso, estado: p ? 'ocupada' : c.estado, pacienteId: p?.id ?? null, paciente: p?.nombre ?? '', ci: p?.ci ?? '', edad: p?.edad ?? null, diagnostico: p?.diagnostico ?? '', medico: p?.medico ?? '', fechaIngreso: p?.fechaIngreso?.toISOString().slice(0, 10) ?? null, esRecienNacido: p?.esRecienNacido ?? false, observacion: p?.observacionCenso ?? '' };
  });
  const filasUti = uti.map((c) => {
    return { id: c.id, camaUtiId: c.id, tipoCama: 'UTI', cama: c.numero, servicio: c.sector, sala: c.sector, piso: null, estado: c.estado, pacienteId: null, paciente: c.paciente || '', ci: c.ci || '', edad: null, diagnostico: c.diagnostico || '', medico: c.medico || '', fechaIngreso: null, esRecienNacido: c.esRecienNacido, observacion: '' };
  });
  const todos = [...filas, ...filasUti];
  const resumen = [...new Set(todos.map(x => x.servicio))].filter(Boolean).sort().map(servicio => {
    const items = todos.filter(x => normalizar(x.servicio) === normalizar(servicio));
    const mov = movimientos.filter(x => normalizar(x.servicioOrigen) === normalizar(servicio));
    return { servicio, totalCamas: items.length, pacientes: items.filter(x => x.pacienteId || x.paciente).length, recienNacidos: items.filter(x => x.esRecienNacido).length, camasDisponibles: items.filter(x => ['disponible','libre'].includes(normalizar(x.estado))).length, altaMedica: mov.filter(x => x.tipo === 'ALTA_MEDICA').length, altaSolicitada: mov.filter(x => x.tipo === 'ALTA_SOLICITADA').length, defuncion: mov.filter(x => x.tipo === 'DEFUNCION').length, transferencias: mov.filter(x => x.tipo === 'TRANSFERENCIA').length };
  });
  const procedimientos = cirugias.map(x => ({ paciente: x.paciente, ci: x.ci, procedimiento: x.procedimiento, diagnostico: x.diagnostico, hora: x.hora, quirofano: x.quirofano, estado: x.estado }));
  return { fecha: f, actualizadoEn: new Date().toISOString(), filas: todos, resumen, totalPacientes: todos.filter(x => x.pacienteId || x.paciente).length, totalRecienNacidos: todos.filter(x => x.esRecienNacido).length, camasDisponibles: todos.filter(x => ['disponible','libre'].includes(normalizar(x.estado))).length, movimientos: movimientos.map(x => ({ id: x.id, fecha: x.fecha, paciente: x.paciente, ci: x.ci, tipo: x.tipo, servicioOrigen: x.servicioOrigen, camaOrigen: x.camaOrigen, servicioDestino: x.servicioDestino, camaDestino: x.camaDestino, observacion: x.observacion })), procedimientos, cierres: cierres.map(x => ({ id: x.id, cerradoEn: x.cerradoEn, detalle: x.detalle })) };
}

async function actualizarFicha(id, body) {
  if (body.camaUtiId) {
    const cama = await prisma.camaUti.findUnique({ where: { id: Number(body.camaUtiId) } });
    if (!cama || !cama.paciente) throw new ApiError(404, 'paciente_no_encontrado', 'No hay un paciente activo en esa cama UTI.');
    return prisma.camaUti.update({ where: { id: cama.id }, data: { ...(body.esRecienNacido !== undefined ? { esRecienNacido: Boolean(body.esRecienNacido) } : {}), ...(body.diagnostico !== undefined ? { diagnostico: texto(body.diagnostico, 'Diagnóstico médico', 1000) } : {}) } });
  }
  const paciente = await prisma.pacienteInternado.findUnique({ where: { id: Number(id) } });
  if (!paciente || paciente.estado !== 'activa') throw new ApiError(404, 'paciente_no_encontrado', 'No se encontró una internación activa.');
  const data = {};
  if (body.esRecienNacido !== undefined) data.esRecienNacido = Boolean(body.esRecienNacido);
  if (body.diagnostico !== undefined) data.diagnostico = texto(body.diagnostico, 'Diagnóstico médico', 1000);
  if (body.observacion !== undefined) data.observacionCenso = String(body.observacion || '').trim().slice(0, 1000);
  const actualizado = await prisma.pacienteInternado.update({ where: { id: paciente.id }, data });
  return { id: actualizado.id, diagnostico: actualizado.diagnostico, esRecienNacido: actualizado.esRecienNacido, observacion: actualizado.observacionCenso };
}

async function registrarMovimiento(body, usuarioId) {
  const tipo = texto(body.tipo, 'Tipo de movimiento', 30).toUpperCase();
  if (!['ALTA_MEDICA','ALTA_SOLICITADA','DEFUNCION','TRANSFERENCIA'].includes(tipo)) throw new ApiError(400, 'tipo_invalido', 'Seleccione un movimiento válido.');
  if (body.camaUtiId) {
    const camaUti = await prisma.camaUti.findUnique({ where: { id: Number(body.camaUtiId) } });
    if (!camaUti || !camaUti.paciente) throw new ApiError(404, 'paciente_no_encontrado', 'No hay un paciente activo en esa cama UTI.');
    const internado = camaUti.ci ? await prisma.pacienteInternado.findFirst({ where: { ci: camaUti.ci, estado: 'activa' } }) : null;
    let destino = null;
    if (tipo === 'TRANSFERENCIA') {
      destino = await prisma.cama.findUnique({ where: { id: Number(body.camaDestinoId) } });
      if (!destino) throw new ApiError(404, 'cama_no_encontrada', 'Seleccione una cama de destino válida.');
    }
    const ahora = new Date();
    return prisma.$transaction(async (tx) => {
      let pacienteInternadoId = internado?.id ?? null;
      if (tipo === 'TRANSFERENCIA') {
        const ocupada = await tx.cama.updateMany({ where: { id: destino.id, estado: 'disponible' }, data: { estado: 'ocupada' } });
        if (!ocupada.count) throw new ApiError(409, 'cama_ocupada', 'La cama de destino ya no está disponible.');
        await tx.camaUti.update({ where: { id: camaUti.id }, data: { paciente: null, ci: null, diagnostico: null, medico: null, estado: 'disponible', diasInternado: 0, esRecienNacido: false } });
        const datosInternado = { cama: destino.numero, camaId: destino.id, servicio: destino.servicio, estado: 'activa' };
        const paciente = internado
          ? await tx.pacienteInternado.update({ where: { id: internado.id }, data: datosInternado })
          : await tx.pacienteInternado.create({ data: { nombre: camaUti.paciente, ci: camaUti.ci || '', edad: 0, cama: destino.numero, servicio: destino.servicio, medico: camaUti.medico || '', diagnostico: camaUti.diagnostico || '', fechaIngreso: ahora, diasInternado: camaUti.diasInternado, estado: 'activa', camaId: destino.id, esRecienNacido: camaUti.esRecienNacido } });
        pacienteInternadoId = paciente.id;
      } else if (tipo === 'ALTA_MEDICA' || tipo === 'DEFUNCION') {
        await tx.camaUti.update({ where: { id: camaUti.id }, data: { paciente: null, ci: null, diagnostico: null, medico: null, estado: 'disponible', diasInternado: 0, esRecienNacido: false } });
        if (internado) await tx.pacienteInternado.update({ where: { id: internado.id }, data: { estado: tipo === 'DEFUNCION' ? 'fallecido' : 'alta_medica', fechaAlta: ahora } });
      }
      return tx.movimientoCensoEnfermeria.create({ data: { fecha: ahora, pacienteId: pacienteInternadoId, paciente: camaUti.paciente, ci: camaUti.ci || '', tipo, servicioOrigen: camaUti.sector, camaOrigen: camaUti.numero, servicioDestino: destino?.servicio, camaDestino: destino?.numero, observacion: String(body.observacion || '').trim().slice(0,1000) || null, usuarioId: Number(usuarioId) } });
    });
  }
  const paciente = await prisma.pacienteInternado.findUnique({ where: { id: Number(body.pacienteId) } });
  if (!paciente || paciente.estado !== 'activa') throw new ApiError(404, 'paciente_no_encontrado', 'El paciente ya no tiene una internación activa.');
  const camaOrigen = paciente.camaId ? await prisma.cama.findUnique({ where: { id: paciente.camaId } }) : await prisma.cama.findFirst({ where: { numero: paciente.cama, servicio: paciente.servicio } });
  let destino = null;
  if (tipo === 'TRANSFERENCIA') {
    destino = await prisma.cama.findUnique({ where: { id: Number(body.camaDestinoId) } });
    if (!destino) throw new ApiError(404, 'cama_no_encontrada', 'Seleccione una cama de destino válida.');
    if (destino.id === camaOrigen?.id) throw new ApiError(400, 'misma_cama', 'La cama de destino debe ser diferente.');
  }
  const ahora = new Date();
  const resultado = await prisma.$transaction(async (tx) => {
    if (tipo === 'TRANSFERENCIA') {
      const ocupada = await tx.cama.updateMany({ where: { id: destino.id, estado: 'disponible' }, data: { estado: 'ocupada' } });
      if (!ocupada.count) throw new ApiError(409, 'cama_ocupada', 'La cama de destino ya no está disponible.');
      if (camaOrigen) await tx.cama.update({ where: { id: camaOrigen.id }, data: { estado: 'disponible' } });
      await tx.pacienteInternado.update({ where: { id: paciente.id }, data: { cama: destino.numero, camaId: destino.id, servicio: destino.servicio } });
    } else if (tipo === 'ALTA_MEDICA' || tipo === 'DEFUNCION') {
      await tx.pacienteInternado.update({ where: { id: paciente.id }, data: { estado: tipo === 'DEFUNCION' ? 'fallecido' : 'alta_medica', fechaAlta: ahora } });
      if (camaOrigen) await tx.cama.update({ where: { id: camaOrigen.id }, data: { estado: 'disponible' } });
    }
    return tx.movimientoCensoEnfermeria.create({ data: { fecha: ahora, pacienteId: paciente.id, paciente: paciente.nombre, ci: paciente.ci, tipo, servicioOrigen: paciente.servicio, camaOrigen: paciente.cama, servicioDestino: destino?.servicio, camaDestino: destino?.numero, observacion: String(body.observacion || '').trim().slice(0,1000) || null, usuarioId: Number(usuarioId) } });
  });
  return resultado;
}

async function cerrarCenso(fecha, usuarioId) {
  const f = isoFecha(fecha);
  const detalle = await obtenerCenso(f);
  // Cada supervisión queda congelada con su hora exacta, aunque haya más de un cierre en el día.
  const cierre = await prisma.cierreCensoEnfermeria.create({ data: { fecha: dia(f), usuarioId: Number(usuarioId), detalle } });
  return { id: cierre.id, fecha: f, cerradoEn: cierre.cerradoEn, detalle: cierre.detalle };
}
async function listarCierres(fecha) {
  const f = isoFecha(fecha || new Date().toISOString().slice(0, 10));
  return prisma.cierreCensoEnfermeria.findMany({ where: { fecha: dia(f) }, orderBy: { cerradoEn: 'desc' }, take: 50 });
}
module.exports = { obtenerCenso, actualizarFicha, registrarMovimiento, cerrarCenso, listarCierres };
