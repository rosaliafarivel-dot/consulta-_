require('dotenv').config();
/**
 * Sincroniza la navegación (módulos y menús) con los JSON de
 * `integra/src/assets/data/`, que son la fuente de verdad.
 *
 * Hace falta porque `seedModulos`/`seedMenus` hacen upsert por id y **nunca
 * borran**: editar el JSON no cambia nada en una base ya sembrada, y lo que se
 * quita del JSON sobrevive en la base indefinidamente. Correr el seed completo,
 * en cambio, toca muchas más tablas de las que este ajuste necesita.
 *
 * Lee los JSON en vez de repetir los datos acá, para que no haya dos fuentes de
 * verdad que se desincronicen. Es idempotente.
 *
 * Borrar es destructivo y va aparte: `--borrar-sobrantes` elimina de la base lo
 * que ya no está en el JSON (borrar un módulo arrastra sus menús por cascada).
 *
 *   node scripts/sincronizar-navegacion.js                        # informa, no escribe
 *   node scripts/sincronizar-navegacion.js --aplicar              # crea y actualiza
 *   node scripts/sincronizar-navegacion.js --aplicar --borrar-sobrantes
 */
const fs = require('fs');
const path = require('path');
const prisma = require('../src/config/prisma-client');

const DIR_DATOS = path.join(__dirname, '../../../integra/src/assets/data');
const RUTA_JSON = path.join(DIR_DATOS, 'modulos.json');
const RUTA_JSON_MENUS = path.join(DIR_DATOS, 'menus.json');

const leer = (ruta) => JSON.parse(fs.readFileSync(ruta, 'utf8'));

/**
 * El riel lateral agrupa módulos CONSECUTIVOS por grupo
 * (`integra/src/app/core/utils/agrupar-modulos.ts`), así que un grupo cuyos
 * módulos no queden juntos en el orden aparece dos veces en la navegación.
 * Devuelve los grupos que quedarían partidos.
 */
function gruposPartidos(modulos) {
  const secuencia = [];
  for (const m of [...modulos].sort((a, b) => a.orden - b.orden)) {
    const grupo = m.grupo || 'Otros';
    if (secuencia[secuencia.length - 1] !== grupo) secuencia.push(grupo);
  }
  const vistos = new Set();
  return secuencia.filter((g) => (vistos.has(g) ? true : (vistos.add(g), false)));
}

// `mdl_roles` no es una columna de `modulos`: vive en la tabla puente
// `modulo_rol`, y se sincroniza aparte en `sincronizarRoles`.
const modulosDeseados = () =>
  leer(RUTA_JSON).modulos.map((m) => ({
    id: m.mdl_id,
    nombre: m.mdl_nombre,
    descripcion: m.mdl_descripcion,
    icono: m.mdl_icono,
    ruta: m.mdl_ruta,
    orden: m.mdl_orden,
    color: m.mdl_color,
    grupo: m.mdl_grupo ?? null,
    activo: m.mdl_activo,
  }));

const rolesDeseados = () =>
  new Map(leer(RUTA_JSON).modulos.map((m) => [m.mdl_id, [...m.mdl_roles].sort((a, b) => a - b)]));

const menusDeseados = () =>
  leer(RUTA_JSON_MENUS).menus.map((m) => ({
    id: m.mns_id,
    moduloId: m.mns_modulo_id,
    nombre: m.mns_nombre,
    icono: m.mns_icono ?? null,
    ruta: m.mns_ruta,
    padreId: m.mns_padre_id ?? null,
    orden: m.mns_orden,
    activo: m.mns_activo,
    grupo: m.mns_grupo ?? null,
  }));

/** Compara sólo los campos que el JSON declara; ignora el resto de la fila. */
function diferencias(actual, deseado) {
  return Object.keys(deseado).filter((campo) => {
    const a = actual[campo];
    const b = deseado[campo];
    if (Array.isArray(a) && Array.isArray(b)) return a.join(',') !== b.join(',');
    return (a ?? null) !== (b ?? null);
  });
}

