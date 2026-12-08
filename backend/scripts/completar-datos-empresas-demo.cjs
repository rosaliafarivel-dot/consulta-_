'use strict';

const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const prisma = require('../src/config/prisma-client');

/**
 * Completa de forma idempotente los campos faltantes (null, vacío o '00000000')
 * de las empresas existentes en BD para fines de pruebas locales.
 * No sobrescribe datos ya poblados.
 */
const DATOS_POR_EMPRESA = {
  1: {
    correoOficial: 'rrhh.minera@demo.example',
    correoNotificaciones: 'notificaciones.minera@demo.example',
    correoRepresentante: 'gerencia.minera@demo.example',
    representanteLegal: 'ING. ROBERTO CHAVEZ QUISPE',
    empleadoContacto: 'LIC. MARIANA TORREZ LOPEZ',
    seprec: 'SEPREC-LP-100001',
    nroResolucionAsuss: 'ASUSS-RES-001/2026',
    fechaConstitucion: new Date('2015-03-18T00:00:00.000Z'),
    fechaEmisionLicencia: new Date('2024-02-10T00:00:00.000Z'),
  },
  2: {
    correoOficial: 'rrhh.textiles@demo.example',
    correoNotificaciones: 'notificaciones.textiles@demo.example',
    correoRepresentante: 'gerencia.textiles@demo.example',
    representanteLegal: 'LIC. FERNANDO SALAZAR MENDEZ',
    empleadoContacto: 'LIC. PAOLA CLAROS VARGAS',
    seprec: 'SEPREC-CB-200002',
    nroResolucionAsuss: 'ASUSS-RES-002/2026',
    fechaConstitucion: new Date('2017-06-22T00:00:00.000Z'),
    fechaEmisionLicencia: new Date('2024-04-12T00:00:00.000Z'),
  },
  3: {
    correoOficial: 'rrhh.agropecuaria@demo.example',
    correoNotificaciones: 'notificaciones.agropecuaria@demo.example',
    correoRepresentante: 'gerencia.agropecuaria@demo.example',
    representanteLegal: 'ING. JORGE VACA DIEZ',
    empleadoContacto: 'LIC. CLAUDIA RIBERA JUSTINIANO',
    seprec: 'SEPREC-SC-300003',
    nroResolucionAsuss: 'ASUSS-RES-003/2026',
    fechaConstitucion: new Date('2016-09-14T00:00:00.000Z'),
    fechaEmisionLicencia: new Date('2024-05-20T00:00:00.000Z'),
  },
  4: {
    seprec: 'SEPREC-LP-400004',
    fechaConstitucion: new Date('2019-11-05T00:00:00.000Z'),
  },
  5: {
    correoOficial: 'rrhh.altiplanoqa@demo.example',
    correoNotificaciones: 'notificaciones.altiplanoqa@demo.example',
    correoRepresentante: 'gerencia.altiplanoqa@demo.example',
    telefono: '22901005',
    celularOficial: '71901005',
    celularNotificaciones: '+591 71901005',
    telefonoRepresentante: '71901005',
    seprec: 'SEPREC-LP-500005',
    nroResolucionAsuss: 'ASUSS-RES-005/2026',
    fechaConstitucion: new Date('2021-01-25T00:00:00.000Z'),
  },
  7: {
    correoNotificaciones: 'notificaciones.syc@demo.example',
    correoRepresentante: 'representante.syc@demo.example',
    seprec: 'SEPREC-LP-700007',
    fechaConstitucion: new Date('2022-04-11T00:00:00.000Z'),
  },
  8: {
    seprec: 'SEPREC-LP-800008',
    nroResolucionAsuss: 'ASUSS-RES-008/2026',
    fechaConstitucion: new Date('2018-07-09T00:00:00.000Z'),
    fechaEmisionLicencia: new Date('2024-03-01T00:00:00.000Z'),
  },
  9: {
    seprec: 'SEPREC-LP-900009',
    nroResolucionAsuss: 'ASUSS-RES-009/2026',
    fechaConstitucion: new Date('2019-02-19T00:00:00.000Z'),
    fechaEmisionLicencia: new Date('2024-06-15T00:00:00.000Z'),
  },
  10: {
    seprec: 'SEPREC-LP-100010',
    nroResolucionAsuss: 'ASUSS-RES-010/2026',
    fechaConstitucion: new Date('2014-05-01T00:00:00.000Z'),
    fechaEmisionLicencia: new Date('2024-01-20T00:00:00.000Z'),
  },
  11: {
    seprec: 'SEPREC-TJ-110011',
    nroResolucionAsuss: 'ASUSS-RES-011/2026',
    fechaConstitucion: new Date('2016-10-12T00:00:00.000Z'),
    fechaEmisionLicencia: new Date('2024-07-08T00:00:00.000Z'),
  },
  12: {
    seprec: 'SEPREC-SC-120012',
    nroResolucionAsuss: 'ASUSS-RES-012/2026',
    fechaConstitucion: new Date('2020-08-24T00:00:00.000Z'),
    fechaEmisionLicencia: new Date('2024-09-10T00:00:00.000Z'),
  },
};

function estaVacio(valor) {
  return valor === null || valor === undefined || String(valor).trim() === '' || String(valor).trim() === '00000000';
}

async function main() {
  const empresas = await prisma.empresa.findMany({ orderBy: { id: 'asc' } });
  let totalActualizadas = 0;

  for (const emp of empresas) {
    const plantilla = DATOS_POR_EMPRESA[emp.id];
    const patch = {};

    if (plantilla) {
      for (const [campo, valor] of Object.entries(plantilla)) {
        if (estaVacio(emp[campo])) {
          patch[campo] = valor;
        }
      }
    } else {
      // Respaldo genérico si hubiera otra empresa en BD
      const slug = `emp${emp.id}`;
      const generico = {
        correoOficial: `rrhh.${slug}@demo.example`,
        correoNotificaciones: `notificaciones.${slug}@demo.example`,
        correoRepresentante: `gerencia.${slug}@demo.example`,
        representanteLegal: `REPRESENTANTE DEMO ${emp.id}`,
        empleadoContacto: `CONTACTO DEMO ${emp.id}`,
      };
      for (const [campo, valor] of Object.entries(generico)) {
        if (estaVacio(emp[campo])) patch[campo] = valor;
      }
    }

    const campos = Object.keys(patch);
    if (campos.length > 0) {
      await prisma.empresa.update({ where: { id: emp.id }, data: patch });
      totalActualizadas++;
      console.log(`Empresa #${emp.id} (${emp.razonSocial}): completados ${campos.length} campos -> ${campos.join(', ')}`);
    } else {
      console.log(`Empresa #${emp.id} (${emp.razonSocial}): sin campos faltantes`);
    }
  }

  console.log(`Listo. Empresas actualizadas: ${totalActualizadas}/${empresas.length}`);
}

main()
  .catch((err) => {
    console.error('Error completando datos de empresas:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
