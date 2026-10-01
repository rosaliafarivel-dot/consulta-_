require('dotenv').config();
const fs = require('fs');
const path = require('path');
const prisma = require('../src/config/prisma-client');
const DATA_DIR = path.resolve(__dirname, '../../integra/src/assets/data');
const read = name => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'));
const rolIds = new Set([8, 9, 10, 11, 12, 13]);
const rutasModulo = new Set(['/historia-clinica/solicitar-acceso', '/vehiculos', '/activos', '/farmadoc', '/cafeteria']);
const menuIds = new Set([208, 1505, 1506, 1507, 1508, 1509, 1510, 2301, 2302, 2303, 2304, 2305, 2306, 2307, 2401, 2402, 2403, 2404, 2405, 2406, 2407, 2408, 2501, 2502, 2601, 2602, 2603, 2604, 2605, 2606, 2607]);
async function main() {
  const { roles } = read('roles.json');
  for (const r of roles.filter(x => rolIds.has(x.rls_id))) {
    const data = { nombre:r.rls_nombre, codigo:r.rls_codigo, descripcion:r.rls_descripcion, estado:r.rls_estado };
    await prisma.rol.upsert({ where:{id:r.rls_id}, update:data, create:{id:r.rls_id,...data} });
  }
  const { modulos } = read('modulos.json');
  for (const m of modulos.filter(x => rutasModulo.has(x.mdl_ruta))) {
    const data={nombre:m.mdl_nombre,descripcion:m.mdl_descripcion,icono:m.mdl_icono,ruta:m.mdl_ruta,orden:m.mdl_orden,color:m.mdl_color,grupo:m.mdl_grupo??null,activo:m.mdl_activo};
    await prisma.modulo.upsert({where:{id:m.mdl_id},update:data,create:{id:m.mdl_id,...data}});
    for (const rolId of m.mdl_roles) await prisma.moduloRol.upsert({where:{moduloId_rolId:{moduloId:m.mdl_id,rolId}},update:{},create:{moduloId:m.mdl_id,rolId}});
  }
  const { menus } = read('menus.json');
  for (const m of menus.filter(x => menuIds.has(x.mns_id))) {
    const data={moduloId:m.mns_modulo_id,nombre:m.mns_nombre,icono:m.mns_icono,ruta:m.mns_ruta,padreId:m.mns_padre_id,orden:m.mns_orden,activo:m.mns_activo,grupo:m.mns_grupo??null};
    await prisma.itemMenu.upsert({where:{id:m.mns_id},update:data,create:{id:m.mns_id,...data}});
    if (Array.isArray(m.mns_roles)) {
      await prisma.menuRol.deleteMany({where:{menuId:m.mns_id,rolId:{notIn:m.mns_roles}}});
      for (const rolId of m.mns_roles) await prisma.menuRol.upsert({where:{menuId_rolId:{menuId:m.mns_id,rolId}},update:{},create:{menuId:m.mns_id,rolId}});
    }
  }
  console.log('Metadatos de módulos INTEGRA instalados; no se insertaron datos de demostración.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>prisma.$disconnect());

