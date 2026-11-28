/**
 * Crea 5 empresas ficticias completas para demostración integral del sistema INTEGRA:
 *   1. Constructora Vial Andina S.A. (PRIVADO) — Al día + Pago parcial/Boleta Complementaria + Trámite pendiente en Ventanilla
 *   2. Logística y Transportes Illimani S.R.L. (PRIVADO) — Detalle de Mora: NOTA_DE_AVISO (4 días hábiles)
 *   3. Empresa Pública Nacional de Vialidad (EPNV) (PUBLICO) — Detalle de Mora: NOTA_DE_CARGO (15 días hábiles)
 *   4. Corporación Caminera del Sur S.A.M. (MIXTO) — Detalle de Mora: PROCESO_COACTIVO + BloqueoMora
 *   5. Ingeniería y Puentes del Oriente S.R.L. (PRIVADO) — Detalle de Mora: PLAN_DE_PAGOS (Convenio vigente con cuotas)
 *
 * Es idempotente y NO modifica ni borra empresas o declaraciones existentes.
 * Uso: node backend/scripts/preparar-demo-5-empresas.cjs
 */
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');

const root = path.resolve(__dirname, '../..');
require('../node_modules/dotenv').config({ path: path.join(root, 'backend/.env') });

const dbUrl = new URL(process.env.DATABASE_URL);
assert(
  ['localhost', '127.0.0.1'].includes(dbUrl.hostname) && dbUrl.pathname === '/integra',
  'Este script solo puede ejecutarse contra la base de datos local integra.'
);

const prisma = require('../src/config/prisma-client');
const { Prisma } = require('../node_modules/@prisma/client');
const { diaBolivia } = require('../src/modules/gestion-planillas/reglas');
const detalleMora = require('../src/modules/cotizaciones/detalle-mora.service');

const API_BASE = process.env.QA_API_URL || 'http://localhost:3011/api';
const PASSWORD_DEMO = '12345678';
const HOY = diaBolivia();

const redondear = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const isoDate = (d) => new Date(d).toISOString().slice(0, 10);
const esHabil = (d) => ![0, 6].includes(d.getUTCDay());

/** Retrocede N días hábiles (lunes a viernes) desde una fecha ISO YYYY-MM-DD. */
function retrocederDiasHabiles(fechaBaseIso, diasHabiles) {
  const d = new Date(`${fechaBaseIso}T00:00:00Z`);
  let n = 0;
  while (n < diasHabiles) {
    d.setUTCDate(d.getUTCDate() - 1);
    if (esHabil(d)) n += 1;
  }
  return d;
}

/** Último día calendario del mes siguiente (regla formal de vencimiento CSC). */
function vencimientoFormal(gestion, mes) {
  const sigMes = mes === 12 ? 1 : mes + 1;
  const sigGestion = mes === 12 ? gestion + 1 : gestion;
  return new Date(Date.UTC(sigGestion, sigMes, 0));
}

async function api(ruta, token, cuerpo, esperado = [200, 201]) {
  const permitidos = Array.isArray(esperado) ? esperado : [esperado];
  const r = await fetch(API_BASE + ruta, {
    method: cuerpo === undefined ? 'GET' : 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(60000),
  });
  const text = await r.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  assert(
    permitidos.includes(r.status),
    `${ruta} -> HTTP ${r.status}: ${body?.error?.message || text.slice(0, 300)}`
  );
  return body.data;
}

