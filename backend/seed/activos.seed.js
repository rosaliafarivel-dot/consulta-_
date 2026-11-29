require('dotenv').config();
// Semilla del módulo de activos fijos.
//
//  • Acceso (roles, módulo, menús): sale de los mismos JSON de siempre en
//    integra/src/assets/data (roles.json, modulos.json, menus.json).
//  • Datos: salen de seed/data/activos.json, que genera
//    `node scripts/migrar-activos-mysql.js ruta/oswa_inv.sql` desde el volcado de SIACFI.
//    Ese archivo lleva CI y fechas de nacimiento: no se sube al repositorio.
//
// seed.js la llama como una etapa más. También se puede correr sola, sin tocar
// el resto de las tablas (lo normal en una base que ya tiene datos):
//
//   node seed/activos.seed.js
//
// Es idempotente: los datos se insertan sólo si faltan (`skipDuplicates`), así que
// volver a correrla no pisa lo que ya se editó desde INTEGRA.
const path = require('path');
const fs = require('fs');
const { sincronizarRolesDeMenu } = require('./menu-roles');

const DATA_DIR = path.resolve(__dirname, '../../frontend/src/assets/data');
const ARCHIVO_ACTIVOS = path.resolve(__dirname, 'data/activos.json');

const ROLES_ACTIVOS = ['encargado_activos', 'custodio_activos'];
const RUTA_MODULO = '/activos';

/** [tabla, columna id] para reiniciar las secuencias tras insertar con id explícito. */
const TABLAS_SECUENCIA = [
  ['activos_categorias', 'acg_id'],
  ['activos_zonas', 'azn_id'],
  ['activos_areas', 'aar_id'],
  ['activos_custodios', 'cus_id'],
  ['activos_fijos', 'act_id'],
  ['activos_asignaciones', 'asg_id'],
  ['activos_salidas', 'sld_id'],
];

const leerJson = (archivo) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, archivo), 'utf-8'));
const fecha = (v) => (v ? new Date(v) : null);
const fechaSola = (v) => (v ? new Date(`${String(v).slice(0, 10)}T00:00:00.000Z`) : null);

/** Roles de activos, módulo «Activos fijos» y sus menús. Sólo lo de este módulo. */
async function seedAccesoActivos(prisma) {
  const { roles } = leerJson('roles.json');
  const rolesActivos = roles.filter((r) => ROLES_ACTIVOS.includes(r.rls_codigo));
  for (const r of rolesActivos) {
    const data = { nombre: r.rls_nombre, codigo: r.rls_codigo, descripcion: r.rls_descripcion, estado: r.rls_estado };
    await prisma.rol.upsert({ where: { id: r.rls_id }, update: data, create: { id: r.rls_id, ...data } });
  }

  const { modulos } = leerJson('modulos.json');
  const modulo = modulos.find((m) => m.mdl_ruta === RUTA_MODULO);
  if (!modulo) throw new Error(`modulos.json no tiene el módulo ${RUTA_MODULO}`);
  const dataModulo = {
    nombre: modulo.mdl_nombre,
    descripcion: modulo.mdl_descripcion,
    icono: modulo.mdl_icono,
    ruta: modulo.mdl_ruta,
    orden: modulo.mdl_orden,
    color: modulo.mdl_color,
    grupo: modulo.mdl_grupo ?? null,
    activo: modulo.mdl_activo,
  };
  await prisma.modulo.upsert({ where: { id: modulo.mdl_id }, update: dataModulo, create: { id: modulo.mdl_id, ...dataModulo } });
  for (const rolId of modulo.mdl_roles) {
    await prisma.moduloRol.upsert({
      where: { moduloId_rolId: { moduloId: modulo.mdl_id, rolId } },
      update: {},
      create: { moduloId: modulo.mdl_id, rolId },
    });
  }

  const { menus } = leerJson('menus.json');
  const menusActivos = menus.filter((m) => m.mns_modulo_id === modulo.mdl_id);
  for (const m of menusActivos) {
    const data = {
      moduloId: m.mns_modulo_id,
      nombre: m.mns_nombre,
      icono: m.mns_icono,
      ruta: m.mns_ruta,
      padreId: m.mns_padre_id,
      orden: m.mns_orden,
      activo: m.mns_activo,
      grupo: m.mns_grupo ?? null,
    };
    await prisma.itemMenu.upsert({ where: { id: m.mns_id }, update: data, create: { id: m.mns_id, ...data } });
    await sincronizarRolesDeMenu(prisma, m.mns_id, m.mns_roles);
  }
  console.log(`Activos fijos: acceso migrado (${rolesActivos.length} roles, 1 módulo, ${menusActivos.length} menús)`);
}

