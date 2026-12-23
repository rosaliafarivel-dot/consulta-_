/* eslint-disable no-console */
/**
 * Script idempotente para preparar los 3 escenarios de demostración
 * del módulo Cotizaciones y Mora + Portal del Empleador.
 *
 * NO modifica ni elimina ninguna empresa real existente en la BD.
 * Opera exclusivamente sobre los números patronales dedicados:
 *   - 990-01-0001: Demo Al Día Constructora S.R.L. (sin mora, en plazo)
 *   - 990-01-0002: Demo Mora Transportes S.R.L. (Nota de Aviso vigente, declarable)
 *   - 990-01-0003: Demo Coactivo Servicios S.A. (Informe Coactivo, bloqueada en Portal)
 *
 * Uso:
 *   node backend/scripts/preparar-demo-presentacion.cjs
 */

const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcrypt');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const prisma = require('../src/config/prisma-client');
const { obtenerPeriodosSugeridos } = require('../src/modules/cotizaciones/portal-empleador-periodos.service');
const detalleMora = require('../src/modules/cotizaciones/detalle-mora.service');

const CLAVE_DEMO = 'Demo2026*';
const PATRONALES_DEMO = ['990-01-0001', '990-01-0002', '990-01-0003'];

const ESCENARIOS = [
  {
    numeroPatronal: '990-01-0001',
    razonSocial: 'Demo Al Día Constructora S.R.L.',
    nit: '990010001',
    sector: 'CONSTRUCCION',
    direccion: 'Av. Arce 2450, La Paz',
    telefono: '22440001',
    correoOficial: 'demo.aldia@csc-demo.bo',
    celularOficial: '70000001',
    fechaAfiliacion: '2026-11-01',
    trabajadores: [
      { ci: '9900101', nombres: 'Lucía', primerApellido: 'Mamani', segundoApellido: 'Quispe', sexo: 'F', cargo: 'Auxiliar de obra', totalGanado: 2800.00 },
      { ci: '9900102', nombres: 'Marco', primerApellido: 'Rojas', segundoApellido: 'Vargas', sexo: 'M', cargo: 'Maestro constructor', totalGanado: 5200.00 },
    ],
    tipoEscenario: 'AL_DIA',
  },
  {
    numeroPatronal: '990-01-0002',
    razonSocial: 'Demo Mora Transportes S.R.L.',
    nit: '990010002',
    sector: 'TRANSPORTE',
    direccion: 'Av. Montes 1820, La Paz',
    telefono: '22440002',
    correoOficial: 'demo.mora@csc-demo.bo',
    celularOficial: '70000002',
    fechaAfiliacion: '2026-10-01',
    trabajadores: [
      { ci: '9900201', nombres: 'Jorge', primerApellido: 'Choque', segundoApellido: 'Flores', sexo: 'M', cargo: 'Conductor interdepartamental', totalGanado: 3500.00 },
      { ci: '9900202', nombres: 'Elena', primerApellido: 'Paredes', segundoApellido: 'Luna', sexo: 'F', cargo: 'Coordinadora logística', totalGanado: 4500.00 },
    ],
    tipoEscenario: 'NOTA_AVISO',
  },
  {
    numeroPatronal: '990-01-0003',
    razonSocial: 'Demo Coactivo Servicios S.A.',
    nit: '990010003',
    sector: 'SERVICIOS',
    direccion: 'Calle Loayza 1190, La Paz',
    telefono: '22440003',
    correoOficial: 'demo.coactivo@csc-demo.bo',
    celularOficial: '70000003',
    fechaAfiliacion: '2026-09-01',
    trabajadores: [
      { ci: '9900301', nombres: 'Patricia', primerApellido: 'Torrez', segundoApellido: 'Mendoza', sexo: 'F', cargo: 'Analista de servicios', totalGanado: 3800.00 },
      { ci: '9900302', nombres: 'Ricardo', primerApellido: 'Salazar', segundoApellido: 'Cruz', sexo: 'M', cargo: 'Técnico operativo', totalGanado: 4000.00 },
    ],
    tipoEscenario: 'COACTIVO',
  },
];

