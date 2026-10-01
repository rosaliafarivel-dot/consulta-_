require('dotenv').config();
/**
 * Instala el módulo Vehículos en una base YA SEMBRADA, sin tocar datos clínicos.
 * (El seed completo borra tablas clínicas: no lo corras sobre una base en uso.)
 *
 * Es idempotente. Hace, en orden:
 *   1. Crea/actualiza el rol `transporte` (roles.json).
 *   2. Crea/actualiza el módulo "Vehículos" (id 23), sus menús y sus roles (modulos.json / menus.json).
 *   3. Con --demo carga los datos de ejemplo (vehículos si no hay ninguno; talleres/repuestos/mantenimientos si no hay ningún taller ni repuesto).
 *
 *   node scripts/instalar-vehiculos.js          # rol + módulo + menús
 *   node scripts/instalar-vehiculos.js --demo   # además, datos de ejemplo
 */
const fs = require('fs');
const path = require('path');
const prisma = require('../src/config/prisma-client');
const { sembrarVehiculos } = require('../seed/datos-vehiculos');
const { sembrarMantenimiento } = require('../seed/datos-mantenimiento');

const DIR = path.join(__dirname, '../../integra/src/assets/data');
const leer = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const MODULO_ID = 23;

async function main() {
  const rol = leer('roles.json').roles.find((r) => r.rls_codigo === 'transporte');
  if (!rol) throw new Error('roles.json no contiene el rol "transporte": copia primero los archivos del frontend');
  const datosRol = { nombre: rol.rls_nombre, codigo: rol.rls_codigo, descripcion: rol.rls_descripcion, estado: rol.rls_estado };
  await prisma.rol.upsert({ where: { id: rol.rls_id }, update: datosRol, create: { id: rol.rls_id, ...datosRol } });
  console.log(`Rol ${rol.rls_codigo} (id ${rol.rls_id}) listo`);

  const m = leer('modulos.json').modulos.find((x) => x.mdl_id === MODULO_ID);
  if (!m) throw new Error(`modulos.json no contiene el módulo ${MODULO_ID}`);
  const datosModulo = {
    nombre: m.mdl_nombre, descripcion: m.mdl_descripcion, icono: m.mdl_icono, ruta: m.mdl_ruta,
    orden: m.mdl_orden, color: m.mdl_color, grupo: m.mdl_grupo ?? null, activo: m.mdl_activo,
  };
  await prisma.modulo.upsert({ where: { id: m.mdl_id }, update: datosModulo, create: { id: m.mdl_id, ...datosModulo } });
  for (const rolId of m.mdl_roles) {
    await prisma.moduloRol.upsert({
      where: { moduloId_rolId: { moduloId: m.mdl_id, rolId } },
      update: {},
      create: { moduloId: m.mdl_id, rolId },
    });
  }

  const menus = leer('menus.json').menus.filter((x) => x.mns_modulo_id === MODULO_ID);
  for (const mn of menus) {
    const datos = {
      moduloId: mn.mns_modulo_id, nombre: mn.mns_nombre, icono: mn.mns_icono, ruta: mn.mns_ruta,
      padreId: mn.mns_padre_id, orden: mn.mns_orden, activo: mn.mns_activo, grupo: mn.mns_grupo ?? null,
    };
    await prisma.itemMenu.upsert({ where: { id: mn.mns_id }, update: datos, create: { id: mn.mns_id, ...datos } });
  }
  console.log(`Módulo ${m.mdl_nombre} listo con ${menus.length} menús`);

  if (process.argv.includes('--demo')) {
    if ((await prisma.vehiculo.count()) > 0) {
      console.log('Ya hay vehículos: no se cargan los vehículos de ejemplo.');
    } else {
      await sembrarVehiculos(prisma);
    }
    // Independiente de lo anterior: sólo actúa si aún no hay talleres ni repuestos.
    await sembrarMantenimiento(prisma);
  }
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
