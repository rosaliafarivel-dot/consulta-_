const ExcelJS = require('exceljs');
const prisma = require('../../config/prisma-client');
const { falla } = require('./reglas');
// Plantilla vacía para declarar, sin trabajadores, salarios, firmas ni patronales inventados.
async function generar(empresaId, gestion, mes) {
  const empresa = await prisma.empresa.findUnique({ where: { id: Number(empresaId) } });
  if (!empresa) falla('Empresa no encontrada.', 404);
  const libro = new ExcelJS.Workbook(), hoja = libro.addWorksheet('Sueldos');
  hoja.addRow([empresa.razonSocial]); hoja.addRow(['NIT', empresa.nit]);
  hoja.addRow(['Gestión', gestion || '', 'Mes', mes || '']);
  const encabezados = ['N°', 'Documento de Identidad', 'Apellidos y Nombres', 'Nacionalidad', 'Fecha de nacimiento', 'Sexo', 'Cargo', 'Fecha de ingreso', 'Horas por día', 'Días pagados', 'Haber Básico', 'Bono de Antigüedad', 'Bono de Producción', 'Subsidio de Frontera', 'Trabajo Extraordinario', 'Pago Dominical', 'Otros Bonos', 'Total Ganado', 'AFP', 'RC-IVA', 'Otros Descuentos', 'Total Descuentos', 'Líquido Pagable', 'Firma'];
  const fila = hoja.addRow(encabezados); fila.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  fila.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4FC4' } }; c.alignment = { wrapText: true }; });
  hoja.columns.forEach((c, i) => { c.width = i === 2 ? 32 : 18; });
  hoja.views = [{ state: 'frozen', ySplit: 4 }];
  return Buffer.from(await libro.xlsx.writeBuffer());
}
module.exports = { generar };
