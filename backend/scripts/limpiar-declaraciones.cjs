#!/usr/bin/env node
/**
 * Script seguro para limpiar datos de prueba de declaraciones y planillas en PostgreSQL local.
 * 
 * Uso:
 *   node backend/scripts/limpiar-declaraciones.cjs             # Modo simulación (--dry-run)
 *   node backend/scripts/limpiar-declaraciones.cjs --confirmar # Borrado transaccional real
 */

const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL
    }
  }
});

// Tablas transaccionales a limpiar en orden de dependencias estrictas (hijos -> padres)
const TABLAS_LIMPIEZA = [
  // 1. Subsistema Gestión Documental y Revisiones (Excepcional / Documental / Consolidada)
  { nombre: 'EvidenciaOperacionGestion', tablaSql: 'gestion_operacion_evidencias', accessor: 'evidenciaOperacionGestion' },
  { nombre: 'ComprobanteOperacionGestion', tablaSql: 'gestion_operacion_comprobantes', accessor: 'comprobanteOperacionGestion' },
  { nombre: 'PeriodoOperacionGestion', tablaSql: 'gestion_operacion_periodos', accessor: 'periodoOperacionGestion' },
  { nombre: 'ReciboGestion', tablaSql: 'gestion_recibos', accessor: 'reciboGestion' },
  { nombre: 'DecisionGestion', tablaSql: 'gestion_decisiones', accessor: 'decisionGestion' },
  { nombre: 'OperacionGestion', tablaSql: 'gestion_operaciones', accessor: 'operacionGestion' },
  { nombre: 'VerificacionGestion', tablaSql: 'gestion_verificaciones', accessor: 'verificacionGestion' },
  { nombre: 'DocumentoGestion', tablaSql: 'gestion_documentos', accessor: 'documentoGestion' },
  { nombre: 'EventoGestion', tablaSql: 'gestion_eventos', accessor: 'eventoGestion' },
  { nombre: 'ReservaComprobante', tablaSql: 'gestion_reservas_comprobantes', accessor: 'reservaComprobante' },
  { nombre: 'DeclaracionGestion', tablaSql: 'gestion_declaraciones', accessor: 'declaracionGestion' },

  // 2. Subsistema Cotizaciones / Planillas de Salarios y Control de Mora
  { nombre: 'InformeCoactivo', tablaSql: 'informes_coactivos', accessor: 'informeCoactivo' },
  { nombre: 'NotaCargo', tablaSql: 'notas_cargo', accessor: 'notaCargo' },
  { nombre: 'NotaAviso', tablaSql: 'notas_aviso', accessor: 'notaAviso' },
  { nombre: 'LiquidacionMora', tablaSql: 'liquidaciones_mora', accessor: 'liquidacionMora' },
  { nombre: 'SancionPlanilla', tablaSql: 'sanciones_planilla', accessor: 'sancionPlanilla' },
  { nombre: 'MatrizControlAportes', tablaSql: 'matriz_control_aportes', accessor: 'matrizControlAportes' },
  { nombre: 'DetalleAporte', tablaSql: 'detalles_aporte', accessor: 'detalleAporte' },
  { nombre: 'CuotaConvenio', tablaSql: 'cuotas_convenio', accessor: 'cuotaConvenio' },
  { nombre: 'ConvenioPago', tablaSql: 'convenios_pago', accessor: 'convenioPago' },
  { nombre: 'BloqueoMora', tablaSql: 'bloqueos_mora', accessor: 'bloqueoMora' },
  { nombre: 'PlanillaSalarios', tablaSql: 'planillas_salarios', accessor: 'planillaSalarios' }
];

