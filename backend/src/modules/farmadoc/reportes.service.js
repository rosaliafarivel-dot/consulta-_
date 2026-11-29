const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const {
  ESTADOS, MESES_ES, nombreMesCapitalizado,
  normalizarPeriodo, yaPasoElCierre, clasificarEstadoSucursal,
} = require('./farmadoc.util');

const idOpcional = (v) => {
  const n = Number(v);
  return v !== undefined && v !== null && v !== '' && Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * HU5.1 / HU5.4: estado de envío por sucursal y departamento para un período.
 * Lee de los movimientos mensuales reales (una sola fuente de verdad).
 */
async function dashboard(query = {}, hoy = new Date()) {
  const { mes, anio } = normalizarPeriodo(query, hoy);
  const departamentoId = idOpcional(query.departamentoId);
  const sucursalId = idOpcional(query.sucursalId);
  const paso = yaPasoElCierre(mes, anio, hoy);

  const [departamentos, sucursales, movimientos] = await Promise.all([
    prisma.farmadocDepartamento.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
    prisma.farmadocSucursal.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
    prisma.farmadocMovimiento.findMany({ where: { mes, anio }, select: { sucursalId: true, estado: true } }),
  ]);
  const estadoPorSucursal = new Map(movimientos.map((m) => [m.sucursalId, m.estado]));

  const resumen = new Map(departamentos.filter(d => sucursales.some(s => s.departamentoId === d.id)).map((d) => [d.id, {
    fdd_id: d.id, fdd_nombre: d.nombre, enviado: 0, pendiente: 0, atrasado: 0, sucursales: [],
  }]));

  for (const s of sucursales) {
    const depto = resumen.get(s.departamentoId);
    if (!depto) continue; // sucursal de un departamento inactivo
    const estado = clasificarEstadoSucursal(estadoPorSucursal.get(s.id) ?? null, paso);
    depto[estado] += 1;
    depto.sucursales.push({ fds_id: s.id, fds_nombre: s.nombre, fds_departamento_id: s.departamentoId, estado });
  }

  const listaDepartamentos = [...resumen.values()];
  const totales = { enviado: 0, pendiente: 0, atrasado: 0 };
  for (const d of listaDepartamentos) {
    totales.enviado += d.enviado;
    totales.pendiente += d.pendiente;
    totales.atrasado += d.atrasado;
  }

  const detalleDepartamento = { enviado: 0, pendiente: 0, atrasado: 0 };
  if (departamentoId && resumen.has(departamentoId)) {
    for (const s of resumen.get(departamentoId).sucursales) detalleDepartamento[s.estado] += 1;
  }

  const filtradas = listaDepartamentos
    .filter((d) => !departamentoId || d.fdd_id === departamentoId)
    .flatMap((d) => d.sucursales.map((s) => ({ ...s, fdd_nombre: d.fdd_nombre })))
    .filter((s) => !sucursalId || s.fds_id === sucursalId);

  return {
    mes, anio,
    mes_nombre: nombreMesCapitalizado(mes),
    ya_paso_el_cierre: paso,
    totales,
    departamentos: listaDepartamentos,
    detalle_departamento: detalleDepartamento,
    sucursales: filtradas,
  };
}

const csv = (valor) => {
  const t = valor === null || valor === undefined ? '' : String(valor);
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

const formatoFecha = (d) => {
  if (!d) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

/** HU5.2: CSV con BOM UTF-8 (Excel muestra bien las tildes) de los movimientos VALIDADOS del período. */
async function exportarCsv(query = {}, hoy = new Date()) {
  const { mes, anio } = normalizarPeriodo(query, hoy);
  const departamentoId = idOpcional(query.departamentoId);
  const sucursalId = idOpcional(query.sucursalId);
  if (!Number.isInteger(mes)) throw new ApiError(400, 'datos_invalidos', 'Período inválido.');

  const filas = await prisma.farmadocMovimiento.findMany({
    where: {
      mes, anio, estado: ESTADOS.VALIDADO,
      ...(sucursalId ? { sucursalId } : {}),
      ...(departamentoId ? { sucursal: { departamentoId } } : {}),
    },
    include: { sucursal: { include: { departamento: true } } },
  });
  filas.sort((a, b) =>
    a.sucursal.departamento.nombre.localeCompare(b.sucursal.departamento.nombre, 'es')
    || a.sucursal.nombre.localeCompare(b.sucursal.nombre, 'es'));

  const lineas = [['Departamento', 'Sucursal', 'Período', 'Enviado el', 'Validado el']];
  for (const f of filas) {
    lineas.push([
      f.sucursal.departamento.nombre,
      f.sucursal.nombre,
      `${nombreMesCapitalizado(f.mes)} ${f.anio}`,
      formatoFecha(f.fechaEnvio),
      formatoFecha(f.validadoEn),
    ]);
  }
  const contenido = '\uFEFF' + lineas.map((l) => l.map(csv).join(',')).join('\r\n') + '\r\n';
  return { nombreArchivo: `reporte_validados_${anio}_${mes}.csv`, contenido };
}

module.exports = { dashboard, exportarCsv, MESES_ES };