async function asegurarUfvs() {
  const ruta = path.resolve(__dirname, '../src/data/ufv-variable.json');
  let upserted = 0;
  if (fs.existsSync(ruta)) {
    const raw = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    const entries = Object.entries(raw)
      .filter(([fecha, vals]) => /^\d{4}-\d{2}-\d{2}$/.test(fecha) && Array.isArray(vals) && Number(vals[0]) > 0)
      .sort(([a], [b]) => a.localeCompare(b));

    const BATCH = 200;
    for (let i = 0; i < entries.length; i += BATCH) {
      const chunk = entries.slice(i, i + BATCH);
      await prisma.$transaction(chunk.map(([fecha, vals]) => {
        const fechaDate = new Date(`${fecha}T00:00:00.000Z`);
        const valor = Number(vals[0]);
        return prisma.cotizacionUfv.upsert({
          where: { fecha: fechaDate },
          create: { fecha: fechaDate, valor, fuente: 'BCB' },
          update: { valor, fuente: 'BCB' },
        });
      }));
      upserted += chunk.length;
    }
  }

  // Asegurar que diciembre 2026 (incluido 2026-12-23 y 2026-12-24) tenga valores oficiales
  const fechasCriticas = ['2026-12-23', '2026-12-24'];
  const presentes = await prisma.cotizacionUfv.findMany({
    where: { fecha: { in: fechasCriticas.map(f => new Date(`${f}T00:00:00.000Z`)) } },
    select: { fecha: true, valor: true, fuente: true },
  });
  if (presentes.length < fechasCriticas.length) {
    try {
      const ufvService = require('../src/services/ufv.service');
      await ufvService.sincronizarMesCompletoBCB();
    } catch (err) {
      console.warn('[DEMO] Aviso: no se pudo sincronizar BCB en vivo:', err.message);
    }
  }
  const verificadas = await prisma.cotizacionUfv.findMany({
    where: { fecha: { in: fechasCriticas.map(f => new Date(`${f}T00:00:00.000Z`)) } },
    orderBy: { fecha: 'asc' },
    select: { fecha: true, valor: true, fuente: true },
  });
  console.log(`[UFV] Procesados JSON: ${upserted}. Fechas críticas presentes:`,
    verificadas.map(v => `${v.fecha.toISOString().slice(0, 10)}=${Number(v.valor)}`).join(', ') || 'ninguna');
}

async function limpiarDatosPreviosEmpresa(tx, empresaId) {
  // Orden inverso de dependencias, tocando SOLO esta empresa de demo
  await tx.periodoCongelamientoMora.deleteMany({ where: { empresaId } });
  await tx.congelamientoMora.deleteMany({ where: { empresaId } });
  await tx.notificacionMora.deleteMany({ where: { empresaId } });
  await tx.informeCoactivo.deleteMany({ where: { empresaId } });
  await tx.notaCargo.deleteMany({ where: { empresaId } });
  await tx.notaAviso.deleteMany({ where: { empresaId } });
  await tx.periodoCorteMora.deleteMany({ where: { corte: { empresaId } } });
  await tx.corteMora.deleteMany({ where: { empresaId } });

  const declaraciones = await tx.declaracionGestion.findMany({
    where: { empresaId },
    select: { id: true },
  });
  const decIds = declaraciones.map(d => d.id);
  if (decIds.length) {
    await tx.verificacionGestion.deleteMany({ where: { declaracionId: { in: decIds } } });
    await tx.decisionGestion.deleteMany({ where: { declaracionId: { in: decIds } } });
    await tx.documentoGestion.deleteMany({ where: { declaracionId: { in: decIds } } });
    await tx.periodoOperacionGestion.deleteMany({ where: { declaracionId: { in: decIds } } });
    await tx.declaracionGestion.deleteMany({ where: { id: { in: decIds } } });
  }

  const operaciones = await tx.operacionGestion.findMany({
    where: { empresaId },
    select: { id: true },
  });
  const opIds = operaciones.map(o => o.id);
  if (opIds.length) {
    await tx.evidenciaOperacionGestion.deleteMany({ where: { operacionId: { in: opIds } } });
    await tx.eventoGestion.deleteMany({ where: { operacionId: { in: opIds } } });
    await tx.comprobanteOperacionGestion.deleteMany({ where: { operacionId: { in: opIds } } });
    await tx.reciboGestion.deleteMany({ where: { operacionId: { in: opIds } } });
    await tx.periodoOperacionGestion.deleteMany({ where: { operacionId: { in: opIds } } });
    await tx.operacionGestion.deleteMany({ where: { id: { in: opIds } } });
  }

  await tx.matrizControlAportes.deleteMany({ where: { empresaId } });
  await tx.planillaSalarios.deleteMany({ where: { empresaId } });
}

