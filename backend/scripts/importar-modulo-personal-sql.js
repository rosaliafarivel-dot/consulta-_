/*
 * Importador del respaldo MySQL del antiguo módulo de Personal.
 *
 * Uso:
 *   node scripts/importar-modulo-personal-sql.js "C:\ruta\modulo_personal.sql"
 *
 * Es idempotente: un empleado se relaciona por pem_id_origen y, si aún no
 * existe, por CI; los demás registros se buscan por su clave de negocio.
 * Los archivos físicos no se importan porque el SQL sólo contiene sus rutas.
 */
const fs = require('node:fs');
const path = require('node:path');
const prisma = require('../src/config/prisma-client');

const archivo = process.argv[2];
if (!archivo) throw new Error('Indique la ruta del archivo SQL de Personal.');
if (!fs.existsSync(archivo)) throw new Error(`No existe el archivo: ${archivo}`);

const sql = fs.readFileSync(archivo, 'utf8');
const resumen = Object.create(null);
const contar = (nombre, cantidad = 1) => { resumen[nombre] = (resumen[nombre] || 0) + cantidad; };
const fecha = (valor) => valor ? new Date(`${String(valor).slice(0, 10)}T00:00:00.000Z`) : null;
const texto = (valor) => valor == null ? null : String(valor).trim() || null;
const bool = (valor) => Number(valor) === 1 || valor === true;
const codigo = (prefijo, valor) => `${prefijo}-${String(valor).replace(/[^A-Z0-9]+/gi, '_').toUpperCase()}`.slice(0, 48);

function valores(fragmento) {
  const filas = [];
  let fila = null; let campo = ''; let comilla = false; let escape = false;
  for (let i = 0; i < fragmento.length; i += 1) {
    const c = fragmento[i];
    if (comilla) {
      campo += c;
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === "'") comilla = false;
      continue;
    }
    if (c === "'") { comilla = true; campo += c; continue; }
    if (c === '(' && !fila) { fila = []; campo = ''; continue; }
    if (!fila) continue;
    if (c === ',') { fila.push(campo.trim()); campo = ''; continue; }
    if (c === ')') { fila.push(campo.trim()); filas.push(fila); fila = null; campo = ''; continue; }
    campo += c;
  }
  return filas;
}

function convertir(valor) {
  if (/^NULL$/i.test(valor)) return null;
  if (valor.startsWith("'") && valor.endsWith("'")) {
    return valor.slice(1, -1).replace(/\\0/g, '\0').replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\'/g, "'").replace(/\\\\/g, '\\');
  }
  if (/^-?\d+(\.\d+)?$/.test(valor)) return Number(valor);
  return valor;
}

function tabla(nombre) {
  const patron = new RegExp(`INSERT INTO\\s+\\\`${nombre}\\\`\\s*\\(([^)]*)\\)\\s*VALUES\\s*([\\s\\S]*?);`, 'gi');
  const registros = [];
  for (const coincidencia of sql.matchAll(patron)) {
    const columnas = [...coincidencia[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]);
    for (const fila of valores(coincidencia[2])) {
      const registro = {};
      columnas.forEach((columna, indice) => { registro[columna] = convertir(fila[indice] ?? 'NULL'); });
      registros.push(registro);
    }
  }
  return registros;
}

async function catalogos(registros, modelo, prefijo, datos) {
  const mapa = new Map();
  for (const registro of registros) {
    const nombre = texto(datos.nombre(registro));
    if (!nombre) continue;
    const cod = texto(datos.codigo?.(registro)) || codigo(prefijo, registro.id || nombre);
    let destino = await modelo.findUnique({ where: { codigo: cod } });
    if (!destino) destino = await modelo.create({ data: { codigo: cod, nombre, ...datos.extra(registro) } });
    else destino = await modelo.update({ where: { id: destino.id }, data: { nombre, ...datos.extra(registro) } });
    mapa.set(Number(registro.id), destino.id);
    contar(`catálogo ${prefijo}`);
  }
  return mapa;
}