const EMPRESAS_DEMO = [
  {
    clave: 'andina',
    razonSocial: 'Constructora Vial Andina S.A.',
    nit: '5010101001',
    patronal: '730-88-1001',
    tipoEmpleador: 'PRIVADO',
    sector: 'CONSTRUCCIÓN VIAL',
    direccion: 'Av. Arce N° 2640, Edif. Andina, Sopocachi, La Paz',
    telefono: '22441001',
    celular: '+591 71010001',
    correo: 'rrhh.andina@demo.example',
    representante: 'ING. CARLOS MENDOZA VILLARROEL',
    repCi: '4821901 LP',
    fechaInicio: '2026-08-01',
    trabajadores: [
      { nombres: 'RODRIGO', pApellido: 'QUISPE', sApellido: 'MAMANI', sexo: 'M', ci: '8810101', cargo: 'INGENIERO DE OBRA', hb: 9500, ant: 800, prod: 400, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'VALERIA', pApellido: 'TORREZ', sApellido: 'SALAZAR', sexo: 'F', ci: '8810102', cargo: 'CONTADORA GENERAL', hb: 6800, ant: 400, prod: 0, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'FERNANDO', pApellido: 'CHOQUE', sApellido: 'CONDORI', sexo: 'M', ci: '8810103', cargo: 'TOPOGRAFO', hb: 5200, ant: 300, prod: 200, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'GABRIELA', pApellido: 'PAREDES', sApellido: 'LUNA', sexo: 'F', ci: '8810104', cargo: 'ASISTENTE ADMINISTRATIVA', hb: 3800, ant: 150, prod: 0, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'MATEO', pApellido: 'FLORES', sApellido: 'VARGAS', sexo: 'M', ci: '8810105', cargo: 'AUXILIAR MEDIO TIEMPO', hb: 2500, ant: 0, prod: 0, horas: 4, tipo: 'PERMANENTE' },
    ],
  },
  {
    clave: 'illimani',
    razonSocial: 'Logística y Transportes Illimani S.R.L.',
    nit: '5010101002',
    patronal: '730-88-1002',
    tipoEmpleador: 'PRIVADO',
    sector: 'TRANSPORTE Y LOGÍSTICA',
    direccion: 'Av. 6 de Marzo N° 1120, El Alto, La Paz',
    telefono: '22821002',
    celular: '+591 71020002',
    correo: 'planillas.illimani@demo.example',
    representante: 'LIC. PATRICIA GUZMAN ROJAS',
    repCi: '5192834 LP',
    fechaInicio: '2026-09-01',
    trabajadores: [
      { nombres: 'MARCELO', pApellido: 'APAZA', sApellido: 'NINA', sexo: 'M', ci: '8810201', cargo: 'JEFE DE OPERACIONES', hb: 7600, ant: 500, prod: 300, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'CLAUDIA', pApellido: 'MORALES', sApellido: 'CRUZ', sexo: 'F', ci: '8810202', cargo: 'ENCARGADA DE DESPACHO', hb: 4900, ant: 250, prod: 0, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'DIEGO', pApellido: 'HUANCA', sApellido: 'LAURA', sexo: 'M', ci: '8810203', cargo: 'CONDUCTOR PESADO', hb: 4300, ant: 200, prod: 150, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'SOFIA', pApellido: 'TICONA', sApellido: 'QUISPE', sexo: 'F', ci: '8810204', cargo: 'APOYO ALMACEN', hb: 2800, ant: 0, prod: 0, horas: 6, tipo: 'PERMANENTE' },
    ],
  },
  {
    clave: 'epnv',
    razonSocial: 'Empresa Pública Nacional de Vialidad (EPNV)',
    nit: '5010101003',
    patronal: '730-88-1003',
    tipoEmpleador: 'PUBLICO',
    sector: 'INFRAESTRUCTURA PÚBLICA',
    direccion: 'Calle Potosí N° 845, Zona Central, La Paz',
    telefono: '22201003',
    celular: '+591 71030003',
    correo: 'tesoreria.epnv@demo.example',
    representante: 'ING. ALBERTO ZEBALLOS ARCE',
    repCi: '3910455 LP',
    fechaInicio: '2026-07-01',
    trabajadores: [
      { nombres: 'SERGIO', pApellido: 'CASTILLO', sApellido: 'TERAN', sexo: 'M', ci: '8810301', cargo: 'DIRECTOR TECNICO', hb: 12400, ant: 1200, prod: 0, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'ANDREA', pApellido: 'BENITEZ', sApellido: 'SOLIZ', sexo: 'F', ci: '8810302', cargo: 'ANALISTA PRESUPUESTARIA', hb: 8200, ant: 600, prod: 0, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'JAVIER', pApellido: 'PEREZ', sApellido: 'MERCADO', sexo: 'M', ci: '8810303', cargo: 'SUPERVISOR DE PUENTES', hb: 7100, ant: 500, prod: 0, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'PAOLA', pApellido: 'DELGADO', sApellido: 'REYES', sexo: 'F', ci: '8810304', cargo: 'TECNICA RRHH', hb: 5400, ant: 300, prod: 0, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'HUGO', pApellido: 'MIRANDA', sApellido: 'CALLISAYA', sexo: 'M', ci: '8810305', cargo: 'OPERADOR DE MAQUINARIA', hb: 4600, ant: 200, prod: 0, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'CAMILA', pApellido: 'ROCHA', sApellido: 'VEGA', sexo: 'F', ci: '8810306', cargo: 'PASANTE EVENTUAL', hb: 2700, ant: 0, prod: 0, horas: 6, tipo: 'EVENTUAL' },
    ],
  },
  {
    clave: 'caminera_sur',
    razonSocial: 'Corporación Caminera del Sur S.A.M.',
    nit: '5010101004',
    patronal: '730-88-1004',
    tipoEmpleador: 'MIXTO',
    sector: 'MANTENIMIENTO DE CARRETERAS',
    direccion: 'Av. Las Américas N° 410, Tarija',
    telefono: '46641004',
    celular: '+591 71040004',
    correo: 'finanzas.caminerasur@demo.example',
    representante: 'LIC. MARIO SERRANO ORTIZ',
    repCi: '5023118 TJ',
    fechaInicio: '2026-05-01',
    trabajadores: [
      { nombres: 'GONZALO', pApellido: 'ARCE', sApellido: 'MENDEZ', sexo: 'M', ci: '8810401', cargo: 'GERENTE DE PROYECTOS', hb: 10800, ant: 900, prod: 500, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'DANIELA', pApellido: 'FARFAN', sApellido: 'RUIZ', sexo: 'F', ci: '8810402', cargo: 'JEFA ADMINISTRATIVA', hb: 7200, ant: 450, prod: 0, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'OSCAR', pApellido: 'GALARZA', sApellido: 'SOTO', sexo: 'M', ci: '8810403', cargo: 'MECANICO EQUIPO PESADO', hb: 5500, ant: 300, prod: 250, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'LUCIA', pApellido: 'RIVERA', sApellido: 'CAMPOS', sexo: 'F', ci: '8810404', cargo: 'ENCARGADA DE SEGURIDAD', hb: 4400, ant: 200, prod: 0, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'BRUNO', pApellido: 'TEJERINA', sApellido: 'DIAZ', sexo: 'M', ci: '8810405', cargo: 'AUXILIAR DE CAMPAMENTO', hb: 2400, ant: 0, prod: 0, horas: 4, tipo: 'PERMANENTE' },
    ],
  },
  {
    clave: 'puentes_oriente',
    razonSocial: 'Ingeniería y Puentes del Oriente S.R.L.',
    nit: '5010101005',
    patronal: '730-88-1005',
    tipoEmpleador: 'PRIVADO',
    sector: 'INGENIERÍA ESTRUCTURAL',
    direccion: 'Av. Cristo Redentor Km 4, Santa Cruz de la Sierra',
    telefono: '33421005',
    celular: '+591 71050005',
    correo: 'gerencia.puentesoriente@demo.example',
    representante: 'ING. VERONICA JUSTINIANO PAZ',
    repCi: '6234908 SC',
    fechaInicio: '2026-06-01',
    trabajadores: [
      { nombres: 'RICARDO', pApellido: 'SAUCEDO', sApellido: 'RIBERA', sexo: 'M', ci: '8810501', cargo: 'INGENIERO ESTRUCTURAL', hb: 11200, ant: 800, prod: 400, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'ELENA', pApellido: 'VACA', sApellido: 'MONTERO', sexo: 'F', ci: '8810502', cargo: 'ADMINISTRADORA FINANCIERA', hb: 6900, ant: 350, prod: 0, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'CRISTIAN', pApellido: 'MELGAR', sApellido: 'CHAVEZ', sexo: 'M', ci: '8810503', cargo: 'RESIDENTE DE OBRA', hb: 5800, ant: 250, prod: 200, horas: 8, tipo: 'PERMANENTE' },
      { nombres: 'JORGE', pApellido: 'AGUILERA', sApellido: 'PINTO', sexo: 'M', ci: '8810504', cargo: 'ASESOR SENIOR RENTISTA', hb: 4500, ant: 0, prod: 0, horas: 4, tipo: 'RENTISTA' },
    ],
  },
];

