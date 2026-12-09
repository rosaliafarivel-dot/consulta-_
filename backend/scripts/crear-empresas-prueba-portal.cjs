'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, randomUUID } = require('node:crypto');
const bcrypt = require('bcrypt');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const prisma = require('../src/config/prisma-client');
const cotizacionesService = require('../src/modules/cotizaciones/cotizaciones.service');
const portalPeriodos = require('../src/modules/cotizaciones/portal-empleador-periodos.service');
const detalleMora = require('../src/modules/cotizaciones/detalle-mora.service');
const { generarNumeroInformeCoactivo } = require('../src/modules/cotizaciones/correlativo-informe-coactivo');
const recibos = require('../src/modules/gestion-planillas/recibos');
const gestionService = require('../src/modules/gestion-planillas/gestion.service');
const { fechaObligacion } = require('../src/services/liquidacion-portal');
const { accesoEmpresa } = (() => {
  try { return { accesoEmpresa: require('../src/modules/gestion-planillas/acceso-portal') }; }
  catch { return {}; }
})();

const RUTA_ACCESOS = path.resolve(__dirname, '../../.local/portal-pruebas-accesos.json');

function comprobarBaseLocal(url) {
  const destino = new URL(url);
  if (process.env.NODE_ENV === 'production' || !['127.0.0.1', 'localhost', '[::1]'].includes(destino.hostname)) {
    throw new Error('Este script solo puede ejecutarse contra una base de datos local.');
  }
}

function cargarOCrearCredenciales(definiciones) {
  let existentes = [];
  if (fs.existsSync(RUTA_ACCESOS)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(RUTA_ACCESOS, 'utf8'));
      if (Array.isArray(parsed)) existentes = parsed;
    } catch {
      existentes = [];
    }
  }
  const porPatronal = new Map(existentes.map(e => [e.numeroPatronal, e]));
  const clavePorDefecto = process.env.PORTAL_PRUEBA_CLAVE || '12345678';
  const salida = definiciones.map(def => {
    const previa = porPatronal.get(def.numeroPatronal);
    const contrasena = (typeof previa?.contrasena === 'string' && previa.contrasena.length >= 8)
      ? previa.contrasena
      : clavePorDefecto;
    return { numeroPatronal: def.numeroPatronal, nit: def.nit, contrasena };
  });
  fs.mkdirSync(path.dirname(RUTA_ACCESOS), { recursive: true });
  fs.writeFileSync(RUTA_ACCESOS, JSON.stringify(salida, null, 2), { mode: 0o600 });
  return new Map(salida.map(c => [c.numeroPatronal, c.contrasena]));
}

