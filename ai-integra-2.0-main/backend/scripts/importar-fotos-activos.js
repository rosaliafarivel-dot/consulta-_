#!/usr/bin/env node
/**
 * Importa fotos de SIACFI (uploads/products) como fotos de activos de INTEGRA.
 *
 * No se vinculan solas: las fotos se llaman por tipo de equipo y SIACFI no guardó a qué
 * activo iba cada una (la tabla `media` del volcado está vacía). Se hace en dos pasos:
 *
 *  1) PROPONER (no necesita base de datos; usa seed/data/activos.json):
 *       node scripts/importar-fotos-activos.js proponer <carpeta-de-fotos> [salida.csv]
 *     Escribe un CSV «archivo,codigo,tipo,nombre_activo» con las coincidencias por nombre.
 *     Ábralo en Excel, borre las filas que no sean correctas y guárdelo como CSV.
 *
 *  2) IMPORTAR (usa la base de datos):
 *       node scripts/importar-fotos-activos.js importar <carpeta-de-fotos> <revisado.csv> [--simular]
 *     Cada fila «archivo,codigo» copia la foto al almacén de INTEGRA (una copia por activo,
 *     para que borrar la foto de uno no afecte a los demás) y la registra como foto del activo.
 *     Es repetible: si el activo ya tiene una foto con ese nombre de archivo, la omite.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { proponerCoincidencias, celdaCsv, leerCsvAsignaciones } = require('../src/utils/fotos-activos');

const EXTENSIONES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const ENTIDAD_FOTO = 'activo_fijo';
const MAX_FOTOS_POR_ACTIVO = 10;

function proponer(carpeta, salida) {
  const archivoDatos = path.resolve(__dirname, '../seed/data/activos.json');
  if (!fs.existsSync(archivoDatos)) {
    throw new Error('Falta seed/data/activos.json: genérelo primero con scripts/migrar-activos-mysql.js');
  }
  const { activos } = JSON.parse(fs.readFileSync(archivoDatos, 'utf-8'));
  const archivos = fs.readdirSync(carpeta).filter((f) => EXTENSIONES[path.extname(f).toLowerCase()]);
  const resultados = proponerCoincidencias(archivos, activos);

  const lineas = ['archivo,codigo,tipo,nombre_activo'];
  for (const r of resultados) {
    for (const a of r.activos) lineas.push([r.archivo, a.codigo, r.tipo, a.nombre].map(celdaCsv).join(','));
  }
  fs.writeFileSync(salida, `\uFEFF${lineas.join('\n')}\n`, 'utf-8');

  const exactas = resultados.filter((r) => r.tipo === 'exacta').length;
  const parciales = resultados.filter((r) => r.tipo === 'parcial').length;
  const sin = resultados.filter((r) => !r.tipo).length;
  console.log(`${archivos.length} fotos: ${exactas} con coincidencia exacta, ${parciales} parcial, ${sin} sin coincidencia.`);
  console.log(`Propuestas escritas en ${salida} (${lineas.length - 1} filas). Revíselo y borre las filas incorrectas.`);
}

async function importar(carpeta, csv, simular) {
  const { PrismaClient } = require('@prisma/client');
  const { UPLOADS_DIR } = require('../src/modules/archivos/archivos.service');
  const prisma = new PrismaClient();
  try {
    const filas = leerCsvAsignaciones(fs.readFileSync(csv, 'utf-8').replace(/^\uFEFF/, ''));
    const activos = new Map((await prisma.activoFijo.findMany({ select: { id: true, codigo: true } })).map((a) => [a.codigo, a.id]));
    const resumen = { importadas: 0, omitidas: 0, errores: [] };

    for (const { archivo, codigo } of filas) {
      const origen = path.join(carpeta, archivo);
      const mime = EXTENSIONES[path.extname(archivo).toLowerCase()];
      const activoId = activos.get(codigo);
      if (!mime) { resumen.errores.push(`${archivo}: extensión no admitida`); continue; }
      if (!fs.existsSync(origen)) { resumen.errores.push(`${archivo}: no está en ${carpeta}`); continue; }
      if (!activoId) { resumen.errores.push(`${archivo}: el activo ${codigo} no existe`); continue; }

      const existentes = await prisma.archivoAdjunto.findMany({ where: { entidadTipo: ENTIDAD_FOTO, entidadId: activoId }, select: { nombre: true } });
      if (existentes.some((e) => e.nombre === archivo) || existentes.length >= MAX_FOTOS_POR_ACTIVO) { resumen.omitidas++; continue; }
      if (simular) { resumen.importadas++; continue; }

      const guardado = `${crypto.randomUUID()}${path.extname(archivo).toLowerCase()}`;
      fs.copyFileSync(origen, path.join(UPLOADS_DIR, guardado));
      await prisma.archivoAdjunto.create({
        data: { entidadTipo: ENTIDAD_FOTO, entidadId: activoId, nombre: archivo, ruta: guardado, mime, tamano: fs.statSync(origen).size },
      });
      resumen.importadas++;
    }

    console.log(`${simular ? '[SIMULACIÓN] ' : ''}Importadas: ${resumen.importadas} · omitidas (ya estaban o tope de fotos): ${resumen.omitidas} · con error: ${resumen.errores.length}`);
    resumen.errores.slice(0, 30).forEach((e) => console.log(`  - ${e}`));
    if (resumen.errores.length > 30) console.log(`  … y ${resumen.errores.length - 30} más`);
  } finally {
    await prisma.$disconnect();
  }
}

const [modo, carpeta, tercero, cuarto] = process.argv.slice(2);
(async () => {
  if (modo === 'proponer' && carpeta) return proponer(carpeta, tercero || 'fotos-propuestas.csv');
  if (modo === 'importar' && carpeta && tercero) return importar(carpeta, tercero, cuarto === '--simular');
  console.error('Uso:\n  node scripts/importar-fotos-activos.js proponer <carpeta-de-fotos> [salida.csv]\n  node scripts/importar-fotos-activos.js importar <carpeta-de-fotos> <revisado.csv> [--simular]');
  process.exit(1);
})().catch((err) => { console.error(err.message); process.exit(1); });