async function asegurarEmpresaYTrabajadores(def, tokenAdmin) {
  let empresa = await prisma.empresa.findUnique({
    where: { nit: def.nit },
    include: { accesoPortal: true },
  });
  if (!empresa) {
    empresa = await prisma.empresa.create({
      data: {
        razonSocial: def.razonSocial,
        nit: def.nit,
        tipoEmpleador: def.tipoEmpleador,
        sector: def.sector,
        direccion: def.direccion,
        telefono: def.telefono,
        representanteLegal: def.representante,
        celularNotificaciones: def.celular,
        correoNotificaciones: def.correo,
        fechaAfiliacion: new Date(`${def.fechaInicio}T00:00:00Z`),
        estado: 'activo',
      },
      include: { accesoPortal: true },
    });
  } else {
    empresa = await prisma.empresa.update({
      where: { id: empresa.id },
      data: {
        celularNotificaciones: def.celular,
        correoNotificaciones: def.correo,
        representanteLegal: def.representante,
        tipoEmpleador: def.tipoEmpleador,
      },
      include: { accesoPortal: true },
    });
  }

  if (!empresa.accesoPortal) {
    const passwordHash = await bcrypt.hash(PASSWORD_DEMO, 12);
    await prisma.accesoPortal.create({
      data: {
        empresaId: empresa.id,
        numeroPatronal: def.patronal,
        passwordHash,
        debeCambiarPassword: false,
        activo: true,
        version: 1,
      },
    });
  }

  const nomina = [];
  for (let i = 0; i < def.trabajadores.length; i += 1) {
    const t = def.trabajadores[i];
    let persona = await prisma.persona.findFirst({ where: { numeroDocumento: t.ci } });
    if (!persona) {
      persona = await api(
        '/personas',
        tokenAdmin,
        {
          nombres: t.nombres,
          primerApellido: t.pApellido,
          segundoApellido: t.sApellido,
          sexo: t.sexo,
          fechaNacimiento: `198${(i % 8) + 1}-0${(i % 9) + 1}-1${(i % 8) + 1}`,
          tipoDocumento: 'CI',
          numeroDocumento: t.ci,
          lugarExpedicion: 'LP',
          nacionalidad: 'Bolivia',
          direccion: def.direccion,
          motivo: 'DEMO 5 EMPRESAS FICTICIAS INTEGRA',
        },
        201
      );
    }

    const totalGanado = redondear(t.hb + t.ant + t.prod);
    let afiliacion = await prisma.afiliacion.findFirst({
      where: { personaId: persona.id, empleadorId: empresa.id, estado: 'ACTIVA', fechaFin: null },
    });
    if (!afiliacion) {
      afiliacion = await api(
        '/afiliaciones',
        tokenAdmin,
        {
          personaId: persona.id,
          enteGestor: 'CSCyRA',
          condicion: 'TRABAJADOR',
          empleadorId: empresa.id,
          numeroPatronal: def.patronal,
          totalGanado,
          cargo: t.cargo,
          regional: 'LA PAZ',
          fechaInicio: def.fechaInicio,
          estado: 'ACTIVA',
          motivo: 'AFILIACION DEMO 5 EMPRESAS',
        },
        201
      );
    }

    nomina.push({
      nro: i + 1,
      ci: `${t.ci} LP`,
      apellidosNombres: `${t.pApellido} ${t.sApellido} ${t.nombres}`,
      sexo: t.sexo === 'M' ? 'V' : 'M',
      paisNacionalidad: 'Bolivia',
      fechaNacimiento: `198${(i % 8) + 1}-0${(i % 9) + 1}-1${(i % 8) + 1}`,
      fechaIngreso: def.fechaInicio,
      cargo: t.cargo,
      tipoPersonal: t.tipo,
      horasDia: t.horas,
      diasPagados: 30,
      haberBasico: t.hb,
      bonoAntiguedad: t.ant,
      bonoProduccion: t.prod,
      subsidioFrontera: 0,
      trabajoExtraordinario: 0,
      pagoDominical: 0,
      otrosBonos: 0,
      totalGanado,
      rcIva: 0,
      otrosDescuentos: 0,
      firma: '',
    });
  }

  return { empresa, nomina };
}