const DEFINICIONES = [
  {
    clave: 'COACTIVO',
    nit: '9901010011',
    numeroPatronal: '910-01-0001',
    razonSocial: 'Constructora Andina Coactivo S.R.L. (Prueba)',
    sector: 'CONSTRUCCION',
    representanteLegal: 'ING. MARCO ANTONIO QUISPE MAMANI',
    mesesPagados: [5],
    mesesCoactivos: [6, 7, 8, 9],
    mesesMoraSinPlanilla: [],
    mesPendientePago: null,
    trabajadores: [
      { ci: '9510011', exp: 'LP', nombres: 'CARLOS EDUARDO', ap1: 'MAMANI', ap2: 'QUISPE', nac: '1984-04-10', sexo: 'M', matricula: '84-0410-MQC', cargo: 'RESIDENTE DE OBRA', hb: 9500, bonoAnt: 500 },
      { ci: '9510012', exp: 'LP', nombres: 'ROSA MARIBEL', ap1: 'CONDORI', ap2: 'APAZA', nac: '1990-08-21', sexo: 'F', matricula: '90-5821-CAR', cargo: 'ADMINISTRADORA', hb: 6500, bonoAnt: 300 },
      { ci: '9510013', exp: 'LP', nombres: 'LUIS MIGUEL', ap1: 'CHOQUE', ap2: 'FLORES', nac: '1995-01-15', sexo: 'M', matricula: '95-0115-CFL', cargo: 'AUXILIAR DE OBRA', hb: 2800, bonoAnt: 0 },
    ],
  },
  {
    clave: 'MORA_1_MES',
    nit: '9901010022',
    numeroPatronal: '910-01-0002',
    razonSocial: 'Comercial Altiplano Mora 1 Mes S.R.L. (Prueba)',
    sector: 'COMERCIO',
    representanteLegal: 'LIC. PATRICIA ELENA VARGAS TORREZ',
    mesesPagados: [5, 6, 7, 8, 9],
    mesesCoactivos: [],
    mesesMoraSinPlanilla: [10],
    mesPendientePago: null,
    trabajadores: [
      { ci: '9520021', exp: 'LP', nombres: 'JAVIER ALBERTO', ap1: 'VARGAS', ap2: 'TORREZ', nac: '1986-02-11', sexo: 'M', matricula: '86-0211-VTJ', cargo: 'GERENTE COMERCIAL', hb: 8800, bonoAnt: 400 },
      { ci: '9520022', exp: 'LP', nombres: 'CLAUDIA LORENA', ap1: 'MENDOZA', ap2: 'RIVERA', nac: '1991-10-03', sexo: 'F', matricula: '91-6003-MRC', cargo: 'CONTADORA', hb: 5600, bonoAnt: 200 },
      { ci: '9520023', exp: 'LP', nombres: 'DIEGO FERNANDO', ap1: 'TICONA', ap2: 'LUNA', nac: '1996-07-19', sexo: 'M', matricula: '96-0719-TLD', cargo: 'AUXILIAR DE VENTAS', hb: 2900, bonoAnt: 0 },
    ],
  },
  {
    clave: 'AL_DIA_PAGO_PENDIENTE',
    nit: '9901010033',
    numeroPatronal: '910-01-0003',
    razonSocial: 'Servicios Digitales Horizonte S.R.L. (Prueba)',
    sector: 'TECNOLOGIA Y SERVICIOS',
    representanteLegal: 'ING. VALERIA SOFIA ROJAS ARCE',
    mesesPagados: [5, 6, 7, 8, 9, 10],
    mesesCoactivos: [],
    mesesMoraSinPlanilla: [],
    mesPendientePago: 11,
    trabajadores: [
      { ci: '9530031', exp: 'LP', nombres: 'VALERIA SOFIA', ap1: 'ROJAS', ap2: 'ARCE', nac: '1988-06-14', sexo: 'F', matricula: '88-5614-RAV', cargo: 'DIRECTORA DE PROYECTOS', hb: 10500, bonoAnt: 600 },
      { ci: '9530032', exp: 'LP', nombres: 'ANDRES FELIPE', ap1: 'CAMACHO', ap2: 'SALAZAR', nac: '1992-09-25', sexo: 'M', matricula: '92-0925-CSA', cargo: 'DESARROLLADOR SENIOR', hb: 7200, bonoAnt: 300 },
      { ci: '9530033', exp: 'LP', nombres: 'PAOLA ANDREA', ap1: 'ZEBALLOS', ap2: 'PAZ', nac: '1997-03-08', sexo: 'F', matricula: '97-5308-ZPP', cargo: 'SOPORTE OPERATIVO', hb: 3000, bonoAnt: 0 },
    ],
  },
];

function construirTrabajadoresPayload(trabajadores, mes) {
  return trabajadores.map(t => ({
    ci: `${t.ci} ${t.exp}`,
    apellidosNombres: `${t.ap1} ${t.ap2} ${t.nombres}`,
    cargo: t.cargo,
    fechaIngreso: '01/05/2026',
    diasPagados: 30,
    horasDia: t.hb < 3300 ? 4 : 8,
    sexo: t.sexo === 'F' ? 'M' : 'V',
    haberBasico: t.hb,
    bonoAntiguedad: t.bonoAnt,
    bonoProduccion: 0,
    bonoFrontera: 0,
    horasExtras: 0,
    dominicales: 0,
    otrosBonos: 0,
    rcIva: 0,
    otrosDescuentos: 0,
    tipoPersonal: 'PERMANENTE',
    periodoMes: mes,
  }));
}

function calcularAporteReferencia(trabajadores) {
  let total = 0;
  for (const t of trabajadores) {
    const tg = t.hb + t.bonoAnt;
    const difSmn = t.hb < 3300 ? (3300 - t.hb) : 0;
    total = Number((total + (tg + difSmn) * 0.1).toFixed(2));
  }
  return total;
}

