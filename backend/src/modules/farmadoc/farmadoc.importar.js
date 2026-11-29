const fs = require('fs');
const path = require('path');

const DIR_DATOS = path.resolve(__dirname, '../../../seed/data');
const IP_LEGADO_FARMADOC = 'legado-farmadoc';

const TABLAS_SECUENCIA = [
  ['usuarios', 'srs_id'],
  ['farmadoc_departamentos', 'fdd_id'],
  ['farmadoc_sucursales', 'fds_id'],
  ['farmadoc_categorias', 'fdc_id'],
  ['farmadoc_insumos', 'fdi_id'],
  ['farmadoc_movimientos', 'fdm_id'],
  ['farmadoc_movimiento_lineas', 'fdl_id'],
  ['farmadoc_notificaciones', 'fdn_id'],
];

const leer = (archivo) => JSON.parse(fs.readFileSync(path.join(DIR_DATOS, archivo), 'utf8'));
const fecha = (v) => (v ? new Date(String(v).replace(' ', 'T')) : null);

/** Roles de Integra que Farmadoc necesita (los usuarios y permisos migrados los referencian). */
function rolesNecesarios(datos) {
  const ids = new Set([...datos.usuarios.map((u) => u.srs_rol_id), ...datos.permisos.map((p) => p.fdp_rol_id)]);
  return leer('roles.json').roles.filter((r) => ids.has(r.rls_id));
}

/**
 * Comprueba, sin escribir, que la importación no pisaría a nadie: un usuario existente con el
 * mismo id pero otro login, o un login/email que ya pertenezca a otro id.
 * Devuelve la lista de conflictos (vacía = se puede importar).
 */
async function verificarConflictos(prisma, datos) {
  const conflictos = [];
  for (const u of datos.usuarios) {
    const mismoId = await prisma.usuario.findUnique({ where: { id: u.srs_id } });
    if (mismoId && mismoId.usuario !== u.srs_usuario) {
      conflictos.push(`El id ${u.srs_id} ya lo usa el usuario "${mismoId.usuario}" (Farmadoc: "${u.srs_usuario}").`);
    }
    const mismoLogin = await prisma.usuario.findFirst({ where: { OR: [{ usuario: u.srs_usuario }, { email: u.srs_email }], NOT: { id: u.srs_id } } });
    if (mismoLogin) conflictos.push(`El login/email de "${u.srs_usuario}" ya existe en otro usuario (id ${mismoLogin.id}).`);
  }
  return conflictos;
}

/**
 * Importa los datos de Farmadoc (integra/src/assets/data/farmadoc.json). Es idempotente: upsert por
 * id (catálogo, movimientos, usuarios); las notificaciones migradas y el historial de accesos legado
 * se reemplazan. Sólo toca tablas de Farmadoc, los usuarios migrados y el rol que necesitan.
 */