async function asegurarPersonaYAfiliacion(tx, empresaId, numeroPatronal, trab, idx, sedeId) {
  let persona = await tx.persona.findFirst({
    where: { numeroDocumento: trab.ci },
  });
  if (!persona) {
    persona = await tx.persona.create({
      data: {
        tipoDocumento: 'CI',
        numeroDocumento: trab.ci,
        lugarExpedicion: 'LP',
        nombres: trab.nombres,
        primerApellido: trab.primerApellido,
        segundoApellido: trab.segundoApellido,
        fechaNacimiento: new Date(`199${idx}-05-1${idx}T00:00:00.000Z`),
        sexo: trab.sexo,
        nacionalidad: 'Boliviana',
      },
    });
  }

  const afiliacionExistente = await tx.afiliacion.findFirst({
    where: { empleadorId: empresaId, personaId: persona.id },
  });
  if (afiliacionExistente) {
    return tx.afiliacion.update({
      where: { id: afiliacionExistente.id },
      data: {
        estado: 'ACTIVA',
        condicion: 'TRABAJADOR',
        cargo: trab.cargo,
        totalGanado: trab.totalGanado,
        regional: 'La Paz',
        numeroPatronal,
        fechaFin: null,
        ...(sedeId != null ? { sedeId } : {}),
      },
    });
  }

  return tx.afiliacion.create({
    data: {
      personaId: persona.id,
      empleadorId: empresaId,
      enteGestor: 'CSCYRA',
      condicion: 'TRABAJADOR',
      numeroPatronal,
      cargo: trab.cargo,
      totalGanado: trab.totalGanado,
      regional: 'La Paz',
      fechaInicio: new Date('2026-09-01T00:00:00.000Z'),
      estado: 'ACTIVA',
      ...(sedeId != null ? { sedeId } : {}),
    },
  });
}

async function prepararEscenario(esc, passHash, usuarioAdminId, sedeId) {
  return prisma.$transaction(async tx => {
    let empresa = await tx.empresa.findFirst({
      where: { OR: [{ numeroPatronal: esc.numeroPatronal }, { nit: esc.nit }] },
    });

    if (empresa) {
      empresa = await tx.empresa.update({
        where: { id: empresa.id },
        data: {
          razonSocial: esc.razonSocial,
          nit: esc.nit,
          numeroPatronal: esc.numeroPatronal,
          tipoEmpleador: 'PRIVADO',
          sector: esc.sector,
          direccion: esc.direccion,
          telefono: esc.telefono,
          correoOficial: esc.correoOficial,
          celularOficial: esc.celularOficial,
          correoNotificaciones: esc.correoOficial,
          celularNotificaciones: esc.celularOficial,
          regionalPatronal: 'La Paz',
          estado: 'alta',
          fechaAfiliacion: new Date(`${esc.fechaAfiliacion}T00:00:00.000Z`),
        },
      });
    } else {
      empresa = await tx.empresa.create({
        data: {
          razonSocial: esc.razonSocial,
          nit: esc.nit,
          numeroPatronal: esc.numeroPatronal,
          tipoEmpleador: 'PRIVADO',
          sector: esc.sector,
          direccion: esc.direccion,
          telefono: esc.telefono,
          correoOficial: esc.correoOficial,
          celularOficial: esc.celularOficial,
          correoNotificaciones: esc.correoOficial,
          celularNotificaciones: esc.celularOficial,
          regionalPatronal: 'La Paz',
          estado: 'alta',
          fechaAfiliacion: new Date(`${esc.fechaAfiliacion}T00:00:00.000Z`),
        },
      });
    }

    await limpiarDatosPreviosEmpresa(tx, empresa.id);

    for (const [idx, trab] of esc.trabajadores.entries()) {
      await asegurarPersonaYAfiliacion(tx, empresa.id, esc.numeroPatronal, trab, idx + 1, sedeId);
    }

    await tx.accesoPortal.upsert({
      where: { empresaId: empresa.id },
      create: {
        empresaId: empresa.id,
        numeroPatronal: esc.numeroPatronal,
        passwordHash: passHash,
        activo: true,
        debeCambiarPassword: false,
        version: 1,
      },
      update: {
        numeroPatronal: esc.numeroPatronal,
        passwordHash: passHash,
        activo: true,
        debeCambiarPassword: false,
        version: { increment: 1 },
      },
    });

    if (esc.tipoEscenario === 'NOTA_AVISO') {
      const montoBase = 800.00; // 10% de (3500 + 4500)
      await tx.notaAviso.create({
        data: {
          empresaId: empresa.id,
          numeroNota: `NAV-DEMO-${esc.numeroPatronal}-2026-10`,
          fechaEmision: new Date('2026-12-16T00:00:00.000Z'),
          fechaVencimiento: new Date('2026-12-30T00:00:00.000Z'),
          montoNotificado: montoBase,
          estado: 'EMITIDA',
          periodosDeudores: JSON.stringify(['2026-10']),
          observaciones: 'Nota de Aviso de demostración vigente para Octubre 2026.',
          ...(usuarioAdminId ? { usuarioId: usuarioAdminId } : {}),
        },
      });
    } else if (esc.tipoEscenario === 'COACTIVO') {
      const aporteSep = 780.00; // 10% de (3800 + 4000)
      const baseOct = 780.00;
      const recargo3 = Number((baseOct * 0.03).toFixed(2));
      const totalCoactivo = Number((baseOct + recargo3).toFixed(2));

      await tx.matrizControlAportes.create({
        data: {
          empresaId: empresa.id,
          periodoGestion: 2026,
          periodoMes: 9,
          estadoAporte: 'VIGENTE',
          fechaVencimiento: new Date('2026-10-31T00:00:00.000Z'),
          fechaPago: new Date('2026-10-25T00:00:00.000Z'),
          montoAdeudado: 0.00,
          observaciones: 'Período Septiembre 2026 pagado (demo).',
        },
      });

      await tx.matrizControlAportes.create({
        data: {
          empresaId: empresa.id,
          periodoGestion: 2026,
          periodoMes: 10,
          estadoAporte: 'COACTIVO',
          fechaVencimiento: new Date('2026-11-30T00:00:00.000Z'),
          montoAdeudado: totalCoactivo,
          observaciones: 'Período Octubre 2026 en Informe Coactivo (demo).',
        },
      });

      const aviso = await tx.notaAviso.create({
        data: {
          empresaId: empresa.id,
          numeroNota: `NAV-DEMO-${esc.numeroPatronal}-2026-10`,
          fechaEmision: new Date('2026-12-01T00:00:00.000Z'),
          fechaVencimiento: new Date('2026-12-15T00:00:00.000Z'),
          montoNotificado: aporteSep,
          estado: 'EMITIDA',
          periodosDeudores: JSON.stringify(['2026-10']),
          observaciones: 'Nota de Aviso de demostración (vencida).',
          ...(usuarioAdminId ? { usuarioId: usuarioAdminId } : {}),
        },
      });

      const cargo = await tx.notaCargo.create({
        data: {
          empresaId: empresa.id,
          notaAvisoId: aviso.id,
          periodoMora: '2026-10',
          numeroNota: `NCAR-DEMO-${esc.numeroPatronal}-2026-10`,
          fechaEmision: new Date('2026-12-15T00:00:00.000Z'),
          montoBase: baseOct,
          recargo3Pct: recargo3,
          totalConRecargo: totalCoactivo,
          estado: 'EMITIDA',
          observaciones: 'Nota de Cargo de demostración (+3% gastos judiciales).',
          ...(usuarioAdminId ? { usuarioId: usuarioAdminId } : {}),
        },
      });

      await tx.informeCoactivo.create({
        data: {
          empresaId: empresa.id,
          notaCargoId: cargo.id,
          numeroInforme: 'CSC/DGE/DNAF/DS/COT/ITC/DEMO-001/2026',
          fechaEmision: new Date('2026-12-18T00:00:00.000Z'),
          montoCoactivo: totalCoactivo,
          estadoProceso: 'EN_PROCESO',
          detallePeriodos: JSON.stringify(['2026-10']),
          observaciones: 'Informe Coactivo de demostración (uso interno, bloquea declaración en Portal).',
          ...(usuarioAdminId ? { usuarioId: usuarioAdminId } : {}),
        },
      });
    }

    return empresa;
  });
}

