/* eslint-disable no-console */
/**
 * Script idempotente para preparar las 3 cuentas demo de empresas públicas
 * del módulo Cotizaciones y Mora + Portal del Empleador (flujo SIGEP).
 *
 * NO modifica ni elimina ninguna empresa real ni las 3 demos privadas (990-*).
 * Opera exclusivamente sobre los números patronales dedicados:
 *   - 991-01-0001: Demo Pública Ministerio de Infraestructura
 *   - 991-01-0002: Demo Pública Gobierno Autónomo Municipal
 *   - 991-01-0003: Demo Pública Agencia Nacional de Vialidad
 *
 * Uso:
 *   node backend/scripts/preparar-demo-publicas.cjs
 */

const path = require('node:path');
const bcrypt = require('bcrypt');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const prisma = require('../src/config/prisma-client');
const { generarMatriculaUnica } = require('../src/utils/matricula');
const { matriculaTomada } = require('../src/utils/unicidad-matricula');

const CLAVE_DEMO = 'Demo2026*';
const PATRONALES_DEMO = ['991-01-0001', '991-01-0002', '991-01-0003'];

const ESCENARIOS_PUBLICOS = [
  {
    numeroPatronal: '991-01-0001',
    razonSocial: 'Demo Pública Ministerio de Infraestructura',
    nit: '991010001',
    sector: 'ADMINISTRACION_PUBLICA',
    direccion: 'Av. Mariscal Santa Cruz 1200, La Paz',
    telefono: '22110001',
    correoOficial: 'demo.pub.infra@csc-demo.bo',
    celularOficial: '71000001',
    fechaAfiliacion: '2026-09-01',
    trabajadores: [
      { ci: '9910101', nombres: 'Ana Belén', primerApellido: 'Condori', segundoApellido: 'Huanca', sexo: 'F', fechaNac: '1989-04-12', cargo: 'Directora Administrativa', modalidad: 'INDEFINIDO', totalGanado: 11500.00 },
      { ci: '9910102', nombres: 'Luis Fernando', primerApellido: 'Quispe', segundoApellido: 'Flores', sexo: 'M', fechaNac: '1992-07-23', cargo: 'Analista Presupuestario', modalidad: 'INDEFINIDO', totalGanado: 7800.00 },
      { ci: '9910103', nombres: 'Paola Andrea', primerApellido: 'Ticona', segundoApellido: 'Apaza', sexo: 'F', fechaNac: '1995-11-05', cargo: 'Técnica de Planillas', modalidad: 'INDEFINIDO', totalGanado: 5400.00 },
    ],
  },
  {
    numeroPatronal: '991-01-0002',
    razonSocial: 'Demo Pública Gobierno Autónomo Municipal',
    nit: '991010002',
    sector: 'ADMINISTRACION_PUBLICA',
    direccion: 'Calle Mercado 1298, La Paz',
    telefono: '22110002',
    correoOficial: 'demo.pub.gam@csc-demo.bo',
    celularOficial: '71000002',
    fechaAfiliacion: '2026-09-01',
    trabajadores: [
      { ci: '9910201', nombres: 'Diego Alejandro', primerApellido: 'Vargas', segundoApellido: 'Pinto', sexo: 'M', fechaNac: '1987-02-18', cargo: 'Jefe de Recursos Humanos', modalidad: 'INDEFINIDO', totalGanado: 9800.00 },
      { ci: '9910202', nombres: 'Gabriela', primerApellido: 'Morales', segundoApellido: 'Soria', sexo: 'F', fechaNac: '1993-09-30', cargo: 'Contadora General', modalidad: 'INDEFINIDO', totalGanado: 7200.00 },
      { ci: '9910203', nombres: 'Miguel Ángel', primerApellido: 'Chávez', segundoApellido: 'Ríos', sexo: 'M', fechaNac: '1996-06-14', cargo: 'Auxiliar de Tesorería', modalidad: 'INDEFINIDO', totalGanado: 4200.00 },
    ],
  },
  {
    numeroPatronal: '991-01-0003',
    razonSocial: 'Demo Pública Agencia Nacional de Vialidad',
    nit: '991010003',
    sector: 'ADMINISTRACION_PUBLICA',
    direccion: 'Av. 20 de Octubre 1829, La Paz',
    telefono: '22110003',
    correoOficial: 'demo.pub.vialidad@csc-demo.bo',
    celularOficial: '71000003',
    fechaAfiliacion: '2026-09-01',
    trabajadores: [
      { ci: '9910301', nombres: 'Sofía Carmen', primerApellido: 'Mendoza', segundoApellido: 'Llanos', sexo: 'F', fechaNac: '1988-08-08', cargo: 'Ingeniera de Proyectos', modalidad: 'INDEFINIDO', totalGanado: 10200.00 },
      { ci: '9910302', nombres: 'Héctor Raúl', primerApellido: 'Poma', segundoApellido: 'Gutiérrez', sexo: 'M', fechaNac: '1991-03-21', cargo: 'Supervisor Vial', modalidad: 'INDEFINIDO', totalGanado: 6900.00 },
      { ci: '9910303', nombres: 'Camila', primerApellido: 'Arce', segundoApellido: 'Balboa', sexo: 'F', fechaNac: '1994-12-03', cargo: 'Asistente Administrativa', modalidad: 'INDEFINIDO', totalGanado: 4800.00 },
    ],
  },
];