async function asegurarTrabajadores(empresa, trabajadores, sedeId) {
  const personasIds = [];
  for (const t of trabajadores) {
    let persona = await prisma.persona.findFirst({ where: { tipoDocumento: 'CI', numeroDocumento: t.ci } });
    if (!persona) {
      persona = await prisma.persona.create({
        data: {
          establecimientoId: sedeId,
          tipoDocumento: 'CI',
          numeroDocumento: t.ci,
          lugarExpedicion: t.exp,
          nombres: t.nombres,
          primerApellido: t.ap1,
          segundoApellido: t.ap2,
          fechaNacimiento: new Date(`${t.nac}T00:00:00.000Z`),
          sexo: t.sexo,
          nacionalidad: 'Bolivia',
          estadoCivil: 'SOLTERO(A)',
          matricula: t.matricula,
          telefonoMovil: '70000000',
          direccion: 'La Paz, Bolivia (Dato sintético de prueba)',
          estadoIdentidad: 'VERIFICADA',
        },
      });
    }
    const afil = await prisma.afiliacion.findFirst({
      where: { personaId: persona.id, empleadorId: empresa.id, fechaFin: null },
    });
    if (!afil) {
      await prisma.afiliacion.create({
        data: {
          sedeId,
          personaId: persona.id,
          enteGestor: 'CSCyRA',
          empleadorId: empresa.id,
          condicion: 'TRABAJADOR',
          numeroPatronal: empresa.numeroPatronal,
          totalGanado: t.hb + t.bonoAnt,
          cargo: t.cargo,
          regional: 'LA PAZ',
          fechaInicio: new Date('2026-05-01T00:00:00.000Z'),
          estado: 'ACTIVA',
          motivo: 'ALTA PATRONAL PRUEBA PORTAL',
        },
      });
    }
    personasIds.push(persona.id);
  }
  return personasIds;
}

async function declararYAprobarMesHistorico(empresa, def, mes, pagadorPersonaId, admin) {
  const existente = await prisma.planillaSalarios.findUnique({
    where: { empresaId_periodoGestion_periodoMes: { empresaId: empresa.id, periodoGestion: 2026, periodoMes: mes } },
  });
  if (existente && existente.estado === 'APROBADA') return;

  const fechaLimite = fechaObligacion(2026, mes);
  const fechaPago = `${fechaLimite.slice(0, 8)}15`;
  const instantePago = new Date(`${fechaPago}T15:00:00.000Z`);
  const trabajadoresPayload = construirTrabajadoresPayload(def.trabajadores, mes);
  const periodoPayload = {
    gestion: 2026,
    mes,
    fechaPago,
    regionalMora: 'REGIONAL LA PAZ',
    tipoTramiteCot01: 'REGULAR',
    trabajadores: trabajadoresPayload,
  };

  if (!existente) {
    await cotizacionesService.declararPlanillaEnLineaPortal(empresa.id, periodoPayload);
  }

  await prisma.$transaction(async tx => {
    let planilla = await tx.planillaSalarios.findUniqueOrThrow({
      where: { empresaId_periodoGestion_periodoMes: { empresaId: empresa.id, periodoGestion: 2026, periodoMes: mes } },
      include: { detalles: true },
    });
    let d = await tx.declaracionGestion.findFirst({
      where: { planillaId: planilla.id },
      orderBy: [{ recibidoEn: 'desc' }, { id: 'desc' }],
    });

    if (!d) {
      const clave = randomUUID();
      const datosPortal = planilla.portalDatos;
      const codigo = planilla.codigoTramite;
      const totalAporte = Number(planilla.totalAporte);
      const total = Number(datosPortal.liquidacion.resultado.totalLiquidacionMora).toFixed(2);
      const periodoStr = `2026-${String(mes).padStart(2, '0')}`;

      planilla = await tx.planillaSalarios.update({
        where: { id: planilla.id },
        data: {
          fechaPresentacion: new Date(`${fechaPago}T00:00:00.000Z`),
          presentadaEn: instantePago,
          estado: 'PRESENTADA',
          clavePresentacion: clave,
        },
        include: { detalles: true },
      });

      d = await tx.declaracionGestion.create({
        data: {
          envioId: `PORTAL:${clave}`,
          codigo,
          planillaId: planilla.id,
          empresaId: empresa.id,
          periodo: periodoStr,
          recibidoEn: instantePago,
          diaPresentacion: fechaPago,
          fechaLimite,
          fueraPlazo: false,
          total,
          datos: JSON.parse(JSON.stringify({
            razonSocial: datosPortal.empresa.razonSocial,
            nit: datosPortal.empresa.nit,
            codigoPatronal: datosPortal.empresa.numeroPatronal,
            dependientes: planilla.numeroEmpleados,
            aporte: totalAporte.toFixed(2),
            complementarios: '0.00',
            recargos: '0.00',
            totalCalculado: total,
            creadoEn: planilla.creadoEn,
            presentadoEn: instantePago,
            horaPresentacionDisponible: true,
            horaRecepcionDisponible: true,
            fuente: 'Portal del Empleador',
            detalles: planilla.detalles,
            portal: datosPortal,
            inconsistencias: [],
            original: planilla,
          })),
        },
      });

      await tx.representantePagadorGestion.create({
        data: {
          declaracionId: d.id,
          version: 1,
          tipo: 'TRABAJADOR',
          personaId: pagadorPersonaId,
          nombre: def.representanteLegal,
          documento: def.trabajadores[0].ci,
          actor: `empleador-${empresa.id}`,
          fecha: instantePago,
        },
      });
    }

    if (d && d.estado !== 'APROBADA') {
      const importe = d.total.toFixed(2);
      const pago = { banco: 'Banco Unión S.A.', comprobante: `DEP-PRB-${empresa.id}-2026${String(mes).padStart(2, '0')}`, fechaPago, monto: importe };
      const decision = await tx.decisionGestion.create({
        data: {
          declaracionId: d.id,
          claveOperacion: `PAGO-${d.codigo}`,
          tipo: 'APROBADA',
          usuarioId: admin.id,
          funcionario: `${admin.nombre} ${admin.apellido}`,
          fecha: instantePago,
          motivo: 'Pago verificado en ventanilla (escenario de prueba Portal)',
          checklist: [],
        },
      });
      await tx.declaracionGestion.update({ where: { id: d.id }, data: { estado: 'APROBADA', pagoVerificado: pago } });
      await tx.planillaSalarios.update({ where: { id: planilla.id }, data: { estado: 'APROBADA' } });
      const recibo = await recibos.emitir(tx, { ...d, pagoVerificado: pago }, decision, decision.funcionario);
      await gestionService.regularizarMatriz(tx, d, fechaPago, recibo.numero, 2026, mes);
    }
  });
}