async function importarFarmadoc(prisma, datos = leer('farmadoc.json'), log = console.log) {
  for (const r of rolesNecesarios(datos)) {
    const campos = { nombre: r.rls_nombre, codigo: r.rls_codigo, descripcion: r.rls_descripcion, estado: r.rls_estado };
    await prisma.rol.upsert({ where: { id: r.rls_id }, update: campos, create: { id: r.rls_id, ...campos } });
  }

  for (const d of datos.departamentos) {
    const c = { nombre: d.fdd_nombre, descripcion: d.fdd_descripcion, activo: d.fdd_activo, creadoEn: fecha(d.fdd_creado_en) };
    await prisma.farmadocDepartamento.upsert({ where: { id: d.fdd_id }, update: c, create: { id: d.fdd_id, ...c } });
  }
  for (const s of datos.sucursales) {
    const c = { nombre: s.fds_nombre, direccion: s.fds_direccion, departamentoId: s.fds_departamento_id, activo: s.fds_activo, creadoEn: fecha(s.fds_creado_en) };
    await prisma.farmadocSucursal.upsert({ where: { id: s.fds_id }, update: c, create: { id: s.fds_id, ...c } });
  }
  for (const k of datos.categorias) {
    const c = { nombre: k.fdc_nombre, activo: k.fdc_activo };
    await prisma.farmadocCategoria.upsert({ where: { id: k.fdc_id }, update: c, create: { id: k.fdc_id, ...c } });
  }
  for (const i of datos.insumos) {
    const c = { nombre: i.fdi_nombre, categoriaId: i.fdi_categoria_id, unidadMedida: i.fdi_unidad_medida, stockMinimo: i.fdi_stock_minimo, activo: i.fdi_activo };
    await prisma.farmadocInsumo.upsert({ where: { id: i.fdi_id }, update: c, create: { id: i.fdi_id, ...c } });
  }
  for (const p of datos.permisos) {
    const c = { ver: p.ver, crear: p.crear, editar: p.editar, eliminar: p.eliminar };
    await prisma.farmadocPermiso.upsert({
      where: { rolId_modulo: { rolId: p.fdp_rol_id, modulo: p.fdp_modulo } },
      update: c,
      create: { rolId: p.fdp_rol_id, modulo: p.fdp_modulo, ...c },
    });
  }

  // Contraseñas ya hasheadas con bcrypt al convertir los datos (el sistema PHP guardaba varias en
  // texto plano). Quienes las tenían así quedan con debe_cambiar_password = true.
  for (const u of datos.usuarios) {
    const c = {
      nombre: u.srs_nombre, apellido: u.srs_apellido, email: u.srs_email, usuario: u.srs_usuario,
      passwordHash: u.srs_password_hash, rolId: u.srs_rol_id, estado: 'activo',
    };
    await prisma.usuario.upsert({ where: { id: u.srs_id }, update: c, create: { id: u.srs_id, ...c } });
    const p = {
      sucursalId: u.fdu_sucursal_id, legadoId: u.fdu_legado_id, cargoLegadoId: u.fdu_cargo_legado_id,
      fotoPerfil: u.fdu_foto_perfil, debeCambiarPassword: u.fdu_debe_cambiar_password,
    };
    await prisma.farmadocPerfil.upsert({ where: { usuarioId: u.srs_id }, update: p, create: { usuarioId: u.srs_id, ...p } });
  }

  for (const m of datos.movimientos) {
    const c = {
      sucursalId: m.fdm_sucursal_id, creadoPorId: m.fdm_creado_por_id, mes: m.fdm_mes, anio: m.fdm_anio, estado: m.fdm_estado,
      fechaEnvio: fecha(m.fdm_fecha_envio), comentarioRechazo: m.fdm_comentario_rechazo,
      validadoPorId: m.fdm_validado_por_id, validadoEn: fecha(m.fdm_validado_en), creadoEn: fecha(m.fdm_creado_en),
    };
    await prisma.farmadocMovimiento.upsert({ where: { id: m.fdm_id }, update: c, create: { id: m.fdm_id, ...c } });
    for (const l of m.lineas) {
      const v = { saldoAnterior: l.fdl_saldo_anterior, ingresos: l.fdl_ingresos, egresos: l.fdl_egresos, saldoActual: l.fdl_saldo_actual };
      await prisma.farmadocMovimientoLinea.upsert({
        where: { movimientoId_insumoId: { movimientoId: m.fdm_id, insumoId: l.fdl_insumo_id } },
        update: v,
        create: { movimientoId: m.fdm_id, insumoId: l.fdl_insumo_id, ...v },
      });
    }
  }

  // Las notificaciones legadas no tienen id estable: se reemplazan las migradas (tipo = null) de estos
  // usuarios. Las que generaron los jobs llevan `tipo` y no se tocan.
  await prisma.farmadocNotificacion.deleteMany({ where: { tipo: null, usuarioId: { in: datos.usuarios.map((u) => u.srs_id) } } });
  for (const n of datos.notificaciones) {
    await prisma.farmadocNotificacion.create({
      data: {
        usuarioId: n.fdn_usuario_id, mensaje: n.fdn_mensaje, urlDestino: n.fdn_url_destino, leida: n.fdn_leida,
        tipo: n.fdn_tipo ?? null, periodoMes: n.fdn_periodo_mes ?? null, periodoAnio: n.fdn_periodo_anio ?? null,
        creadoEn: fecha(n.fdn_creado_en),
      },
    });
  }

  // Bitácora de accesos del sistema anterior -> trazabilidad transversal de Integra.
  await prisma.eventoTrazabilidad.deleteMany({ where: { ip: IP_LEGADO_FARMADOC } });
  await prisma.eventoTrazabilidad.createMany({
    data: datos.auditoria.map((a) => ({
      fecha: new Date(a.fecha), hora: a.hora, usuario: a.usuario,
      tipo: a.accion.startsWith('login') || a.accion === 'logout' ? 'acceso' : 'modificacion',
      accion: a.accion + (a.entidad ? ` ${a.entidad}${a.entidad_id ? '#' + a.entidad_id : ''}` : ''),
      modulo: 'farmadoc', detalle: a.detalle ?? '', ip: IP_LEGADO_FARMADOC,
    })),
  });

  // Los ids se importaron explícitos: hay que adelantar las secuencias o el próximo INSERT choca.
  for (const [tabla, columna] of TABLAS_SECUENCIA) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('${tabla}', '${columna}'), COALESCE((SELECT MAX(${columna}) FROM ${tabla}), 1))`
    );
  }

  const resumen = {
    departamentos: datos.departamentos.length, sucursales: datos.sucursales.length, categorias: datos.categorias.length,
    insumos: datos.insumos.length, usuarios: datos.usuarios.length, movimientos: datos.movimientos.length,
    notificaciones: datos.notificaciones.length, registros_de_acceso: datos.auditoria.length,
  };
  log(`Farmadoc migrado: ${Object.entries(resumen).map(([k, v]) => `${v} ${k.replace(/_/g, ' ')}`).join(', ')}.`);
  return resumen;
}

module.exports = { importarFarmadoc, verificarConflictos, rolesNecesarios, leerDatosFarmadoc: () => leer('farmadoc.json'), IP_LEGADO_FARMADOC };