async function presentarPeriodoPortal(empresa, def, tokenPortal, nomina, gestion, mes, fechaPago) {
  const existente = await prisma.planillaSalarios.findUnique({
    where: { empresaId_periodoGestion_periodoMes: { empresaId: empresa.id, periodoGestion: gestion, periodoMes: mes } },
  });
  if (existente && existente.codigoTramite && existente.estado !== 'BORRADOR') {
    return existente.codigoTramite;
  }

  const auto = await api(`/portal-empleador/empresas/${empresa.id}/autogenerar-planilla?gestion=${gestion}&mes=${mes}`, tokenPortal);
  const periodo = {
    versionPortal: auto.versionPortal || 0,
    gestion,
    mes,
    fechaPago,
    tipoTramiteCot01: 'REGULAR',
    formCot02Nro: '',
    formCot03Nro: '',
    formularioInspeccion: '',
    regionalMora: 'REGIONAL LA PAZ',
    empresaContacto: {
      email: def.correo,
      telefono: def.telefono,
      zona: 'CENTRAL',
      calle: def.direccion,
      nro: 'S/N',
    },
    representanteLegal: { nombre: def.representante, ci: def.repCi },
    trabajadores: nomina,
  };

  const ver = await api(`/portal-empleador/empresas/${empresa.id}/declarar-en-linea`, tokenPortal, {
    accion: 'verificar',
    periodo,
    seleccion: [{ gestion, mes }],
    anteriores: [],
  }, 201);

  const pres = await api(`/portal-empleador/empresas/${empresa.id}/declarar-en-linea`, tokenPortal, {
    claveOperacion: crypto.randomUUID(),
    conformidad: true,
    periodos: [{ ...periodo, verificacion: ver.verificacion }],
  }, 201);

  return pres.declaraciones[0].codigoTramite;
}

async function aprobarEnVentanilla(codigoTramite, tokenAdmin, fechaPago, descuentoSaldo = 0) {
  let d = await api(`/cotizaciones/gestion-planillas/buscar?codigo=${encodeURIComponent(codigoTramite)}`, tokenAdmin);
  if (d.estado === 'APROBADA') return d;

  const monto = new Prisma.Decimal(d.total).minus(descuentoSaldo).toFixed(2);
  for (const reqItem of d.requisitos.filter((r) => r.aplica)) {
    d = await api(`/cotizaciones/gestion-planillas/${d.id}/verificaciones`, tokenAdmin, {
      revision: d.revision,
      tipo: reqItem.tipo,
      verificado: true,
      observaciones: 'Verificación de demostración integral (5 empresas ficticias).',
      pago: {
        banco: 'Banco Unión S.A.',
        comprobante: `DEP-DEMO-${codigoTramite}-${reqItem.tipo}`,
        fechaPago,
        fechaPresencial: HOY,
        monto,
      },
    }, 200);
  }

  d = await api(`/cotizaciones/gestion-planillas/${d.id}/decision`, tokenAdmin, {
    revision: d.revision,
    tipo: 'APROBADA',
    motivo: descuentoSaldo > 0
      ? 'Aprobación demo con pago parcial y emisión de Boleta Complementaria.'
      : 'Aprobación demo con depósito bancario exacto y emisión de Recibo AF-06.',
    confirmado: true,
    claveOperacion: crypto.randomUUID(),
  }, 200);

  return d;
}