/**
 * Resuelve dinámicamente la sede de afiliación para La Paz / Sopocachi
 * sin hardcodear IDs:
 *   1. "Regional La Paz / Sopocachi" (nombre exacto institucional en producción)
 *   2. Cualquier establecimiento que contenga "Sopocachi" (ej. integra_local)
 *   3. Cualquier establecimiento de "La Paz"
 */
async function resolverSedeSopocachi() {
  let sede = await prisma.establecimiento.findFirst({
    where: { nombre: { contains: 'Regional La Paz / Sopocachi', mode: 'insensitive' } },
    orderBy: { id: 'asc' },
    select: { id: true, nombre: true },
  });
  if (sede) return sede;

  sede = await prisma.establecimiento.findFirst({
    where: { nombre: { contains: 'Sopocachi', mode: 'insensitive' } },
    orderBy: { id: 'asc' },
    select: { id: true, nombre: true },
  });
  if (sede) return sede;

  sede = await prisma.establecimiento.findFirst({
    where: {
      OR: [
        { departamento: { equals: 'La Paz', mode: 'insensitive' } },
        { nombre: { contains: 'La Paz', mode: 'insensitive' } },
      ],
    },
    orderBy: { id: 'asc' },
    select: { id: true, nombre: true },
  });
  return sede;
}