async function sincronizar({ etiqueta, modelo, deseados, aplicar, borrarSobrantes }) {
  const enBase = await modelo.findMany();
  const porId = new Map(enBase.map((m) => [m.id, m]));
  const idsDeseados = new Set(deseados.map((d) => d.id));

  let creados = 0;
  let actualizados = 0;

  for (const d of deseados) {
    const actual = porId.get(d.id);
    if (!actual) {
      console.log(`  + ${etiqueta} ${d.id} "${d.nombre}" (nuevo)`);
      creados += 1;
      if (aplicar) await modelo.create({ data: d });
      continue;
    }
    const campos = diferencias(actual, d);
    if (!campos.length) continue;
    console.log(`  ~ ${etiqueta} ${d.id} "${d.nombre}": ${campos.map((c) => `${c} ${actual[c]} -> ${d[c]}`).join(', ')}`);
    actualizados += 1;
    if (aplicar) await modelo.update({ where: { id: d.id }, data: d });
  }

  const sobrantes = enBase.filter((m) => !idsDeseados.has(m.id));
  for (const s of sobrantes) {
    const accion = borrarSobrantes ? 'se borra' : 'sobra en la base (use --borrar-sobrantes)';
    console.log(`  - ${etiqueta} ${s.id} "${s.nombre}": ${accion}`);
    if (aplicar && borrarSobrantes) await modelo.delete({ where: { id: s.id } });
  }

  return { creados, actualizados, sobrantes: sobrantes.length };
}

/** Los roles con acceso a cada módulo, en `modulo_rol`. */
async function sincronizarRoles({ aplicar }) {
  const deseados = rolesDeseados();
  const enBase = await prisma.moduloRol.findMany();
  const actuales = new Map();
  for (const r of enBase) {
    if (!actuales.has(r.moduloId)) actuales.set(r.moduloId, []);
    actuales.get(r.moduloId).push(r.rolId);
  }

  let cambios = 0;
  for (const [moduloId, roles] of deseados) {
    const actual = (actuales.get(moduloId) ?? []).sort((a, b) => a - b);
    if (actual.join(',') === roles.join(',')) continue;
    console.log(`  ~ roles del módulo ${moduloId}: [${actual}] -> [${roles}]`);
    cambios += 1;
    if (aplicar) {
      await prisma.moduloRol.deleteMany({ where: { moduloId } });
      await prisma.moduloRol.createMany({ data: roles.map((rolId) => ({ moduloId, rolId })) });
    }
  }
  return cambios;
}

async function main() {
  const aplicar = process.argv.includes('--aplicar');
  const borrarSobrantes = process.argv.includes('--borrar-sobrantes');

  const modulos = modulosDeseados();
  const partidos = gruposPartidos(modulos);
  if (partidos.length) {
    throw new Error(`El JSON deja estos grupos partidos en dos por el orden: ${partidos.join(', ')}`);
  }

  console.log('Módulos:');
  const rm = await sincronizar({ etiqueta: 'módulo', modelo: prisma.modulo, deseados: modulos, aplicar, borrarSobrantes });
  console.log('Roles por módulo:');
  const roles = await sincronizarRoles({ aplicar });
  console.log('Menús:');
  const rn = await sincronizar({ etiqueta: 'menú', modelo: prisma.itemMenu, deseados: menusDeseados(), aplicar, borrarSobrantes });

  const total = rm.creados + rm.actualizados + roles + rn.creados + rn.actualizados;
  const pendientesBorrar = (borrarSobrantes ? 0 : rm.sobrantes + rn.sobrantes);
  if (!total && !rm.sobrantes && !rn.sobrantes) {
    console.log('\nNada que cambiar: la base ya coincide con los JSON.');
    return;
  }
  console.log(
    aplicar
      ? `\nAplicado: ${total} fila(s) creada(s)/actualizada(s)${borrarSobrantes ? `, ${rm.sobrantes + rn.sobrantes} borrada(s)` : ''}.`
      : `\nSimulación: ${total} fila(s) por crear/actualizar. Use --aplicar para escribir.`,
  );
  if (pendientesBorrar) {
    console.log(`Quedan ${pendientesBorrar} fila(s) en la base que ya no están en los JSON.`);
  }
}

module.exports = { gruposPartidos, RUTA_JSON, RUTA_JSON_MENUS };

// Sólo se ejecuta como script; al requerirlo desde un test no toca la base.
if (require.main === module) {
  main()
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
