// Importación repetible del padrón de empleados del sistema PHP.
// Uso: node scripts/importar-empleados-mysql.js ruta/modulo_personal.sql [--aplicar]
require('dotenv').config();
const fs = require('fs');
const prisma = require('../src/config/prisma-client');

function leerFilas(sql, tabla) {
  const filas = [];
  const re = new RegExp('INSERT INTO `' + tabla + '`\\s*\\(([^)]*)\\)\\s*VALUES', 'g');
  let coincidencia;
  while ((coincidencia = re.exec(sql))) {
    const columnas = coincidencia[1].split(',').map((c) => c.trim().replace(/`/g, ''));
    let i = re.lastIndex;
    while (i < sql.length) {
      while (/\s|,/.test(sql[i])) i++;
      if (sql[i] === ';' || i >= sql.length) break;
      if (sql[i] !== '(') throw new Error(`Volcado inválido para ${tabla}`);
      i++;
      const valores = [];
      while (true) {
        while (/\s/.test(sql[i])) i++;
        if (sql[i] === "'") {
          let valor = ''; i++;
          while (i < sql.length) {
            if (sql[i] === '\\') { valor += sql[i + 1] ?? ''; i += 2; }
            else if (sql[i] === "'" && sql[i + 1] === "'") { valor += "'"; i += 2; }
            else if (sql[i] === "'") { i++; break; }
            else { valor += sql[i++]; }
          }
          valores.push(valor);
        } else {
          let fin = i; while (sql[fin] !== ',' && sql[fin] !== ')') fin++;
          const crudo = sql.slice(i, fin).trim();
          valores.push(/^null$/i.test(crudo) ? null : (/^-?\d+(\.\d+)?$/.test(crudo) ? Number(crudo) : crudo));
          i = fin;
        }
        while (/\s/.test(sql[i])) i++;
        if (sql[i] === ',') { i++; continue; }
        if (sql[i] === ')') { i++; break; }
        throw new Error(`Valor inválido en ${tabla}`);
      }
      if (valores.length === columnas.length) filas.push(Object.fromEntries(columnas.map((c, n) => [c, valores[n]])));
    }
  }
  return filas;
}

const fecha = (valor) => valor && !String(valor).startsWith('0000') ? new Date(`${String(valor).slice(0, 10)}T00:00:00.000Z`) : null;
const texto = (valor) => String(valor ?? '').trim() || null;

async function importar(rutaSql, aplicar) {
  const sql = fs.readFileSync(rutaSql, 'utf8');
  const origen = leerFilas(sql, 'empleados');
  const regionales = new Set((await prisma.rrhhRegional.findMany({ select: { id: true } })).map(({ id }) => id));
  const tipos = new Set((await prisma.rrhhTipoContrato.findMany({ select: { id: true } })).map(({ id }) => id));
  const resumen = { origen: origen.length, creados: 0, actualizados: 0, omitidos: 0 };
  const ciVistos = new Set();
  for (const fila of origen) {
    const ci = texto(fila.ci);
    if (!ci || !/^\d+$/.test(ci) || ciVistos.has(ci)) { resumen.omitidos++; continue; }
    ciVistos.add(ci);
    const datos = {
      nombres: (texto(fila.nombre) || 'SIN NOMBRE').toLocaleUpperCase('es'),
      apellidos: (texto(fila.apellido) || 'SIN APELLIDO').toLocaleUpperCase('es'), ci,
      cargo: texto(fila.cargo) || 'SIN CARGO', servicio: (texto(fila.unidad_organizacional) || 'SIN ASIGNAR').toLocaleUpperCase('es'),
      monto: Number(fila.monto) || 0, fechaNacimiento: fecha(fila.fecha_nacimiento), fechaIngreso: fecha(fila.fecha_ingreso) || new Date(),
      direccion: texto(fila.direccion), telefono: texto(fila.telefono), localizacion: texto(fila.localizacion),
      regionalId: regionales.has(Number(fila.id_regional)) ? Number(fila.id_regional) : null,
      tipoContratoId: tipos.has(Number(fila.id_tipo_contrato)) ? Number(fila.id_tipo_contrato) : null,
      modalidadId: fila.modalidad_id == null ? null : Number(fila.modalidad_id), numeroContrato: texto(fila.n_contrato),
      numeroItem: texto(fila.n_item), estado: Number(fila.activo) === 1 ? 'activo' : 'inactivo', idOrigen: Number(fila.id),
    };
    const existente = await prisma.personalEmpleado.findFirst({ where: { OR: [{ idOrigen: datos.idOrigen }, { ci }] } });
    if (!aplicar) { existente ? resumen.actualizados++ : resumen.creados++; continue; }
    if (existente) await prisma.personalEmpleado.update({ where: { id: existente.id }, data: datos });
    else {
      const creado = await prisma.personalEmpleado.create({ data: { ...datos, codigo: `TMP-${datos.idOrigen}` } });
      await prisma.personalEmpleado.update({ where: { id: creado.id }, data: { codigo: `EMP-${String(creado.id).padStart(4, '0')}` } });
    }
    existente ? resumen.actualizados++ : resumen.creados++;
  }
  return resumen;
}

if (require.main === module) {
  const args = process.argv.slice(2); const ruta = args.find((x) => !x.startsWith('--'));
  if (!ruta) throw new Error('Indique el archivo .sql de origen');
  importar(ruta, args.includes('--aplicar')).then((r) => {
    console.log(args.includes('--aplicar') ? 'Importación completada:' : 'Simulación (sin cambios):', r);
  }).catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
}
module.exports = { leerFilas, importar };
