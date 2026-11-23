/** Plan offline, sin acceso a PostgreSQL y sin elegir ganadores. */
const fs = require('fs');
const crypto = require('crypto');
const LOGS = new Set(['AuditoriaAfiliacion', 'EventoTrazabilidad', 'RrhhAuditoria']);

function validar(informe) {
  if (informe?.formato !== 1 || !Array.isArray(informe.modelos) || !Array.isArray(informe.sedes)) {
    throw new Error('Formato de diagnóstico incompatible.');
  }
  if (new Set(informe.modelos.map(m => m.modelo)).size !== informe.modelos.length) throw new Error('Modelos repetidos.');
  for (const m of informe.modelos) {
    if (m.estado !== 'revisado') throw new Error('Hay modelos incompletos: ' + m.modelo);
    const h = m.huellas || [];
    if (new Set(h.map(f => f.clave)).size !== h.length) throw new Error('Claves repetidas: ' + m.modelo);
    if (!m.compartidoEnAplicacion && h.some(f => !f.contenidoSinSede)) {
      throw new Error('Actualizar diagnóstico: faltan huellas sin sede en ' + m.modelo);
    }
  }
}

function generarPlan(principal, hospital) {
  validar(principal); validar(hospital);
  const sedes = principal.sedes.filter(s => s.estado === 'activo').map(s => {
    const candidatas = hospital.sedes.filter(t => t.nombre === s.nombre && t.departamento === s.departamento);
    if (candidatas.length !== 1 || candidatas[0].id !== s.id) throw new Error('Sedes sin alinear: ' + s.nombre);
    return { id: s.id, nombre: s.nombre };
  });
  const modelosA = new Map(principal.modelos.map(m => [m.modelo, m]));
  const modelosB = new Map(hospital.modelos.map(m => [m.modelo, m]));
  const resumen = { iguales: 0, soloSede: 0, otrosCambios: 0, soloPrincipal: 0, soloHospital: 0, catalogosPendientes: 0 };
  const tablas = [...new Set([...modelosA.keys(), ...modelosB.keys()])].sort().map(modelo => {
    const a = modelosA.get(modelo), b = modelosB.get(modelo);
    if (!a || !b) throw new Error('Modelo ausente en un extremo: ' + modelo);
    if (a.tabla !== b.tabla || JSON.stringify(a.pk) !== JSON.stringify(b.pk)) throw new Error('Identidad estructural diferente: ' + modelo);
    if (a.compartidoEnAplicacion || b.compartidoEnAplicacion) {
      resumen.catalogosPendientes++;
      return { modelo, tabla: a.tabla, estado: 'revisar_catalogo_y_referencias', totalPrincipal: a.total, totalHospital: b.total,
        advertencia: 'Los conteos no demuestran identidad de catálogos. Estados activos y configuración son locales.' };
    }
    const clavesA = new Map((a.huellas || []).map(h => [h.clave, h]));
    const clavesB = new Map((b.huellas || []).map(h => [h.clave, h]));
    const grupos = { iguales: [], soloSede: [], otrosCambios: [], soloPrincipal: [], soloHospital: [] };
    for (const [clave, h] of clavesA) {
      const otra = clavesB.get(clave);
      if (!otra) grupos.soloPrincipal.push(clave);
      else if (h.contenido === otra.contenido) grupos.iguales.push(clave);
      else if (h.contenidoSinSede === otra.contenidoSinSede) grupos.soloSede.push(clave);
      else grupos.otrosCambios.push(clave);
    }
    for (const clave of clavesB.keys()) if (!clavesA.has(clave)) grupos.soloHospital.push(clave);
    const conteos = Object.fromEntries(Object.entries(grupos).map(([k, v]) => { resumen[k] += v.length; return [k, v.length]; }));
    const diferente = conteos.soloSede + conteos.otrosCambios + conteos.soloPrincipal + conteos.soloHospital > 0;
    return { modelo, tabla: a.tabla,
      estado: LOGS.has(modelo) ? 'conservar_auditoria_por_origen' : diferente ? 'conciliar_identidad_contenido_y_referencias' : 'coincide_en_instantaneas',
      conteos, claves: grupos, aplicacionAutomatica: false };
  });
  return {
    formato: 1, etapa: 'conciliacion_inicial', autorizaAplicacion: false, sincronizacionActiva: false,
    hospitalContieneDatosReales: true,
    origenes: { principal: { base: principal.servidor?.base, equipo: principal.equipoEjecutor, fecha: principal.generadoEn },
      hospital: { base: hospital.servidor?.base, equipo: hospital.equipoEjecutor, fecha: hospital.generadoEn } },
    sedesAlineadas: sedes, resumen, tablas,
    limites: [
      'Este plan no contiene SQL ejecutable ni decide qué servidor tiene el dato correcto.',
      'Las claves son huellas de PK; no son documentos ni IDs utilizables para ejecutar UPDATE.',
      'Una clave exclusiva puede ser la misma persona o empleado con otro ID. No insertar sin reconciliar identidad.',
      'Otros cambios incluyen fechas, referencias y valores distintos; no demuestran por sí solos una edición clínica.',
      'Filas iguales requieren además validar la identidad de sus catálogos y referencias.',
      'La copia preparada no incluye altas de Mercury posteriores a su instantánea; el corte final necesita otra captura.',
      'Preservar datos reales de Mercury, auditoría, adjuntos y cambios concurrentes. No reemplazar su base.'
    ],
  };
}

function main(args = process.argv.slice(2)) {
  if (args.length !== 3) throw new Error('Uso: node scripts/planificar-conciliacion-sincronizacion.js principal.json hospital.json plan_nuevo.json');
  const bytes = args.slice(0,2).map(ruta => fs.readFileSync(ruta));
  const plan = generarPlan(...bytes.map(b => JSON.parse(b.toString('utf8'))));
  plan.sha256Entradas = bytes.map(b => crypto.createHash('sha256').update(b).digest('hex'));
  fs.writeFileSync(args[2], JSON.stringify(plan, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ resumen: plan.resumen, sedesAlineadas: plan.sedesAlineadas.length, autorizaAplicacion: false }, null, 2));
}
if (require.main === module) {
  try { main(); } catch (e) { console.error(e.code === 'EEXIST' ? 'El plan destino ya existe; elegir otro nombre.' : e.message); process.exitCode = 1; }
}
module.exports = { generarPlan };