// Tablas protegidas: NUNCA deben alterarse sus filas
const TABLAS_PROTEGIDAS = [
  { nombre: 'Empresa', tablaSql: 'empresas', accessor: 'empresa' },
  { nombre: 'AccesoPortal', tablaSql: 'portal_accesos', accessor: 'accesoPortal' },
  { nombre: 'CotizacionUfv', tablaSql: 'cotizaciones_ufv', accessor: 'cotizacionUfv' },
  { nombre: 'Persona', tablaSql: 'personas', accessor: 'persona' },
  { nombre: 'Afiliacion', tablaSql: 'afiliaciones', accessor: 'afiliacion' },
  { nombre: 'RelacionFamiliar', tablaSql: 'relaciones_familiares', accessor: 'relacionFamiliar' },
  { nombre: 'Baja', tablaSql: 'bajas', accessor: 'baja' },
  { nombre: 'Usuario', tablaSql: 'usuarios', accessor: 'usuario' },
  { nombre: 'Rol', tablaSql: 'roles', accessor: 'rol' },
  { nombre: 'Modulo', tablaSql: 'modulos', accessor: 'modulo' },
  { nombre: 'Establecimiento', tablaSql: 'establecimientos', accessor: 'establecimiento' }
];

async function obtenerConteos() {
  const conteos = { limpieza: {}, protegidas: {}, sincronizacion: null };

  for (const item of TABLAS_LIMPIEZA) {
    conteos.limpieza[item.nombre] = await prisma[item.accessor].count();
  }

  for (const item of TABLAS_PROTEGIDAS) {
    conteos.protegidas[item.nombre] = await prisma[item.accessor].count();
  }

  try {
    const sinc = await prisma.sincronizacionPortal.findMany();
    conteos.sincronizacion = sinc.map(s => ({ empresaId: s.empresaId, version: s.version.toString() }));
  } catch (err) {
    conteos.sincronizacion = [];
  }

  return conteos;
}

function imprimirTablaComparativa(antes, despues) {
  console.log('\n========================================================================================');
  console.log('                          TABLA COMPARATIVA DE LIMPIEZA DE DATOS                        ');
  console.log('========================================================================================');
  console.log(
    'TABLA'.padEnd(30) +
    'TABLA SQL'.padEnd(34) +
    'ANTES'.padStart(8) +
    'DESPUÉS'.padStart(10) +
    '  ESTADO'
  );
  console.log('-'.repeat(90));

  console.log('--- [ SUBSISTEMA GESTIÓN DOCUMENTAL & COTIZACIONES A LIMPIAR ] ---');
  let totalBorrados = 0;
  for (const item of TABLAS_LIMPIEZA) {
    const cantAntes = antes.limpieza[item.nombre] || 0;
    const cantDespues = despues ? (despues.limpieza[item.nombre] ?? 0) : cantAntes;
    totalBorrados += (cantAntes - cantDespues);
    const estado = despues
      ? (cantDespues === 0 ? '✓ LIMPIO (0)' : '✗ ERROR')
      : '(SIMULADO)';

    console.log(
      item.nombre.padEnd(30) +
      item.tablaSql.padEnd(34) +
      String(cantAntes).padStart(8) +
      String(cantDespues).padStart(10) +
      '  ' + estado
    );
  }

  console.log('\n--- [ TABLAS PROTEGIDAS - ESTRICTAMENTE INMUTABLES ] ---');
  let integridadCorrecta = true;
  for (const item of TABLAS_PROTEGIDAS) {
    const cantAntes = antes.protegidas[item.nombre] || 0;
    const cantDespues = despues ? (despues.protegidas[item.nombre] ?? 0) : cantAntes;
    const intacta = cantAntes === cantDespues;
    if (!intacta) integridadCorrecta = false;
    const estado = despues
      ? (intacta ? '✓ INTACTA' : '✗ ALTERADA')
      : '✓ PROTEGIDA';

    console.log(
      item.nombre.padEnd(30) +
      item.tablaSql.padEnd(34) +
      String(cantAntes).padStart(8) +
      String(cantDespues).padStart(10) +
      '  ' + estado
    );
  }

  console.log('\n--- [ ESTADO DE SINCRONIZACIÓN PORTAL (portal_sincronizacion) ] ---');
  const sincAntes = antes.sincronizacion || [];
  const sincDespues = despues ? (despues.sincronizacion || []) : sincAntes;
  console.log(`Registros de sincronización: ${sincAntes.length} empresas.`);
  for (let i = 0; i < sincAntes.length; i++) {
    const a = sincAntes[i];
    const d = sincDespues.find(x => x.empresaId === a.empresaId);
    const vAntes = a.version;
    const vDesp = d ? d.version : 'N/A';
    console.log(`  - Empresa ID ${a.empresaId}: Versión antes = ${vAntes} -> Versión después = ${vDesp}`);
  }

  console.log('========================================================================================');
  if (despues) {
    console.log(`Filas totales eliminadas: ${totalBorrados}`);
    console.log(`Integridad de tablas protegidas: ${integridadCorrecta ? '100% CONSERVADA' : 'FALLO DE INTEGRIDAD'}`);
  }
  console.log('========================================================================================\n');
}