async function main() {
  const fuentes = {
    regionales: tabla('regionales'), tiposContrato: tabla('tipos_contrato'), tiposPermiso: tabla('tipos_permiso'),
    empleados: tabla('empleados'), contratos: tabla('contratos'), saldos: tabla('saldos_vacaciones'),
    vacaciones: tabla('vacaciones'), cit: tabla('bajas_medicas'), expedientes: tabla('expedientes_contratacion'),
    adendas: tabla('adendas_consultoria'), informes: tabla('informes_consultoria'), declaraciones: tabla('bienes_rentas_cumpleanos'),
    feriados: tabla('feriados'),
  };

  const regionales = await catalogos(fuentes.regionales, prisma.rrhhRegional, 'REG', {
    nombre: (r) => r.nombre, codigo: (r) => r.codigo,
    extra: (r) => ({ activo: bool(r.activo) }),
  });
  const tiposContrato = await catalogos(fuentes.tiposContrato, prisma.rrhhTipoContrato, 'TIPO_CONTRATO', {
    nombre: (r) => r.nombre || r.descripcion, codigo: (r) => r.nombre || r.descripcion,
    extra: (r) => ({ duracionMeses: r.duracion_meses == null ? null : Number(r.duracion_meses), activo: true }),
  });
  const tiposPermiso = await catalogos(fuentes.tiposPermiso, prisma.rrhhTipoPermiso, 'TIPO_PERMISO', {
    nombre: (r) => r.nombre, codigo: (r) => r.nombre,
    extra: (r) => ({ conGoceHaberes: bool(r.con_goce_haberes), descuentaVacacion: bool(r.descuenta_vacacion), diasMaximos: r.dias_maximos == null ? null : Number(r.dias_maximos), activo: true }),
  });

  const empleados = new Map();
  for (const origen of fuentes.empleados) {
    const ci = texto(origen.ci) || `SIN-CI-${origen.id}`;
    const datos = {
      codigo: `RRHH-${String(origen.id).padStart(4, '0')}`, nombres: texto(origen.nombre) || 'SIN NOMBRE', apellidos: texto(origen.apellido) || 'SIN APELLIDO', ci,
      cargo: texto(origen.cargo) || 'SIN CARGO', servicio: texto(origen.unidad_organizacional) || 'SIN UNIDAD', monto: origen.monto == null ? null : Number(origen.monto),
      fechaNacimiento: fecha(origen.fecha_nacimiento), fechaIngreso: fecha(origen.fecha_ingreso) || new Date('2026-01-01T00:00:00.000Z'), direccion: texto(origen.direccion), telefono: texto(origen.telefono), localizacion: texto(origen.localizacion),
      regionalId: regionales.get(Number(origen.id_regional)) || null, tipoContratoId: tiposContrato.get(Number(origen.id_tipo_contrato)) || null,
      modalidad: ({ 1: 'ITEM', 2: 'EVENTUAL', 3: 'CONSULTORIA' })[Number(origen.modalidad_id)] || null, numeroContrato: texto(origen.n_contrato), numeroItem: texto(origen.n_item), estado: bool(origen.activo) ? 'activo' : 'inactivo', idOrigen: Number(origen.id),
    };
    let destino = await prisma.personalEmpleado.findUnique({ where: { idOrigen: Number(origen.id) } });
    if (!destino) destino = await prisma.personalEmpleado.findFirst({ where: { ci } });
    if (destino) destino = await prisma.personalEmpleado.update({ where: { id: destino.id }, data: datos });
    else destino = await prisma.personalEmpleado.create({ data: datos });
    empleados.set(Number(origen.id), destino.id); contar('empleados');
  }

  for (const origen of fuentes.contratos) {
    const empleadoId = empleados.get(Number(origen.id_empleado)); if (!empleadoId) continue;
    const numero = texto(origen.n_contrato);
    const existe = await prisma.contratoPersonal.findFirst({ where: { empleadoId, numero: numero || undefined, fechaInicio: fecha(origen.fecha_inicio) || undefined } });
    if (!existe) await prisma.contratoPersonal.create({ data: { empleadoId, tipo: ({ 1: 'ITEM', 2: 'EVENTUAL', 3: 'CONSULTORIA' })[Number(origen.id_tipo_contrato)] || 'CONTRATO', numero, fechaInicio: fecha(origen.fecha_inicio), fechaFin: fecha(origen.fecha_fin), salario: origen.monto == null ? null : Number(origen.monto), estado: String(origen.estado_firma || 'PENDIENTE').toLowerCase() === 'anulado' ? 'anulado' : 'vigente', observaciones: texto(origen.cargo) } });
    contar('contratos');
  }

  for (const origen of fuentes.saldos) {
    const empleadoId = empleados.get(Number(origen.id_empleado)); if (!empleadoId) continue;
    await prisma.saldoVacacionPersonal.upsert({ where: { empleadoId_anio: { empleadoId, anio: Number(origen.año) } }, create: { empleadoId, anio: Number(origen.año), diasAsignados: Math.round(Number(origen.dias_asignados)), diasUsados: Math.round(Number(origen.dias_usados)) }, update: { diasAsignados: Math.round(Number(origen.dias_asignados)), diasUsados: Math.round(Number(origen.dias_usados)) } }); contar('saldos de vacación');
  }

  for (const origen of fuentes.vacaciones) {
    const empleadoId = empleados.get(Number(origen.id_empleado)); if (!empleadoId) continue;
    const inicio = fecha(origen.fecha_inicio); const fin = fecha(origen.fecha_fin);
    const existe = await prisma.solicitudVacacionPersonal.findFirst({ where: { empleadoId, fechaInicio: inicio, fechaFin: fin, diasSolicitados: Math.round(Number(origen.dias_solicitados)) } });
    if (!existe) await prisma.solicitudVacacionPersonal.create({ data: { empleadoId, fechaInicio: inicio, fechaFin: fin, diasSolicitados: Math.round(Number(origen.dias_solicitados)), estado: String(origen.estado || 'pendiente').toLowerCase(), motivo: texto(origen.motivo) || texto(origen.motivo_detalle) } });
    contar('vacaciones');
  }

  for (const origen of fuentes.cit) {
    const empleadoId = empleados.get(Number(origen.empleado_id)); if (!empleadoId) continue;
    const numero = texto(origen.nro_certificado) || `CIT-MIG-${origen.id}`;
    await prisma.rrhhCertificadoCit.upsert({ where: { numero }, create: { empleadoId, numero, fechaInicio: fecha(origen.fecha_inicio), fechaFin: fecha(origen.fecha_fin), dias: Number(origen.dias_reposo || 1), diagnostico: texto(origen.diagnostico), contingencia: texto(origen.tipo_registro), centroMedico: texto(origen.centro_medico), recepcionFisica: bool(origen.recibido_fisico) ? 'RECIBIDO' : 'PENDIENTE', estado: String(origen.estado || 'REGISTRADA').toUpperCase(), observacion: texto(origen.observaciones) }, update: {} }); contar('certificados CIT');
  }

  for (const origen of fuentes.expedientes) {
    const empleadoId = empleados.get(Number(origen.id_empleado)) || null;
    const codigoExpediente = texto(origen.codigo_convocatoria) || `EXP-MIG-${origen.id}`;
    const requisitos = Object.fromEntries(Object.entries(origen).filter(([k]) => k.startsWith('chk_')).map(([k, v]) => [k.slice(4), bool(v)]));
    await prisma.rrhhExpediente.upsert({ where: { codigo: codigoExpediente }, create: { empleadoId, codigo: codigoExpediente, modalidad: 'ITEM', estado: String(origen.estado_expediente || 'BORRADOR').toUpperCase(), etapa: 'RECEPCION', observacion: texto(origen.observaciones), requisitos }, update: { empleadoId, estado: String(origen.estado_expediente || 'BORRADOR').toUpperCase(), observacion: texto(origen.observaciones), requisitos } }); contar('expedientes');
  }

  for (const origen of fuentes.adendas) {
    const empleadoId = empleados.get(Number(origen.empleado_id)); if (!empleadoId) continue;
    const numero = texto(origen.nro_adenda) || `AD-MIG-${origen.id}`;
    await prisma.rrhhAdendaConsultoria.upsert({ where: { numero }, create: { empleadoId, numero, fechaInicio: fecha(origen.fecha_inicio_ampliada), fechaFin: fecha(origen.fecha_fin_ampliada), montoAjustado: origen.monto_ajustado == null ? null : Number(origen.monto_ajustado), estado: String(origen.estado || 'VIGENTE').toUpperCase(), observacion: texto(origen.objeto_adenda) }, update: {} }); contar('adendas');
  }

  for (const origen of fuentes.informes) {
    const empleadoId = empleados.get(Number(origen.id_empleado)); if (!empleadoId) continue;
    const periodo = new Date(`${origen.gestion}-${String(origen.mes).padStart(2, '0')}-01T00:00:00.000Z`);
    const documentos = ['pdf_solicitud_pago', 'pdf_acta_conformidad', 'pdf_informe', 'pdf_gestora', 'pdf_formulario_610', 'pdf_copia_informe'].map((campo) => texto(origen[campo])).filter(Boolean);
    await prisma.rrhhInformeConsultoria.upsert({ where: { empleadoId_periodo: { empleadoId, periodo } }, create: { empleadoId, periodo, honorarios: origen.monto_honorarios == null ? null : Number(origen.monto_honorarios), estado: String(origen.estado || 'PENDIENTE_REVISION').toUpperCase().replace(/\s+/g, '_'), documentos, observacion: texto(origen.observaciones_rrhh) }, update: { honorarios: origen.monto_honorarios == null ? null : Number(origen.monto_honorarios), estado: String(origen.estado || 'PENDIENTE_REVISION').toUpperCase().replace(/\s+/g, '_'), documentos, observacion: texto(origen.observaciones_rrhh) } }); contar('informes de consultoría');
  }

  for (const origen of fuentes.declaraciones) {
    const empleadoId = empleados.get(Number(origen.empleado_id)); if (!empleadoId) continue;
    const presentado = bool(origen.recibido_fisico) || Boolean(origen.fecha_entrega) || Boolean(origen.archivo_digital);
    await prisma.rrhhDeclaracionJurada.upsert({ where: { empleadoId_gestion: { empleadoId, gestion: Number(origen.gestion) } }, create: { empleadoId, gestion: Number(origen.gestion), fechaLimite: fecha(origen.fecha_proxima_entrega), fechaEntrega: fecha(origen.fecha_entrega), regimen: texto(origen.tipo_personal) || 'ADMINISTRATIVO', estado: presentado ? 'PRESENTADO' : 'PENDIENTE', observacion: texto(origen.observaciones) }, update: { fechaLimite: fecha(origen.fecha_proxima_entrega), fechaEntrega: fecha(origen.fecha_entrega), regimen: texto(origen.tipo_personal) || 'ADMINISTRATIVO', estado: presentado ? 'PRESENTADO' : 'PENDIENTE', observacion: texto(origen.observaciones) } }); contar('declaraciones juradas');
  }

  for (const origen of fuentes.feriados) {
    const regionalFuente = fuentes.regionales.find((r) => String(r.nombre || '').toUpperCase() === String(origen.regional || '').toUpperCase());
    const regionalId = regionalFuente ? regionales.get(Number(regionalFuente.id)) : null;
    const existe = await prisma.rrhhFeriado.findFirst({ where: { fecha: fecha(origen.fecha), regionalId } });
    if (!existe) await prisma.rrhhFeriado.create({ data: { fecha: fecha(origen.fecha), descripcion: texto(origen.descripcion) || 'Feriado', tipo: texto(origen.tipo) || 'nacional', regionalId, activo: true } });
    contar('feriados');
  }
  console.log('Importación terminada:', resumen);
}

main().catch((error) => { console.error('Importación cancelada:', error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
