require('dotenv').config();
const prisma = require('../src/config/prisma-client');

const estadoVehiculo = {
  disponible: 'disponible',
  en_servicio: 'asignado',
  mantenimiento: 'en_mantenimiento',
  fuera_servicio: 'fuera_de_servicio',
};

async function main() {
  const ambulancias = await prisma.ambulancia.findMany({ orderBy: { id: 'asc' } });
  let vinculadas = 0;
  let creadas = 0;

  await prisma.$transaction(async (tx) => {
    for (const a of ambulancias) {
      const existente = await tx.vehiculo.findUnique({ where: { placa: a.placa } });
      const datos = {
        placa: a.placa,
        marca: a.marca,
        modelo: a.modelo,
        anio: a.anio,
        tipo: 'ambulancia',
        estado: estadoVehiculo[a.estado] ?? 'disponible',
        numeroChasis: a.numeroChasis,
        numeroMotor: a.numeroMotor,
        capacidadPasajeros: a.capacidadPacientes || 1,
        kilometraje: a.kilometraje ?? 0,
        fechaAdquisicion: a.fechaAdquisicion,
        establecimientoId: a.establecimientoId,
        ubicacionLat: existente?.ubicacionLat ?? a.ubicacionLat,
        ubicacionLng: existente?.ubicacionLng ?? a.ubicacionLng,
        ubicacionActualizadaEn: existente?.ubicacionActualizadaEn ?? a.ubicacionActualizadaEn,
      };
      const vehiculo = existente
        ? await tx.vehiculo.update({ where: { id: existente.id }, data: datos })
        : await tx.vehiculo.create({ data: datos });
      if (!existente) creadas += 1;
      await tx.ambulancia.update({ where: { id: a.id }, data: { vehiculoId: vehiculo.id } });
      vinculadas += 1;
    }
  });

  console.log(`Flota unificada: ${creadas} vehículo(s) común(es) creado(s), ${vinculadas} ambulancia(s) vinculada(s).`);
  console.log('No se borraron filas de ambulancias, servicios, personal ni programación.');
}

main()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