/** Categorías, zonas, áreas, custodios, activos, asignaciones y salidas de SIACFI. */
async function seedDatosActivos(prisma) {
  if (!fs.existsSync(ARCHIVO_ACTIVOS)) {
    console.log('Activos fijos: no hay seed/data/activos.json, se omiten los datos.');
    console.log('  Genérelo con: node scripts/migrar-activos-mysql.js ruta/oswa_inv.sql');
    return;
  }
  const d = JSON.parse(fs.readFileSync(ARCHIVO_ACTIVOS, 'utf-8'));
  const insertar = async (nombre, delegado, filas) => {
    const { count } = await delegado.createMany({ data: filas, skipDuplicates: true });
    console.log(`  ${nombre}: ${count} nuevos de ${filas.length}`);
  };

  console.log(`Activos fijos: datos de ${d.generadoDesde}`);
  await insertar('categorías', prisma.activoCategoria, d.categorias);
  await insertar('zonas', prisma.activoZona, d.zonas);
  await insertar('áreas', prisma.activoArea, d.areas);
  await insertar(
    'custodios',
    prisma.activoCustodio,
    d.custodios.map((c) => ({ ...c, fechaNacimiento: fechaSola(c.fechaNacimiento), fechaRegistro: fechaSola(c.fechaRegistro) })),
  );
  await insertar(
    'activos',
    prisma.activoFijo,
    d.activos.map((a) => ({
      ...a,
      fechaAlta: fecha(a.fechaAlta) ?? new Date(),
      fechaTransferencia: fecha(a.fechaTransferencia),
      fechaBaja: fecha(a.fechaBaja),
    })),
  );
  await insertar(
    'asignaciones',
    prisma.activoAsignacion,
    d.asignaciones.map((a) => ({
      ...a,
      tipo: null,
      fechaAsignacion: fecha(a.fechaAsignacion) ?? new Date(),
      fechaDevolucion: fecha(a.fechaDevolucion),
    })),
  );
  await insertar(
    'salidas',
    prisma.activoSalida,
    d.salidas.map((s) => ({
      ...s,
      fechaSalida: fecha(s.fechaSalida) ?? new Date(),
      fechaRetornoEstimada: fechaSola(s.fechaRetornoEstimada),
      fechaRetornoReal: fecha(s.fechaRetornoReal),
    })),
  );
}

async function sincronizarSecuenciasActivos(prisma) {
  for (const [tabla, columna] of TABLAS_SECUENCIA) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('${tabla}', '${columna}'), COALESCE((SELECT MAX(${columna}) FROM ${tabla}), 1))`,
    );
  }
}

async function seedActivos(prisma) {
  await seedAccesoActivos(prisma);
  await seedDatosActivos(prisma);
}

module.exports = { seedActivos, seedAccesoActivos, seedDatosActivos, sincronizarSecuenciasActivos, TABLAS_SECUENCIA };

// Ejecución directa: node seed/activos.seed.js
if (require.main === module) {
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  seedActivos(prisma)
    .then(() => sincronizarSecuenciasActivos(prisma))
    .then(() => console.log('Activos fijos: listo.'))
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
