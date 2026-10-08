const { PrismaClient } = require('../node_modules/.prisma/rrhh-client');
const prisma = new PrismaClient();

const personas = [
  ['Ana Lucía', 'Flores Salinas', 'Enfermería', 'Enfermera'], ['Carlos Alberto', 'Mendoza Quiroga', 'Administración', 'Auxiliar administrativo'],
  ['María Elena', 'Quispe Apaza', 'Farmacia', 'Farmacéutica'], ['Luis Alberto', 'Condori Rojas', 'Almacenes', 'Almacenero'],
  ['Rosa María', 'Vargas Cruz', 'Consulta Externa', 'Recepcionista'], ['Pedro Antonio', 'Torrez Limachi', 'Laboratorio', 'Bioquímico'],
  ['Carmen Julia', 'Choque Paredes', 'Enfermería', 'Auxiliar de enfermería'], ['Miguel Ángel', 'Fernández Rivera', 'Mantenimiento', 'Técnico'],
  ['Patricia Isabel', 'Aguilar Huanca', 'Trabajo Social', 'Trabajadora social'], ['Juan Carlos', 'Mamani Apaza', 'Administración', 'Contador'],
];
const hoy = new Date();
const fecha = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const hora = (h, m) => new Date(Date.UTC(1970, 0, 1, h, m));

async function main() {
  if (await prisma.personalEmpleado.findFirst({ where: { codigo: { startsWith: 'DEMO-RRHH-' } } })) {
    throw new Error('Ya existen registros DEMO-RRHH. No se insertó ningún dato.');
  }
  await prisma.$transaction(async (tx) => {
    for (let i = 0; i < personas.length; i++) {
      const [nombres, apellidos, servicio, cargo] = personas[i];
      const empleado = await tx.personalEmpleado.create({ data: {
        codigo: `DEMO-RRHH-${String(i + 1).padStart(4, '0')}`, nombres, apellidos, ci: `DEMO-${String(7000000 + i)}`,
        servicio, cargo, telefono: `700000${i}`, correo: `personal.demo${i + 1}@integra.local`, fechaNacimiento: fecha(1980 + i, i % 12 + 1, i % 27 + 1),
        fechaIngreso: fecha(2020 + i % 5, i % 12 + 1, 1),
      } });
      await tx.contratoPersonal.create({ data: { empleadoId: empleado.id, tipo: i % 2 ? 'Plazo fijo' : 'Indefinido', numero: `DEMO-C-${i + 1}`, fechaInicio: empleado.fechaIngreso, fechaFin: i % 2 ? fecha(hoy.getUTCFullYear() + 1, 12, 31) : null, salario: 3500 + i * 250 } });
      await tx.asistenciaPersonal.create({ data: { empleadoId: empleado.id, fecha: fecha(hoy.getUTCFullYear(), hoy.getUTCMonth() + 1, hoy.getUTCDate()), horaEntrada: hora(8, i % 2 ? 5 : 0), horaSalida: i % 3 ? hora(16, 0) : null, observaciones: 'Registro de demostración' } });
      await tx.saldoVacacionPersonal.create({ data: { empleadoId: empleado.id, anio: hoy.getUTCFullYear(), diasAsignados: 15, diasUsados: i < 3 ? 2 : 0 } });
      if (i < 5) await tx.solicitudVacacionPersonal.create({ data: { empleadoId: empleado.id, fechaInicio: fecha(hoy.getUTCFullYear(), 12, 1 + i * 3), fechaFin: fecha(hoy.getUTCFullYear(), 12, 2 + i * 3), diasSolicitados: 2, estado: i < 3 ? 'aprobada' : 'pendiente', motivo: 'Solicitud de ejemplo para capacitación' } });
    }
  });
  console.log('Datos demo de Recursos Humanos creados: 10 empleados, contratos y asistencias, saldos y solicitudes de vacaciones.');
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