async function ejecutar() {
  const args = process.argv.slice(2);
  const confirmar = args.includes('--confirmar');

  console.log('\n>>> Conectando a la base de datos PostgreSQL local...');
  console.log(`    URL: ${process.env.DATABASE_URL?.replace(/:([^:@]+)@/, ':****@')}`);

  const conteoInicial = await obtenerConteos();

  if (!confirmar) {
    console.log('\n****************************************************************************************');
    console.log('*                        MODO SIMULACIÓN ACTIVADO (--dry-run)                         *');
    console.log('* No se ha realizado ninguna modificación en la base de datos.                         *');
    console.log('* Para ejecutar el borrado transaccional definitivo, ejecuta con:                      *');
    console.log('*   node backend/scripts/limpiar-declaraciones.cjs --confirmar                         *');
    console.log('****************************************************************************************');

    imprimirTablaComparativa(conteoInicial, null);
    return;
  }

  console.log('\n>>> INICIANDO LIMPIEZA TRANSACCIONAL ATÓMICA...');

  await prisma.$transaction(async (tx) => {
    // Desactivar temporalmente los triggers restrictivos institucionales durante esta sesión de limpieza
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'replica';`);

    // 1. Borrado en orden topológico estricto de dependencias
    for (const item of TABLAS_LIMPIEZA) {
      const res = await tx[item.accessor].deleteMany({});
      console.log(`    [DELETE] ${item.nombre} (${item.tablaSql}): ${res.count} registros eliminados.`);
    }

    // 2. Reiniciar version = 0 en SincronizacionPortal (sin borrar las filas de las empresas)
    const sincActualizadas = await tx.sincronizacionPortal.updateMany({
      data: {
        version: 0n
      }
    });
    console.log(`    [UPDATE] SincronizacionPortal (portal_sincronizacion): ${sincActualizadas.count} empresas reiniciadas a versión 0.`);

    // Restaurar triggers institucionales antes del commit
    await tx.$executeRawUnsafe(`SET LOCAL session_replication_role = 'origin';`);
  }, {
    timeout: 60000 // 60 segundos de timeout para asegurar atomicidad sin cortes
  });

  console.log('\n>>> Transacción confirmada exitosamente en PostgreSQL.');

  const conteoFinal = await obtenerConteos();
  imprimirTablaComparativa(conteoInicial, conteoFinal);

  // Verificación de integridad estricta
  let fallos = 0;
  for (const item of TABLAS_LIMPIEZA) {
    if (conteoFinal.limpieza[item.nombre] !== 0) {
      console.error(`[ERROR] La tabla ${item.nombre} no quedó en 0 (quedaron ${conteoFinal.limpieza[item.nombre]}).`);
      fallos++;
    }
  }

  for (const item of TABLAS_PROTEGIDAS) {
    if (conteoFinal.protegidas[item.nombre] !== conteoInicial.protegidas[item.nombre]) {
      console.error(`[ERROR CRÍTICO] La tabla protegida ${item.nombre} fue alterada! Antes: ${conteoInicial.protegidas[item.nombre]}, Ahora: ${conteoFinal.protegidas[item.nombre]}`);
      fallos++;
    }
  }

  if (fallos > 0) {
    throw new Error(`Se detectaron ${fallos} inconsistencias tras la limpieza.`);
  }

  console.log('✓ Proceso completado exitosamente: Base de datos limpia y lista para nuevas pruebas desde cero.\n');
}

ejecutar()
  .catch((err) => {
    console.error('\n[FATAL] Error durante la ejecución del script:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