/** Crea PlanillaSalarios + DetalleAporte + MatrizControlAportes en mora (sin pasar por Ventanilla) para escenarios de mora pura. */
async function crearPeriodoEnMora({ empresa, nomina, gestion, mes, fechaVencimiento, estadoMatriz = 'EN_MORA', observacion }) {
  const totalGanado = redondear(nomina.reduce((s, t) => s + t.totalGanado, 0));
  const totalAporte = redondear(
    nomina.reduce((s, t) => {
      const tasa = t.tipoPersonal === 'RENTISTA' ? 0.03 : 0.1;
      const baseGen = redondear(t.totalGanado * tasa);
      const dif = t.tipoPersonal === 'RENTISTA' ? 0 : Math.max(0, 3300 - t.haberBasico);
      return s + baseGen + redondear(dif * 0.1);
    }, 0)
  );

  let planilla = await prisma.planillaSalarios.findUnique({
    where: { empresaId_periodoGestion_periodoMes: { empresaId: empresa.id, periodoGestion: gestion, periodoMes: mes } },
  });
  if (!planilla) {
    planilla = await prisma.planillaSalarios.create({
      data: {
        empresaId: empresa.id,
        periodoGestion: gestion,
        periodoMes: mes,
        fechaPresentacion: fechaVencimiento,
        tipoPlanilla: 'ACTIVO_10',
        codigoTramite: `MORA-${empresa.id}-${gestion}${String(mes).padStart(2, '0')}`,
        totalAporte,
        numeroEmpleados: nomina.length,
        estado: 'EN_MORA',
        observaciones: observacion,
        detalles: {
          create: nomina.map((t) => {
            const tasa = t.tipoPersonal === 'RENTISTA' ? 3 : 10;
            const dif = t.tipoPersonal === 'RENTISTA' ? 0 : Math.max(0, 3300 - t.haberBasico);
            const esDif = dif > 0;
            return {
              ciTrabajador: t.ci,
              nombreTrabajador: t.apellidosNombres,
              cargo: t.cargo,
              totalGanado: t.totalGanado,
              haberBasico: t.haberBasico,
              smnVigente: 3300,
              esPlanillaDiferencia: esDif,
              baseCalculo: esDif ? dif : t.totalGanado,
              porcentajeAporte: tasa,
              montoAporte: redondear((t.totalGanado * tasa) / 100 + (dif * 10) / 100),
              observacion: esDif ? 'Aplica Art. 7 (< SMN)' : null,
            };
          }),
        },
      },
    });
  }

  let matriz = await prisma.matrizControlAportes.findUnique({
    where: { empresaId_periodoGestion_periodoMes: { empresaId: empresa.id, periodoGestion: gestion, periodoMes: mes } },
  });
  if (!matriz) {
    matriz = await prisma.matrizControlAportes.create({
      data: {
        empresaId: empresa.id,
        periodoGestion: gestion,
        periodoMes: mes,
        estadoAporte: estadoMatriz,
        fechaVencimiento,
        fechaPago: null,
        planillaSalariosId: planilla.id,
        montoAdeudado: totalAporte,
        observaciones: observacion,
      },
    });
  }

  return { planilla, matriz, totalAporte };
}

