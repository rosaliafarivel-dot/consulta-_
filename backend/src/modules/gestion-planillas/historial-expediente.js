const prisma = require('../../config/prisma-client');
const { TIPOS, NOMBRES, estadoDocumental, documentoConDatos, falla } = require('./reglas');

const operaciones = {
  PRESENTACION_PORTAL: ['informativo', 'Se presentó la declaración en el Portal del Empleador.'],
  CONFORMIDAD_PORTAL: ['informativo', 'El empleador registró su conformidad con los períodos declarados.'],
  RECEPCION_PORTAL: ['informativo', 'Se recibió la declaración del Portal del Empleador.'],
  RECEPCION_LEGADO: ['general', 'Se incorporó la declaración al sistema.'],
  RECTIFICACION_PORTAL: ['informativo', 'Se inició una rectificación desde el Portal del Empleador.'],
  CASO_EXCEPCIONAL: ['excepcional', 'Se registró el caso excepcional.'],
  CASO_EXCEPCIONAL_DESACTIVADO: ['excepcional', 'Se volvió al flujo ordinario.'],
  OPERACION_INICIADA: ['informativo', 'Se inició la revisión de los periodos seleccionados.'],
  OPERACION_AJUSTADA: ['general', 'Se ajustaron los periodos de la revisión.'],
  PAGO_OPERACION_AGREGAR: ['informativo', 'Se agregó un comprobante de pago.'],
  PAGO_OPERACION_BORRADOR: ['general', 'Se guardó un comprobante pendiente de revisión.'],
  PAGO_OPERACION_ACEPTAR: ['aceptado', 'Se aceptó un comprobante de pago.'],
  PAGO_OPERACION_RECHAZAR: ['rechazado', 'Se rechazó un comprobante de pago.'],
  PAGO_OPERACION_RETIRAR: ['general', 'Se retiró un comprobante de pago.'],
  PAGO_OPERACION_ADJUNTAR: ['informativo', 'Se adjuntó evidencia a un comprobante de pago.'],
  OPERACION_APROBADA: ['aceptado', 'Se regularizaron los periodos y se emitió un recibo único.'],
  CIERRE_OPERACION_OBSERVADA: ['general', 'Se observó la revisión de los períodos seleccionados.'],
  CIERRE_OPERACION_RECHAZADA: ['rechazado', 'Se rechazó la revisión de los periodos seleccionados.'],
};
const estados = { ACEPTADO: 'Aceptado', RECHAZADO: 'Rechazado', EN_REVISION: 'En revisión' };
const POR_PAGINA = 12;

function entrada({ fecha, funcionario = null }, tipo, titulo, documento = null, detalle = null, estadoAnterior = null) {
  return { fecha, funcionario: funcionario || null, tipo, titulo, documento, detalle, estadoAnterior };
}

function detalleTexto(etiqueta, texto) {
  return texto?.trim() ? { etiqueta, texto: texto.trim() } : null;
}

function mismoResultado(anterior, actual) {
  return anterior && ['presentado', 'verificado', 'inconsistencia', 'faltante', 'archivoId', 'observaciones'].every(campo => anterior[campo] === actual[campo]) &&
    ['comprobante', 'fechaPago', 'monto'].every(campo => anterior.pago?.[campo] === actual.pago?.[campo]);
}

function historialDocumental(verificaciones) {
  const vigentes = new Map(TIPOS.map(tipo => [tipo, new Map()]));
  const entradas = [];
  for (const v of verificaciones) {
    const documentos = vigentes.get(v.tipo);
    const instancia = v.instancia || 'principal';
    const adicional = instancia !== 'principal';
    const anterior = documentos.get(instancia);
    if (v.retirado && (!adicional || !anterior)) continue;
    let nombre = NOMBRES[TIPOS.indexOf(v.tipo)];
    const estado = estadoDocumental(v);
    const previo = estadoDocumental(anterior);
    if (!v.retirado) documentos.set(instancia, v);
    if (adicional) {
      const adicionales = [...documentos.keys()].filter(clave => clave !== 'principal');
      nombre += ` N.º ${adicionales.indexOf(instancia) + 2}`;
    }
    if (v.retirado) {
      documentos.delete(instancia);
      entradas.push(entrada(v, 'general', 'Se retiró un documento adicional.', nombre));
    } else if (adicional && !anterior && !documentoConDatos(v)) {
      entradas.push(entrada(v, 'informativo', 'Se agregó un documento adicional.', nombre));
    } else if (!mismoResultado(anterior, v)) {
      const detalle = detalleTexto(estado === 'RECHAZADO' ? 'Motivo' : 'Observación', v.observaciones);
      const cambiado = previo !== 'EN_REVISION' && previo !== estado ? estados[previo] : null;
      if (estado === 'ACEPTADO') entradas.push(entrada(v, 'aceptado', previo === estado ? 'Se actualizó la aceptación del documento.' : 'Se aceptó el documento.',
        nombre, detalle, cambiado));
      else if (estado === 'RECHAZADO') entradas.push(entrada(v, 'rechazado', previo === estado ? 'Se actualizó el rechazo del documento.' : 'Se rechazó el documento.',
        nombre, detalle, cambiado));
      else if (previo !== 'EN_REVISION' || v.presentado || detalle || v.archivoId) {
        entradas.push(entrada(v, 'excepcional', 'El documento quedó en revisión.', nombre, detalle, cambiado));
      }
    }
  }
  return entradas.reverse();
}

