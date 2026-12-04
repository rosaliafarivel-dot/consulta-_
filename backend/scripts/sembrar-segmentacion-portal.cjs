const assert = require('node:assert/strict');
const path = require('node:path');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const { comprobarBaseQa, leerAccesos } = require('./portal-qa-accesos.cjs');

require('dotenv').config({ path: path.join(__dirname, '../.env') });

comprobarBaseQa(process.env.DATABASE_URL);
const accesos = leerAccesos(true);

const prisma = new PrismaClient();
const empresas = [
  { codigo: '9801', nombre: 'Instituto Público Ficticio de Vialidad QA', tipo: 'PUBLICO' },
  { codigo: '9802', nombre: 'Agencia Pública Ficticia de Caminos QA', tipo: 'PUBLICO' },
  { codigo: '9803', nombre: 'Servicios Privados Ficticios de Caminos QA', tipo: 'PRIVADO' },
];

async function sembrar() {
  const periodo = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit',
  }).format(new Date());
  const inicio = new Date(`${periodo}-01T00:00:00Z`);
  inicio.setUTCMonth(inicio.getUTCMonth() - 1);

  for (const { codigo, nombre, tipo } of empresas) {
    const nit = `990000${codigo}`;
    const numeroPatronal = `900-01-${codigo}`;
    const contrasena = accesos[numeroPatronal];
    const passwordHash = await bcrypt.hash(contrasena, 12);
    await prisma.$transaction(async (tx) => {
      const existente = await tx.empresa.findUnique({ where: { nit } });
      if (existente) {
        assert(existente.razonSocial === nombre && existente.tipoEmpleador === tipo
          && existente.numeroPatronal === numeroPatronal, `Ficha QA en conflicto para el NIT ${nit}.`);
        const acceso = await tx.accesoPortal.findUnique({ where: { empresaId: existente.id } });
        assert(acceso?.activo && acceso.numeroPatronal === numeroPatronal
          && await bcrypt.compare(contrasena, acceso.passwordHash),
        `La credencial QA de ${numeroPatronal} fue modificada.`);
        return;
      }

      const empresa = await tx.empresa.create({ data: {
        razonSocial: nombre, nit, numeroPatronal, tipoEmpleador: tipo,
        sector: 'SERVICIOS', regionalPatronal: '01', estado: 'alta',
        direccion: 'Domicilio ficticio QA', telefono: '00000000',
        representanteLegal: 'Representante Ficticio QA',
        fechaEmisionLicencia: inicio, fechaAfiliacion: inicio,
      } });
      const persona = await tx.persona.create({ data: {
        numeroDocumento: `99${codigo}`, lugarExpedicion: 'LP', nombres: 'Dependiente Ficticio',
        primerApellido: 'Pruebas', segundoApellido: 'Portal', sexo: 'M',
        fechaNacimiento: new Date('1990-05-12'), nacionalidad: 'Bolivia',
      } });
      await tx.afiliacion.create({ data: {
        personaId: persona.id, empleadorId: empresa.id, numeroPatronal,
        enteGestor: 'CSCyRA', condicion: 'TRABAJADOR', estado: 'ACTIVA',
        fechaInicio: inicio, totalGanado: 4500, cargo: 'Administrativo QA', regional: 'LA PAZ',
        motivo: 'Afiliación ficticia de pruebas del Portal',
      } });
      await tx.accesoPortal.create({ data: {
        empresaId: empresa.id, numeroPatronal, passwordHash, debeCambiarPassword: false,
      } });
    });
    console.log(`${numeroPatronal} | ${tipo} | ${nombre}`);
  }
}

sembrar().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
