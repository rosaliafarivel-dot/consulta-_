// Comprobación de lectura: no modifica PostgreSQL ni crea liquidaciones.
const { parsearMensual, parsearAnual } = require('../src/services/ufv.service');
const { hoyBolivia } = require('../src/services/liquidacion-portal');
const XLSX = require('xlsx');
async function main() {
  const anio = Number(hoyBolivia().slice(0, 4));
  for (const archivo of ['otros.php', `anualxls.php?gestion=${anio}`]) {
    const url = 'https://www.bcb.gob.bo/librerias/indicadores/ufv/' + archivo;
    const respuesta = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!respuesta.ok) throw new Error('BCB HTTP ' + respuesta.status);
    const buffer = Buffer.from(await respuesta.arrayBuffer());
    const registros = archivo === 'otros.php' ? parsearMensual(buffer.toString('utf8')) : parsearAnual(buffer, anio);
    if (!registros.length) {
      if (archivo !== 'otros.php') {
        const libro = XLSX.read(buffer, { type: 'buffer' });
        console.log(XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]], { header: 1, raw: false }).slice(0, 7));
      }
      throw new Error('No se extrajeron registros oficiales: ' + archivo);
    }
    registros.sort((a, b) => a.fecha - b.fecha);
    console.log({ fuente: url, registros: registros.length, desde: registros[0].fecha,
      hasta: registros.at(-1).fecha, hoy: registros.find(r => r.fecha.toISOString().slice(0, 10) === hoyBolivia()) || null });
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