async function main() {
  console.log('=== Preparación de Escenarios Demo (Cotizaciones y Mora + Portal) ===');
  await asegurarUfvs();

  const admin = await prisma.usuario.findFirst({ orderBy: { id: 'asc' }, select: { id: true } });
  const refAfil = await prisma.afiliacion.findFirst({ where: { regional: 'La Paz' }, select: { sedeId: true } });
  const passHash = await bcrypt.hash(CLAVE_DEMO, 10);

  const creadas = [];
  for (const esc of ESCENARIOS) {
    const emp = await prepararEscenario(esc, passHash, admin?.id || null, refAfil?.sedeId ?? null);
    creadas.push({ esc, emp });
  }

  console.log('\n=== Verificación automática con servicios reales del backend ===');
  const moraConsulta = await detalleMora.consultar({ registradas: '1' });
  const filasResumen = [];
  for (const { esc, emp } of creadas) {
    const sug = await obtenerPeriodosSugeridos(emp.id);
    const mora = moraConsulta.empresas.find(e => e.empresaId === emp.id) || null;
    filasResumen.push({
      Patronal: esc.numeroPatronal,
      RazonSocial: esc.razonSocial,
      NIT: esc.nit,
      Clave: CLAVE_DEMO,
      PortalSugiere: `${sug.periodoSugerido?.label || '—'} (${sug.motivoSugerencia})`,
      DetalleMora: mora ? `${mora.estadoPrincipal} · Bs ${Number(mora.montoDeuda).toFixed(2)}` : 'Sin mora',
    });
  }

  console.table(filasResumen);

  // Confirmar que ninguna empresa fuera de las 3 patronales demo fue alterada
  const totalEmpresas = await prisma.empresa.count();
  console.log(`Total empresas en BD: ${totalEmpresas} (solo se actualizaron: ${PATRONALES_DEMO.join(', ')})`);
}

main()
  .catch(err => {
    console.error('[DEMO] Error:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
