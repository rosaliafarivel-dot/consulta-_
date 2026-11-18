/** Generador de estructura. Solo edita archivos, no conecta a PostgreSQL. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const globales = require('../config/catalogos-globales-sede.json').modelos;
const existentes = new Set(['Persona', 'PadronLegado']);
const indice = tabla => 'sede_' + (tabla.length > 43 ? tabla.slice(0, 34) + '_' + crypto.createHash('sha1').update(tabla).digest('hex').slice(0, 8) : tabla);
const esquema = path.join(__dirname, '..', 'prisma', 'schema.prisma');
let texto = fs.readFileSync(esquema, 'utf8');
const modelos = [];
texto = texto.replace(/model (\w+) \{([\s\S]*?)\n\}/g, (bloque, nombre, cuerpo) => {
  const tabla = /@@map\("([^"]+)"\)/.exec(cuerpo)?.[1] || nombre;
  if (globales[nombre] || existentes.has(nombre)) {
    return bloque.replace(/\n  \/\/\/ Sede propietaria; se asigna desde la sesión en el backend\.\n  sedeId Int\? @map\("sede_establecimiento_id"\)/, '')
      .replace(/\n  @@index\(\[sedeId\], map: "[^"]+"\)/, '');
  }
  modelos.push({ modelo: nombre, tabla });
  if (/\bsedeId\s/.test(cuerpo)) return bloque;
  return bloque.replace('{', '{\n  /// Sede propietaria; se asigna desde la sesión en el backend.\n  sedeId Int? @map("sede_establecimiento_id")')
    .replace(/\n\}$/, `\n  @@index([sedeId], map: "${indice(tabla)}_idx")\n}`);
});
const sql = modelos.map(({ tabla }) => `ALTER TABLE "${tabla}" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"${tabla}"'::regclass AND conname = '${indice(tabla)}_fk') THEN
    ALTER TABLE "${tabla}" ADD CONSTRAINT "${indice(tabla)}_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "${indice(tabla)}_idx" ON "${tabla}"("sede_establecimiento_id");`).join('\n\n');
const directorio = path.join(__dirname, '..', 'prisma', 'migrations', '20261118160000_sedes_todos_modulos');
fs.mkdirSync(directorio, { recursive: true });
const notificaciones = `
ALTER TABLE farmadoc_notificaciones DROP CONSTRAINT IF EXISTS farmadoc_notif_dedupe_key;
DROP INDEX IF EXISTS farmadoc_notif_dedupe_key;
CREATE UNIQUE INDEX IF NOT EXISTS farmadoc_notif_sede_dedupe_key ON farmadoc_notificaciones
  (fdn_usuario_id, fdn_tipo, fdn_periodo_mes, fdn_periodo_anio, sede_establecimiento_id);
`;
const archivoMigracion = path.join(directorio, 'migration.sql');
const contenido = '-- Estructura de aislamiento operativo por sede. Clasificación histórica en 04_sedes_todos_modulos.sql.\n' + sql + '\n' + notificaciones;
if (fs.existsSync(archivoMigracion) && fs.readFileSync(archivoMigracion, 'utf8') !== contenido) {
  throw new Error('No sobrescribir una migración existente con cambios. Crear una migración nueva y revisar su clasificación de datos.');
}
fs.writeFileSync(esquema, texto, 'utf8');
fs.writeFileSync(archivoMigracion, contenido, 'utf8');
console.log(JSON.stringify({ modelosOperativosConNuevaSede: modelos.length, catalogosCompartidos: Object.keys(globales).length }));