function historialOperativo(eventos, funcionarios) {
  let excepcional = false;
  let justificacion = null;
  const entradas = [];
  for (const e of eventos) {
    const [tipo, descripcion] = operaciones[e.operacion];
    const autor = { fecha: e.fecha, funcionario: funcionarios.get(e.usuarioId) };
    if (e.operacion === 'CASO_EXCEPCIONAL') {
      const texto = e.resultado === 'Activado sin explicación registrada' ? null : e.resultado.trim();
      if (excepcional && justificacion === texto) continue;
      const titulo = excepcional ? (justificacion ? 'Se actualizó la justificación del caso excepcional.' : 'Se guardó la justificación del caso excepcional.') : descripcion;
      entradas.push(entrada(autor, tipo, titulo, null, detalleTexto('Justificación', texto)));
      excepcional = true;
      justificacion = texto;
    } else if (e.operacion === 'CASO_EXCEPCIONAL_DESACTIVADO') {
      entradas.push(entrada(autor, tipo, descripcion));
      excepcional = false;
      justificacion = null;
    } else {
      let detalle = null;
      if (e.operacion.startsWith('OPERACION_') || e.operacion === 'PAGO_OPERACION_RECHAZAR') {
        const datos = JSON.parse(e.resultado);
        if (Array.isArray(datos.periodos) && datos.periodos.length) detalle = detalleTexto('Periodos', datos.periodos.join(', '));
        if (e.operacion === 'OPERACION_APROBADA') detalle = detalleTexto('Importe verificado', `Bs ${datos.total}`);
        if (e.operacion === 'PAGO_OPERACION_RECHAZAR') detalle = detalleTexto('Motivo', datos.comprobante?.motivo);
      }
      entradas.push(entrada(autor, tipo, descripcion, null, detalle));
    }
  }
  return entradas.reverse();
}

async function consultar(id, pagina) {
  const [d] = await prisma.$transaction([prisma.declaracionGestion.findUnique({ where: { id }, select: {
    estado: true, excepcional: true, revision: true,
    decision: { select: { tipo: true, motivo: true, fecha: true, funcionario: true } },
    verificaciones: { where: { tipo: { in: TIPOS } }, orderBy: [{ secuencia: 'asc' }, { fecha: 'asc' }, { id: 'asc' }], select: {
      tipo: true, instancia: true, fecha: true, funcionario: true, retirado: true, presentado: true, verificado: true,
      inconsistencia: true, faltante: true, observaciones: true, archivoId: true, pago: true,
    } },
    eventos: { where: { operacion: { in: Object.keys(operaciones) } }, orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
      select: { fecha: true, usuarioId: true, operacion: true, resultado: true } },
  } })], { isolationLevel: 'RepeatableRead' });
  if (!d) falla('Declaración no encontrada.', 404);
  const ids = [...new Set(d.eventos.map(e => e.usuarioId).filter(id => id !== null))];
  const usuarios = ids.length ? await prisma.usuario.findMany({ where: { id: { in: ids } }, select: { id: true, nombre: true, apellido: true } }) : [];
  const funcionarios = new Map(usuarios.map(u => [u.id, `${u.nombre} ${u.apellido}`.trim()]));
  const entradas = [...historialDocumental(d.verificaciones), ...historialOperativo(d.eventos, funcionarios)];
  if (d.decision?.tipo === 'OBSERVADA') {
    entradas.unshift(entrada(d.decision, 'general', 'Se observó la declaración.', null, detalleTexto('Motivo', d.decision.motivo)));
  } else if (['APROBADA', 'RECHAZADA'].includes(d.decision?.tipo)) {
    const rechazada = d.decision.tipo === 'RECHAZADA';
    entradas.unshift(entrada(d.decision, rechazada ? 'rechazado' : 'aceptado', rechazada ? 'Se rechazó la declaración.' : 'Se aprobó la declaración.',
      null, detalleTexto('Motivo', rechazada ? d.decision.motivo : null)));
  }
  entradas.sort((a, b) => b.fecha - a.fecha);
  const paginas = Math.max(1, Math.ceil(entradas.length / POR_PAGINA));
  const actual = Math.min(paginas, Math.max(1, Number(pagina) || 1));
  return { estado: d.estado, excepcional: d.excepcional, revision: d.revision, pagina: actual, paginas,
    entradas: entradas.slice((actual - 1) * POR_PAGINA, actual * POR_PAGINA) };
}

module.exports = { consultar };