async function presentarMesPendientePago(empresa, def, mes, pagadorPersonaId) {
  const existente = await prisma.planillaSalarios.findUnique({
    where: { empresaId_periodoGestion_periodoMes: { empresaId: empresa.id, periodoGestion: 2026, periodoMes: mes } },
  });
  if (existente && existente.estado === 'PRESENTADA') return;

  const trabajadoresPayload = construirTrabajadoresPayload(def.trabajadores, mes);
  const periodoPayload = {
    gestion: 2026,
    mes,
    regionalMora: 'REGIONAL LA PAZ',
    tipoTramiteCot01: 'REGULAR',
    trabajadores: trabajadoresPayload,
  };
  const verif = await cotizacionesService.declararPlanillaEnLineaPortal(empresa.id, {
    accion: 'verificar',
    periodo: periodoPayload,
    seleccion: [periodoPayload],
    anteriores: [],
  });
  await cotizacionesService.declararPlanillaEnLineaPortal(empresa.id, {
    presentar: true,
    claveOperacion: randomUUID(),
    conformidad: true,
    representantePagador: { tipo: 'TRABAJADOR', personaId: pagadorPersonaId },
    periodos: [{ ...periodoPayload, verificacion: verif.verificacion }],
  });
}

async function configurarMoraYCoactivo(empresa, def, admin) {
  const aporteMes = calcularAporteReferencia(def.trabajadores);

  for (const mes of def.mesesMoraSinPlanilla) {
    const fVenc = fechaObligacion(2026, mes);
    await prisma.matrizControlAportes.upsert({
      where: { empresaId_periodoGestion_periodoMes: { empresaId: empresa.id, periodoGestion: 2026, periodoMes: mes } },
      update: { estadoAporte: 'EN_MORA', montoAdeudado: aporteMes, fechaVencimiento: new Date(`${fVenc}T00:00:00.000Z`) },
      create: {
        empresaId: empresa.id,
        periodoGestion: 2026,
        periodoMes: mes,
        estadoAporte: 'EN_MORA',
        fechaVencimiento: new Date(`${fVenc}T00:00:00.000Z`),
        montoAdeudado: aporteMes,
        observaciones: 'Mora de 1 mes (escenario de prueba Portal)',
      },
    });
  }

  if (def.mesesCoactivos.length) {
    const clavesCoactivas = def.mesesCoactivos.map(m => `2026-${String(m).padStart(2, '0')}`);
    for (const mes of def.mesesCoactivos) {
      const fVenc = fechaObligacion(2026, mes);
      await prisma.matrizControlAportes.upsert({
        where: { empresaId_periodoGestion_periodoMes: { empresaId: empresa.id, periodoGestion: 2026, periodoMes: mes } },
        update: { estadoAporte: 'COACTIVO', montoAdeudado: aporteMes, fechaVencimiento: new Date(`${fVenc}T00:00:00.000Z`) },
        create: {
          empresaId: empresa.id,
          periodoGestion: 2026,
          periodoMes: mes,
          estadoAporte: 'COACTIVO',
          fechaVencimiento: new Date(`${fVenc}T00:00:00.000Z`),
          montoAdeudado: aporteMes,
          observaciones: 'Período en proceso coactivo (escenario de prueba Portal)',
        },
      });
    }

    const totalBase = Number((aporteMes * def.mesesCoactivos.length).toFixed(2));
    const recargo3 = Number((totalBase * 0.03).toFixed(2));
    const numeroAviso = `NAV-PRB-${empresa.id}-2026`;
    const numeroCargo = `NCA-PRB-${empresa.id}-2026`;

    let aviso = await prisma.notaAviso.findUnique({ where: { numeroNota: numeroAviso } });
    if (!aviso) {
      aviso = await prisma.notaAviso.create({
        data: {
          empresaId: empresa.id,
          numeroNota: numeroAviso,
          fechaEmision: new Date('2026-11-10T00:00:00.000Z'),
          fechaVencimiento: new Date('2026-11-24T00:00:00.000Z'),
          montoNotificado: totalBase,
          estado: 'NOTIFICADA',
          periodosDeudores: JSON.stringify(clavesCoactivas),
          observaciones: 'Nota de Aviso de prueba previa a Nota de Cargo',
          usuarioId: admin.id,
        },
      });
    }

    let cargo = await prisma.notaCargo.findUnique({ where: { numeroNota: numeroCargo } });
    if (!cargo) {
      cargo = await prisma.notaCargo.create({
        data: {
          empresaId: empresa.id,
          notaAvisoId: aviso.id,
          periodoMora: clavesCoactivas[0],
          numeroNota: numeroCargo,
          fechaEmision: new Date('2026-11-27T00:00:00.000Z'),
          montoBase: totalBase,
          recargo3Pct: recargo3,
          totalConRecargo: Number((totalBase + recargo3).toFixed(2)),
          estado: 'NOTIFICADA',
          observaciones: 'Nota de Cargo de prueba previa a Informe Coactivo',
          usuarioId: admin.id,
        },
      });
    }

    const informeExistente = await prisma.informeCoactivo.findFirst({
      where: { empresaId: empresa.id, estadoProceso: { in: ['EN_PROCESO', 'SENTENCIA'] } },
    });
    if (!informeExistente) {
      const numeroInforme = await prisma.$transaction(tx => generarNumeroInformeCoactivo(tx, '2026-12-03'));
      await prisma.informeCoactivo.create({
        data: {
          empresaId: empresa.id,
          notaCargoId: cargo.id,
          numeroInforme,
          fechaEmision: new Date('2026-12-03T00:00:00.000Z'),
          montoCoactivo: Number((totalBase + recargo3).toFixed(2)),
          estadoProceso: 'EN_PROCESO',
          detallePeriodos: JSON.stringify(clavesCoactivas),
          observaciones: 'Informe de Proceso Coactivo activo (escenario de prueba Portal)',
          usuarioId: admin.id,
        },
      });
    }
  }
}

