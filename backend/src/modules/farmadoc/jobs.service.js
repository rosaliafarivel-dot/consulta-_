const prisma = require('../../config/prisma-client');
const { ESTADOS_ENVIADOS, nombreMes, periodoAnterior } = require('./farmadoc.util');
const { crearNotificacion } = require('./notificaciones.service');

const DIAS_ANTES_CIERRE = 5;

/** Sucursales activas SIN movimiento enviado/validado en el período (lee la tabla real de movimientos). */
function sucursalesSinEnvio(mes, anio) {
  return prisma.farmadocSucursal.findMany({
    where: {
      activo: true,
      movimientos: { none: { mes, anio, estado: { in: ESTADOS_ENVIADOS } } },
    },
    orderBy: { nombre: 'asc' },
  });
}

/** Usuarios activos asignados a una sucursal (antes: usuario.sede_id). */
async function encargadosDe(sucursalId) {
  const perfiles = await prisma.farmadocPerfil.findMany({
    where: { sucursalId, usuario: { estado: 'activo' } },
    select: { usuarioId: true },
  });
  return perfiles.map((p) => p.usuarioId);
}

/**
 * HU4.4 — Avisa al encargado ANTES del cierre. Sólo actúa cuando faltan
 * `diasAntesCierre` días o menos para el último día del mes en curso.
 */
async function recordatorioCierre({ hoy = new Date(), diasAntesCierre = DIAS_ANTES_CIERRE } = {}) {
  const mes = hoy.getMonth() + 1;
  const anio = hoy.getFullYear();
  const diasRestantes = new Date(anio, mes, 0).getDate() - hoy.getDate();
  const resultado = { mes, anio, diasRestantes, omitido: false, atrasadas: [], creadas: 0, sinEncargado: [] };

  if (diasRestantes > diasAntesCierre) return { ...resultado, omitido: true };

  const atrasadas = await sucursalesSinEnvio(mes, anio);
  resultado.atrasadas = atrasadas.map((s) => s.nombre);

  for (const sucursal of atrasadas) {
    const usuarios = await encargadosDe(sucursal.id);
    if (usuarios.length === 0) {
      resultado.sinEncargado.push(sucursal.nombre);
      continue;
    }
    const mensaje = `Faltan ${diasRestantes} día(s) para el cierre de ${nombreMes(mes)} y todavía no enviaste el movimiento de ${sucursal.nombre}.`;
    for (const usuarioId of usuarios) {
      const nueva = await crearNotificacion({ usuarioId, mensaje, tipo: 'recordatorio_cierre', periodoMes: mes, periodoAnio: anio, sedeId: sucursal.sedeId });
      if (nueva) resultado.creadas += 1;
    }
  }
  return resultado;
}

/**
 * HU6.2 — Avisa DESPUÉS del cierre. Revisa siempre el mes anterior (el primero que
 * con certeza ya cerró). Los directores/supervisores (roles con permiso 'editar' sobre
 * movimientos) reciben UNA notificación consolidada; los encargados, una por sucursal.
 */
async function alertaAtrasados({ hoy = new Date() } = {}) {
  const { mes, anio } = periodoAnterior(hoy.getMonth() + 1, hoy.getFullYear());
  const resultado = { mes, anio, atrasadas: [], creadas: 0, sinDirectores: false };

  const atrasadas = await sucursalesSinEnvio(mes, anio);
  resultado.atrasadas = atrasadas.map((s) => s.nombre);
  if (atrasadas.length === 0) return resultado;

  const permisos = await prisma.farmadocPermiso.findMany({
    where: { modulo: 'movimientos', editar: true },
    select: { rolId: true },
  });
  const rolIds = [...new Set(permisos.map((p) => p.rolId))];
  const directores = rolIds.length
    ? await prisma.usuario.findMany({ where: { rolId: { in: rolIds }, estado: 'activo' }, select: { id: true } })
    : [];

  if (directores.length === 0) {
    resultado.sinDirectores = true;
  } else {
    const porSede = new Map();
    for (const sucursal of atrasadas) {
      if (!porSede.has(sucursal.sedeId)) porSede.set(sucursal.sedeId, []);
      porSede.get(sucursal.sedeId).push(sucursal.nombre);
    }
    for (const [sedeId, nombres] of porSede) {
      const lista = nombres.join(', ');
      const mensaje = nombres.length === 1
        ? `La sucursal ${lista} no envió su movimiento de ${nombreMes(mes)} y ya pasó el cierre.`
        : `Estas sucursales no enviaron su movimiento de ${nombreMes(mes)} y ya pasó el cierre: ${lista}.`;
      for (const { id } of directores) {
        const nueva = await crearNotificacion({ usuarioId: id, mensaje, tipo: 'alerta_atraso_director', periodoMes: mes, periodoAnio: anio, sedeId });
        if (nueva) resultado.creadas += 1;
      }
    }
  }

  for (const sucursal of atrasadas) {
    const mensaje = `Tu movimiento de ${nombreMes(mes)} de ${sucursal.nombre} sigue sin enviarse y ya pasó el cierre.`;
    for (const usuarioId of await encargadosDe(sucursal.id)) {
      const nueva = await crearNotificacion({ usuarioId, mensaje, tipo: 'alerta_atraso_encargado', periodoMes: mes, periodoAnio: anio, sedeId: sucursal.sedeId });
      if (nueva) resultado.creadas += 1;
    }
  }
  return resultado;
}

module.exports = { recordatorioCierre, alertaAtrasados, sucursalesSinEnvio, DIAS_ANTES_CIERRE };
