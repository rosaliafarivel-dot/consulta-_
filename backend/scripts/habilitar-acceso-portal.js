// Recibe por stdin un JSON privado: empresaId, numeroPatronal, passwordInicial.
// No genera códigos patronales ni contraseñas de ejemplo, ni altera cuentas existentes.
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const fs = require('fs');
const p = new PrismaClient();
(async () => {
  const datos = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (!Number.isSafeInteger(datos.empresaId) || !/^[A-Za-z0-9-]{4,40}$/.test(datos.numeroPatronal || '') || typeof datos.passwordInicial !== 'string' || datos.passwordInicial.length < 12 || Buffer.byteLength(datos.passwordInicial) > 72) throw new Error('Datos de habilitación incompletos o inválidos.');
  const empresa = await p.empresa.findUnique({ where: { id: datos.empresaId } });
  if (!empresa || empresa.estado !== 'activo') throw new Error('Empresa inexistente o inactiva.');
  const passwordHash = await bcrypt.hash(datos.passwordInicial, 12);
  await p.accesoPortal.create({ data: { empresaId: empresa.id, numeroPatronal: datos.numeroPatronal, passwordHash } });
  console.log('Acceso habilitado; cambio obligatorio de contraseña en el primer ingreso.');
})().catch(() => { console.error('No se habilitó el acceso. Verifique los datos, la empresa y que no exista una cuenta o patronal duplicado.'); process.exitCode = 1; }).finally(() => p.$disconnect());