async function main() {
  comprobarBaseLocal(process.env.DATABASE_URL);
  const credenciales = cargarOCrearCredenciales(DEFINICIONES);
  const estab = await prisma.establecimiento.findFirst({ orderBy: { id: 'asc' } });
  const sedeId = estab?.id || 1;
  const admin = await prisma.usuario.findFirst({
    where: { estado: 'activo', rol: { codigo: 'admin' } },
    orderBy: { id: 'asc' },
  });
  if (!admin) throw new Error('No existe un usuario admin activo para emitir decisiones de prueba.');

  const resumen = [];

  for (const def of DEFINICIONES) {
    const contrasena = credenciales.get(def.numeroPatronal);
    const passwordHash = await bcrypt.hash(contrasena, 12);

    const empresa = await prisma.empresa.upsert({
      where: { nit: def.nit },
      update: {
        razonSocial: def.razonSocial,
        numeroPatronal: def.numeroPatronal,
        tipoEmpleador: 'PRIVADO',
        regionalPatronal: '01',
        sector: def.sector,
        estado: 'alta',
        representanteLegal: def.representanteLegal,
        empleadoContacto: def.representanteLegal,
        fechaAfiliacion: new Date('2026-05-01T00:00:00.000Z'),
        fechaConstitucion: new Date('2024-01-15T00:00:00.000Z'),
        fechaEmisionLicencia: new Date('2025-01-15T00:00:00.000Z'),
        correoOficial: `contacto.${def.nit}@demo.example`,
        correoNotificaciones: `notif.${def.nit}@demo.example`,
        correoRepresentante: `rep.${def.nit}@demo.example`,
        telefono: '22000000',
        celularOficial: '70000000',
        direccion: 'Av. 16 de Julio N° 100, La Paz',
      },
      create: {
        razonSocial: def.razonSocial,
        nit: def.nit,
        numeroPatronal: def.numeroPatronal,
        tipoEmpleador: 'PRIVADO',
        regionalPatronal: '01',
        sector: def.sector,
        estado: 'alta',
        representanteLegal: def.representanteLegal,
        empleadoContacto: def.representanteLegal,
        fechaAfiliacion: new Date('2026-05-01T00:00:00.000Z'),
        fechaConstitucion: new Date('2024-01-15T00:00:00.000Z'),
        fechaEmisionLicencia: new Date('2025-01-15T00:00:00.000Z'),
        correoOficial: `contacto.${def.nit}@demo.example`,
        correoNotificaciones: `notif.${def.nit}@demo.example`,
        correoRepresentante: `rep.${def.nit}@demo.example`,
        telefono: '22000000',
        celularOficial: '70000000',
        direccion: 'Av. 16 de Julio N° 100, La Paz',
      },
    });

    await prisma.accesoPortal.upsert({
      where: { empresaId: empresa.id },
      update: {
        numeroPatronal: def.numeroPatronal,
        passwordHash,
        debeCambiarPassword: false,
        activo: true,
      },
      create: {
        empresaId: empresa.id,
        numeroPatronal: def.numeroPatronal,
        passwordHash,
        debeCambiarPassword: false,
        activo: true,
      },
    });

    const personasIds = await asegurarTrabajadores(empresa, def.trabajadores, sedeId);

    for (const mes of def.mesesPagados) {
      await declararYAprobarMesHistorico(empresa, def, mes, personasIds[0], admin);
    }
    await configurarMoraYCoactivo(empresa, def, admin);
    if (def.mesPendientePago) {
      await presentarMesPendientePago(empresa, def, def.mesPendientePago, personasIds[0]);
    }

    const [diag, coactivo, moraEmpresa] = await Promise.all([
      portalPeriodos.obtenerPeriodosSugeridos(empresa.id),
      accesoEmpresa ? accesoEmpresa.obtenerProcesoCoactivoActivo(empresa.id) : null,
      detalleMora.consultarEmpresa(empresa.id),
    ]);

    resumen.push({
      escenario: def.clave,
      empresaId: empresa.id,
      numeroPatronal: def.numeroPatronal,
      nit: def.nit,
      razonSocial: def.razonSocial,
      alDia: diag.alDia,
      enMoraCount: diag.enMoraCount,
      pendientesCount: diag.pendientesCount,
      motivoSugerencia: diag.motivoSugerencia,
      procesoCoactivoActivo: Boolean(coactivo?.activo),
      numeroInformeCoactivo: coactivo?.numeroInforme || null,
      etapaDetalleMora: moraEmpresa?.detallePeriodos?.[0]?.etapa || null,
      periodosEnMoraDetalle: moraEmpresa?.detallePeriodos?.length || 0,
      totalDeudaMora: moraEmpresa?.montoActualizable ?? 0,
    });
  }

  console.log(JSON.stringify({ ok: true, rutaCredencialesLocales: '.local/portal-pruebas-accesos.json', empresas: resumen }, null, 2));
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
