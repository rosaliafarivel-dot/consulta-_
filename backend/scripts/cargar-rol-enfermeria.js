// Carga inicial del personal y los puestos de enfermería desde seed/data/enfermeria-rol-2026-10.json
// Uso: node scripts/cargar-rol-enfermeria.js
const path = require('path');
const prisma = require('../src/config/prisma-client');
const service = require('../src/modules/enfermeria/turnos-personal.service');
const datos = require('../seed/data/enfermeria-rol-2026-10.json');

(async () => {
  try {
    const r = await service.importarPlantilla(datos.filas, null);
    console.log('Importación:', r);
    for (const [codigo, [nombre, apellido]] of Object.entries(datos.supervisores || {})) {
      const persona = await prisma.enfermera.findFirst({ where: { nombre: { equals: nombre, mode: 'insensitive' }, apellidoPaterno: { equals: apellido, mode: 'insensitive' } } });
      if (persona) await prisma.grupoEnfermeria.update({ where: { codigo }, data: { supervisorId: persona.id } });
    }
    console.log('Supervisores de grupo asignados.');
  } catch (e) {
    console.error('No se pudo cargar:', e.message);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
})();