async function main() {
  const adminSesion = await api('/auth/login', null, { usuario: 'admin', contrasena: process.env.QA_ADMIN_PASSWORD || 'Admin@2026' }, 200);
  const tokenAdmin = adminSesion.token;
  const adminUser = await prisma.usuario.findUnique({ where: { usuario: 'admin' } });
  const resumen = [];

  for (const def of EMPRESAS_DEMO) {
    const { empresa, nomina } = await asegurarEmpresaYTrabajadores(def, tokenAdmin);
    const portalSesion = await api('/portal-empleador/auth', null, { numeroPatronal: def.patronal, contrasena: PASSWORD_DEMO }, 200);
    const tokenPortal = portalSesion.token;

    if (def.clave === 'andina') {
      // 1. Agosto 2026 -> Aprobada pago completo (Recibo AF-06)
      const cutAgo = await presentarPeriodoPortal(empresa, def, tokenPortal, nomina, 2026, 8, '2026-09-25');
      const decAgo = await aprobarEnVentanilla(cutAgo, tokenAdmin, '2026-09-25', 0);
      // 2. Septiembre 2026 -> Aprobada pago completo (Recibo AF-06)
      const cutSep = await presentarPeriodoPortal(empresa, def, tokenPortal, nomina, 2026, 9, '2026-10-28');
      const decSep = await aprobarEnVentanilla(cutSep, tokenAdmin, '2026-10-28', 0);
      // 3. Octubre 2026 -> Presentada desde Portal, PENDIENTE en Ventanilla
      const cutOct = await presentarPeriodoPortal(empresa, def, tokenPortal, nomina, 2026, 10, HOY);

      resumen.push({
        empresa: empresa.razonSocial,
        patronal: def.patronal,
        tipo: def.tipoEmpleador,
        escenario: 'AL DIA + PARCIAL/COMPLEMENTARIA + PENDIENTE EN VENTANILLA',
        detalle: `Ago26=${decAgo.decision?.recibo?.numero || 'APROBADA'}, Sep26=${decSep.decision?.recibo?.numeroComplementaria || 'PARCIAL'}, Oct26=${cutOct} (PENDIENTE)`,
      });
    }

    if (def.clave === 'illimani') {
      // Septiembre 2026 aprobada (último período cancelado)
      const cutSep = await presentarPeriodoPortal(empresa, def, tokenPortal, nomina, 2026, 9, '2026-10-29');
      await aprobarEnVentanilla(cutSep, tokenAdmin, '2026-10-29', 0);

      // Octubre 2026 en mora reciente (4 días hábiles -> NOTA_DE_AVISO)
      const vencAviso = retrocederDiasHabiles(HOY, 4);
      const { totalAporte } = await crearPeriodoEnMora({
        empresa,
        nomina,
        gestion: 2026,
        mes: 10,
        fechaVencimiento: vencAviso,
        estadoMatriz: 'EN_MORA',
        observacion: 'Demo Detalle de Mora — Etapa 1: Nota de Aviso',
      });

      const existeAviso = await prisma.notaAviso.findUnique({ where: { numeroNota: 'NAV-DEMO-2026-001' } });
      if (!existeAviso) {
        const venceNota = new Date(vencAviso.getTime() + 14 * 86400000);
        await prisma.notaAviso.create({
          data: {
            empresaId: empresa.id,
            numeroNota: 'NAV-DEMO-2026-001',
            fechaEmision: new Date(`${HOY}T00:00:00Z`),
            fechaVencimiento: venceNota,
            montoNotificado: totalAporte,
            estado: 'EMITIDA',
            periodosDeudores: 'octubre 2026',
            observaciones: 'Nota de Aviso demo lista para notificación por WhatsApp/Email.',
            usuarioId: adminUser?.id ?? null,
          },
        });
      }

      resumen.push({
        empresa: empresa.razonSocial,
        patronal: def.patronal,
        tipo: def.tipoEmpleador,
        escenario: 'DETALLE MORA · NOTA_DE_AVISO',
        detalle: `Sep26 APROBADA; Oct26 EN_MORA (vence ${isoDate(vencAviso)}, 4 días hábiles, NAV-DEMO-2026-001)`,
      });
    }

    if (def.clave === 'epnv') {
      // Julio 2026 aprobada (último período cancelado)
      const cutJul = await presentarPeriodoPortal(empresa, def, tokenPortal, nomina, 2026, 7, '2026-08-27');
      await aprobarEnVentanilla(cutJul, tokenAdmin, '2026-08-27', 0);

      // Agosto y Septiembre 2026 en mora (15 días hábiles -> NOTA_DE_CARGO)
      const vencCargo = retrocederDiasHabiles(HOY, 15);
      const vencSep = retrocederDiasHabiles(HOY, 6);
      const mAgo = await crearPeriodoEnMora({
        empresa,
        nomina,
        gestion: 2026,
        mes: 8,
        fechaVencimiento: vencCargo,
        estadoMatriz: 'EN_MORA',
        observacion: 'Demo Detalle de Mora — Etapa 2: Nota de Cargo (Agosto)',
      });
      const mSep = await crearPeriodoEnMora({
        empresa,
        nomina,
        gestion: 2026,
        mes: 9,
        fechaVencimiento: vencSep,
        estadoMatriz: 'EN_MORA',
        observacion: 'Demo Detalle de Mora — Etapa 2: Nota de Cargo (Septiembre)',
      });

      const montoBase = redondear(mAgo.totalAporte + mSep.totalAporte);
      const recargo3 = redondear(montoBase * 0.03);
      let aviso = await prisma.notaAviso.findUnique({ where: { numeroNota: 'NAV-DEMO-2026-002' } });
      if (!aviso) {
        aviso = await prisma.notaAviso.create({
          data: {
            empresaId: empresa.id,
            numeroNota: 'NAV-DEMO-2026-002',
            fechaEmision: retrocederDiasHabiles(HOY, 12),
            fechaVencimiento: retrocederDiasHabiles(HOY, 2),
            montoNotificado: montoBase,
            estado: 'VENCIDA',
            periodosDeudores: 'agosto 2026 - septiembre 2026',
            observaciones: 'Nota de Aviso vencida — escalada a Nota de Cargo.',
            usuarioId: adminUser?.id ?? null,
          },
        });
      }
      const existeCargo = await prisma.notaCargo.findUnique({ where: { numeroNota: 'NCA-DEMO-2026-001' } });
      if (!existeCargo) {
        await prisma.notaCargo.create({
          data: {
            empresaId: empresa.id,
            notaAvisoId: aviso.id,
            numeroNota: 'NCA-DEMO-2026-001',
            fechaEmision: retrocederDiasHabiles(HOY, 1),
            montoBase,
            recargo3Pct: recargo3,
            totalConRecargo: redondear(montoBase + recargo3),
            estado: 'EMITIDA',
            observaciones: 'Nota de Cargo demo (3% recargo DS 25714).',
            usuarioId: adminUser?.id ?? null,
          },
        });
      }

      resumen.push({
        empresa: empresa.razonSocial,
        patronal: def.patronal,
        tipo: def.tipoEmpleador,
        escenario: 'DETALLE MORA · NOTA_DE_CARGO',
        detalle: `Jul26 APROBADA; Ago-Sep26 EN_MORA (15 días hábiles, NCA-DEMO-2026-001)`,
      });
    }

    if (def.clave === 'caminera_sur') {
      // Mayo 2026 aprobada (último período cancelado)
      const cutMay = await presentarPeriodoPortal(empresa, def, tokenPortal, nomina, 2026, 5, '2026-06-26');
      await aprobarEnVentanilla(cutMay, tokenAdmin, '2026-06-26', 0);

      // Junio, Julio, Agosto y Septiembre 2026 en COACTIVO (vence 2026-07-31 -> >80 días hábiles)
      let totalAcum = 0;
      for (const mesMora of [6, 7, 8, 9]) {
        const resM = await crearPeriodoEnMora({
          empresa,
          nomina,
          gestion: 2026,
          mes: mesMora,
          fechaVencimiento: vencimientoFormal(2026, mesMora),
          estadoMatriz: 'COACTIVO',
          observacion: `Demo Detalle de Mora — Etapa 3: Proceso Coactivo (Mes ${mesMora}/2026)`,
        });
        totalAcum = redondear(totalAcum + resM.totalAporte);
      }

      const recargo3 = redondear(totalAcum * 0.03);
      let aviso = await prisma.notaAviso.findUnique({ where: { numeroNota: 'NAV-DEMO-2026-003' } });
      if (!aviso) {
        aviso = await prisma.notaAviso.create({
          data: {
            empresaId: empresa.id,
            numeroNota: 'NAV-DEMO-2026-003',
            fechaEmision: new Date('2026-08-10T00:00:00Z'),
            fechaVencimiento: new Date('2026-08-24T00:00:00Z'),
            montoNotificado: totalAcum,
            estado: 'VENCIDA',
            periodosDeudores: 'junio 2026 - septiembre 2026',
            usuarioId: adminUser?.id ?? null,
          },
        });
      }
      let cargo = await prisma.notaCargo.findUnique({ where: { numeroNota: 'NCA-DEMO-2026-002' } });
      if (!cargo) {
        cargo = await prisma.notaCargo.create({
          data: {
            empresaId: empresa.id,
            notaAvisoId: aviso.id,
            numeroNota: 'NCA-DEMO-2026-002',
            fechaEmision: new Date('2026-09-05T00:00:00Z'),
            montoBase: totalAcum,
            recargo3Pct: recargo3,
            totalConRecargo: redondear(totalAcum + recargo3),
            estado: 'ESCALADA',
            usuarioId: adminUser?.id ?? null,
          },
        });
      }
      const existeInf = await prisma.informeCoactivo.findUnique({ where: { numeroInforme: 'IPC-DEMO-2026-001' } });
      if (!existeInf) {
        await prisma.informeCoactivo.create({
          data: {
            empresaId: empresa.id,
            notaCargoId: cargo.id,
            numeroInforme: 'IPC-DEMO-2026-001',
            fechaEmision: new Date('2026-10-15T00:00:00Z'),
            montoCoactivo: redondear(totalAcum + recargo3),
            estadoProceso: 'EN_PROCESO',
            detallePeriodos: 'junio 2026 - septiembre 2026 (4 meses)',
            observaciones: 'Proceso Coactivo Social iniciado por mora reiterada (>21 días hábiles).',
            usuarioId: adminUser?.id ?? null,
          },
        });
      }
      const existeBloqueo = await prisma.bloqueoMora.findFirst({ where: { empresaId: empresa.id, estado: 'ACTIVO' } });
      if (!existeBloqueo) {
        await prisma.bloqueoMora.create({
          data: {
            empresaId: empresa.id,
            fechaInicio: new Date('2026-10-15T00:00:00Z'),
            estado: 'ACTIVO',
            soloEmergencias: true,
            motivoBloqueo: 'Mora coactiva vigente (junio 2026 - septiembre 2026).',
            usuarioActivaId: adminUser?.id ?? null,
          },
        });
      }

      resumen.push({
        empresa: empresa.razonSocial,
        patronal: def.patronal,
        tipo: def.tipoEmpleador,
        escenario: 'DETALLE MORA · PROCESO_COACTIVO',
        detalle: `May26 APROBADA; Jun-Sep26 COACTIVO (IPC-DEMO-2026-001 + BloqueoMora activo)`,
      });
    }

    if (def.clave === 'puentes_oriente') {
      // Junio 2026 aprobada (último período cancelado)
      const cutJun = await presentarPeriodoPortal(empresa, def, tokenPortal, nomina, 2026, 6, '2026-07-28');
      await aprobarEnVentanilla(cutJun, tokenAdmin, '2026-07-28', 0);

      // Julio y Agosto 2026 en EN_CONVENIO
      const mJul = await crearPeriodoEnMora({
        empresa,
        nomina,
        gestion: 2026,
        mes: 7,
        fechaVencimiento: vencimientoFormal(2026, 7),
        estadoMatriz: 'EN_CONVENIO',
        observacion: 'Demo Detalle de Mora — Etapa 4: Plan de Pagos (Julio)',
      });
      const mAgo = await crearPeriodoEnMora({
        empresa,
        nomina,
        gestion: 2026,
        mes: 8,
        fechaVencimiento: vencimientoFormal(2026, 8),
        estadoMatriz: 'EN_CONVENIO',
        observacion: 'Demo Detalle de Mora — Etapa 4: Plan de Pagos (Agosto)',
      });

      const existeConv = await prisma.convenioPago.findUnique({ where: { numeroConvenio: 'CVP-DEMO-2026-001' } });
      if (!existeConv) {
        const montoTotal = redondear(mJul.totalAporte + mAgo.totalAporte);
        const cuotaInicial = redondear(montoTotal * 0.3);
        const saldoInsoluto = redondear(montoTotal - cuotaInicial);
        const numeroCuotas = 6;
        const capitalFijo = redondear(saldoInsoluto / numeroCuotas);
        let saldo = saldoInsoluto;
        const cuotas = [];
        for (let k = 1; k <= numeroCuotas; k += 1) {
          const capitalCuota = k === numeroCuotas ? redondear(saldo) : capitalFijo;
          const interesCuota = redondear(saldo * 0.01);
          const totalCuota = redondear(capitalCuota + interesCuota);
          const vencCuota = new Date(Date.UTC(2026, 10 + (k - 1), 15)); // Nov 2026 .. Abr 2027
          cuotas.push({
            numeroCuota: k,
            fechaVencimiento: vencCuota,
            saldoInicialCuota: saldo,
            interesCuota,
            capitalCuota,
            totalCuota,
            estado: k === 1 ? 'PAGADA' : 'PENDIENTE',
            fechaPago: k === 1 ? new Date('2026-11-14T00:00:00Z') : null,
            montoPagado: k === 1 ? totalCuota : null,
            observaciones: k === 1 ? 'Cuota 1 cancelada puntualmente.' : null,
          });
          saldo = redondear(saldo - capitalCuota);
        }

        await prisma.convenioPago.create({
          data: {
            empresaId: empresa.id,
            numeroConvenio: 'CVP-DEMO-2026-001',
            fechaSuscripcion: new Date('2026-10-20T00:00:00Z'),
            montoTotal,
            cuotaInicial,
            saldoInsoluto,
            numeroCuotas,
            tasaInteresMensual: 1.0,
            estado: 'VIGENTE',
            cuotasIncumplidas: 0,
            aportesCorreientesAlDia: true,
            observaciones: 'Convenio de pago demo (30% cuota inicial + 6 cuotas al 1% mensual).',
            usuarioId: adminUser?.id ?? null,
            cuotas: { create: cuotas },
          },
        });
      }

      resumen.push({
        empresa: empresa.razonSocial,
        patronal: def.patronal,
        tipo: def.tipoEmpleador,
        escenario: 'DETALLE MORA · PLAN_DE_PAGOS',
        detalle: `Jun26 APROBADA; Jul-Ago26 EN_CONVENIO (CVP-DEMO-2026-001, 1/6 cuotas pagadas)`,
      });
    }
  }

  const reporteMora = await detalleMora.consultar({});
  const nuestrasMora = reporteMora.empresas
    .filter((e) => e.numeroPatronal && e.numeroPatronal.startsWith('730-88-'))
    .map((e) => ({
      patronal: e.numeroPatronal,
      empresa: e.nombreEmpresa,
      tipo: e.tipo,
      etapa: e.ultimaAccion,
      diasHabiles: e.diasHabilesMora,
      periodos: e.periodosEnMora,
      deudaBs: e.montoDeuda,
      ultimoCancelado: e.ultimoPeriodoCancelado,
    }));

  console.log('\n=== 5 EMPRESAS DEMO PREPARADAS ===');
  console.table(resumen);
  console.log('\n=== VERIFICACION DETALLE DE MORA (4 ETAPAS) ===');
  console.table(nuestrasMora);
  console.log('Resumen global Detalle de Mora:', JSON.stringify(reporteMora.resumen));
}

main()
  .catch((e) => {
    console.error('ERROR:', e.stack || e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