async function prepararEmpresaPublica(esc, passwordHash, sedeId) {
  const fechaAfil = new Date(`${esc.fechaAfiliacion}T00:00:00.000Z`);

  return prisma.$transaction(async tx => {
    const empresa = await tx.empresa.upsert({
      where: { nit: esc.nit },
      create: {
        razonSocial: esc.razonSocial,
        nit: esc.nit,
        numeroPatronal: esc.numeroPatronal,
        tipoEmpleador: 'PUBLICO',
        regionalPatronal: 'La Paz',
        direccion: esc.direccion,
        telefono: esc.telefono,
        correoOficial: esc.correoOficial,
        celularOficial: esc.celularOficial,
        correoNotificaciones: esc.correoOficial,
        celularNotificaciones: esc.celularOficial,
        sector: esc.sector,
        estado: 'alta',
        fechaAfiliacion: fechaAfil,
      },
      update: {
        razonSocial: esc.razonSocial,
        numeroPatronal: esc.numeroPatronal,
        tipoEmpleador: 'PUBLICO',
        regionalPatronal: 'La Paz',
        direccion: esc.direccion,
        telefono: esc.telefono,
        correoOficial: esc.correoOficial,
        celularOficial: esc.celularOficial,
        correoNotificaciones: esc.correoOficial,
        celularNotificaciones: esc.celularOficial,
        sector: esc.sector,
        estado: 'alta',
      },
    });

    await tx.accesoPortal.upsert({
      where: { empresaId: empresa.id },
      create: {
        empresaId: empresa.id,
        numeroPatronal: esc.numeroPatronal,
        passwordHash,
        debeCambiarPassword: false,
        activo: true,
        version: 1,
      },
      update: {
        numeroPatronal: esc.numeroPatronal,
        passwordHash,
        debeCambiarPassword: false,
        activo: true,
      },
    });

    let trabajadoresActivos = 0;
    for (const t of esc.trabajadores) {
      let persona = await tx.persona.findFirst({
        where: { tipoDocumento: 'CI', numeroDocumento: t.ci },
        include: { domicilioZona: true },
      });

      if (!persona) {
        const dataP = {
          tipoDocumento: 'CI',
          numeroDocumento: t.ci,
          lugarExpedicion: 'LP',
          nombres: t.nombres,
          primerApellido: t.primerApellido,
          segundoApellido: t.segundoApellido,
          fechaNacimiento: new Date(`${t.fechaNac}T00:00:00.000Z`),
          sexo: t.sexo,
          nacionalidad: 'Boliviana',
          estadoIdentidad: 'PENDIENTE',
          ...(sedeId ? { establecimientoId: sedeId } : {}),
        };
        dataP.matricula = await generarMatriculaUnica(dataP, m => matriculaTomada(m, tx));
        persona = await tx.persona.create({ data: dataP, include: { domicilioZona: true } });
      } else if (sedeId && persona.establecimientoId !== sedeId) {
        persona = await tx.persona.update({
          where: { id: persona.id },
          data: { establecimientoId: sedeId },
          include: { domicilioZona: true },
        });
      }

      if (sedeId && persona.domicilioZona && persona.domicilioZona.sedeId !== sedeId) {
        await tx.personaZona.update({
          where: { personaId: persona.id },
          data: { sedeId },
        });
      }

      const afilExistente = await tx.afiliacion.findFirst({
        where: { personaId: persona.id, empleadorId: empresa.id, fechaFin: null },
        select: { id: true, sedeId: true, estado: true },
      });

      if (!afilExistente) {
        await tx.afiliacion.create({
          data: {
            personaId: persona.id,
            empleadorId: empresa.id,
            numeroPatronal: esc.numeroPatronal,
            enteGestor: 'CSCYRA',
            condicion: 'TRABAJADOR',
            regional: 'La Paz',
            ...(sedeId ? { sedeId } : {}),
            cargo: t.cargo,
            modalidadContrato: t.modalidad,
            totalGanado: t.totalGanado,
            fechaInicio: fechaAfil,
            fechaIngresoTrabajo: fechaAfil,
            estado: 'ACTIVA',
            motivo: 'Cuenta demo sector público (SIGEP)',
          },
        });
      } else {
        await tx.afiliacion.update({
          where: { id: afilExistente.id },
          data: {
            ...(sedeId ? { sedeId } : {}),
            numeroPatronal: esc.numeroPatronal,
            cargo: t.cargo,
            modalidadContrato: t.modalidad,
            totalGanado: t.totalGanado,
            estado: 'ACTIVA',
          },
        });
      }
      trabajadoresActivos += 1;
    }

    return { empresa, trabajadoresActivos };
  });
}

async function main() {
  console.log('=== Preparación de Cuentas Demo Públicas (SIGEP + Portal) ===');

  const sede = await resolverSedeSopocachi();
  if (!sede) {
    throw new Error('No se encontró ningún establecimiento de Regional La Paz / Sopocachi en la BD.');
  }
  console.log(`Sede seleccionada dinámicamente: [id=${sede.id}] ${sede.nombre}`);

  const passwordHash = await bcrypt.hash(CLAVE_DEMO, 10);
  const filasResumen = [];

  for (const esc of ESCENARIOS_PUBLICOS) {
    const { empresa, trabajadoresActivos } = await prepararEmpresaPublica(esc, passwordHash, sede.id);
    const totalAfilActivas = await prisma.afiliacion.count({
      where: { empleadorId: empresa.id, estado: 'ACTIVA', fechaFin: null, sedeId: sede.id },
    });
    filasResumen.push({
      ID: empresa.id,
      Patronal: esc.numeroPatronal,
      NIT: esc.nit,
      RazonSocial: esc.razonSocial,
      Tipo: empresa.tipoEmpleador,
      Clave: CLAVE_DEMO,
      SedeID: sede.id,
      Trabajadores: `${totalAfilActivas}/${trabajadoresActivos}`,
    });
  }

  console.log('\n=== Resumen de cuentas demo públicas ===');
  console.table(filasResumen);

  const totalEmpresas = await prisma.empresa.count();
  const totalPersonasPublicas = await prisma.persona.count({
    where: {
      numeroDocumento: { in: ESCENARIOS_PUBLICOS.flatMap(e => e.trabajadores.map(t => t.ci)) },
    },
  });
  console.log(`Total empresas en BD: ${totalEmpresas} (solo se tocaron: ${PATRONALES_DEMO.join(', ')})`);
  console.log(`Total personas demo públicas en BD: ${totalPersonasPublicas} (esperado: 9)`);
}

main()
  .catch(err => {
    console.error('[DEMO-PUBLICAS] Error:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
