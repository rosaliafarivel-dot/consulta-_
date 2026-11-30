'use strict';

// Importa sólo registros enlazados a pacientes que Moscow identifica explícitamente
// como datos de prueba. Nunca restaura el volcado ni copia usuarios o credenciales.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const SAFE_COPY_TABLES = new Set([
  'pacientes', 'signos_vitales', 'notas_enfermeria', 'balances_hidricos',
  'valoraciones_clinicas', 'prescripciones', 'administraciones_medicamento', 'medicamentos'
]);
const GENERIC_NOTE = 'Registro de prueba Moscow importado con identidad y texto clínico anonimizados.';

function assertIntegraLocal() {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error('DATABASE_URL no está configurada.');
  const url = new URL(raw);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!['localhost', '127.0.0.1', '::1'].includes(url.hostname) || database !== 'integra') {
    throw new Error('Por seguridad, este importador sólo escribe en la base local "integra".');
  }
}

function decodeCopyValue(raw) {
  if (raw === '\\N') return null;
  let result = '';
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] !== '\\' || i + 1 >= raw.length) { result += raw[i]; continue; }
    const next = raw[++i];
    const escapes = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\' };
    if (Object.hasOwn(escapes, next)) result += escapes[next];
    else if (/[0-7]/.test(next)) {
      let octal = next;
      while (octal.length < 3 && /[0-7]/.test(raw[i + 1] || '')) octal += raw[++i];
      result += String.fromCharCode(parseInt(octal, 8));
    } else if (next === 'x' && /[\da-f]/i.test(raw[i + 1] || '')) {
      let hex = '';
      while (hex.length < 2 && /[\da-f]/i.test(raw[i + 1] || '')) hex += raw[++i];
      result += String.fromCharCode(parseInt(hex, 16));
    } else result += next;
  }
  return result;
}

function parseDump(text) {
  const tables = new Map();
  const copy = /^COPY public\.([a-z_]+) \(([^)]+)\) FROM stdin;\r?\n([\s\S]*?)^\\\.\r?$/gm;
  let match;
  while ((match = copy.exec(text))) {
    const name = match[1];
    if (!SAFE_COPY_TABLES.has(name)) continue;
    const columns = match[2].split(',').map(x => x.trim().replace(/^"|"$/g, ''));
    const rows = match[3].split(/\r?\n/).filter(Boolean).map(line => {
      const fields = line.split('\t').map(decodeCopyValue);
      return Object.fromEntries(columns.map((column, i) => [column, fields[i] ?? null]));
    });
    tables.set(name, rows);
  }
  return tables;
}

function dateOr(value, fallback = new Date('2026-01-01T12:00:00.000Z')) {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date;
}
function numberOrNull(value) {
  if (value == null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
function parseJson(value, fallback = {}) {
  if (!value) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}
function safeScale(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return ({ braden: 'Braden', morse: 'Morse', glasgow: 'Glasgow', dolor: 'Dolor', general: 'General' })[normalized] || 'General';
}
function safeRoute(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return ['oral', 'intravenosa', 'intramuscular', 'subcutanea', 'topica', 'inhalatoria', 'enteral'].includes(normalized)
    ? normalized : 'Según indicación';
}
function safeAdministrationState(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return ['administrado', 'omitido', 'rechazado'].includes(normalized) ? normalized : 'pendiente';
}
function safeMedicationName(sourceMedication) {
  const name = String(sourceMedication?.nombre || '').trim();
  return name && name.length <= 120 ? name : 'Medicamento de prueba';
}

async function main() {
  assertIntegraLocal();
  const dumpPath = process.argv[2];
  if (!dumpPath || !path.isAbsolute(dumpPath) || !fs.existsSync(dumpPath)) {
    throw new Error('Indica la ruta absoluta de un respaldo Moscow existente.');
  }
  const pgRestore = process.env.PG_RESTORE || 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_restore.exe';
  if (!fs.existsSync(pgRestore)) throw new Error(`No se encontró pg_restore en ${pgRestore}.`);

  const tempPath = path.join(os.tmpdir(), `integra-moscow-${process.pid}.sql`);
  try {
    execFileSync(pgRestore, ['--data-only', '--no-owner', '--no-privileges', '-f', tempPath, dumpPath], { stdio: 'ignore' });
    const tables = parseDump(fs.readFileSync(tempPath, 'utf8'));
    const sourcePatients = tables.get('pacientes') || [];
    const testPatients = sourcePatients.filter(p => /\b(test|demo|prueba)\b/i.test(
      [p.nombreCompleto, p.ci, p.servicio].filter(Boolean).join(' ')
    ));
    if (!testPatients.length) throw new Error('El respaldo no contiene pacientes identificados explícitamente como prueba/demo.');

    const existing = await prisma.persona.count({ where: { matricula: { startsWith: 'MOSCOW-DEMO-' } } });
    if (existing) {
      console.log(`Carga omitida: ya hay ${existing} pacientes Moscow de prueba en integra.`);
      return;
    }

    const testIds = new Set(testPatients.map(p => p.id));
    const byPatient = table => (tables.get(table) || []).filter(row => testIds.has(row.pacienteId));
    const sourcePrescriptions = byPatient('prescripciones');
    const prescriptionIds = new Set(sourcePrescriptions.map(row => row.id));
    const sourceAdmins = (tables.get('administraciones_medicamento') || []).filter(row => prescriptionIds.has(row.prescripcionId));
    const sourceMeds = new Map((tables.get('medicamentos') || []).map(row => [row.id, row]));
    const summary = { pacientes: testPatients.length, signos: byPatient('signos_vitales').length, notas: byPatient('notas_enfermeria').length, balances: byPatient('balances_hidricos').length, valoraciones: byPatient('valoraciones_clinicas').length, planesDemo: testPatients.length, prescripciones: sourcePrescriptions.length, administraciones: sourceAdmins.length };

    await prisma.$transaction(async tx => {
      const personas = new Map();
      for (let i = 0; i < testPatients.length; i += 1) {
        const suffix = String(i + 1).padStart(3, '0');
        const birth = new Date(Date.UTC(1970 + (i % 35), i % 12, 1 + (i % 27)));
        const person = await tx.persona.create({ data: {
          tipoDocumento: 'OTRO', numeroDocumento: `MOSCOW-DEMO-${suffix}`,
          nombres: `PACIENTE PRUEBA ${suffix}`, primerApellido: 'MOSCOW',
          fechaNacimiento: birth, sexo: i % 2 ? 'F' : 'M',
          matricula: `MOSCOW-DEMO-${suffix}`, estadoIdentidad: 'PRUEBA'
        } });
        personas.set(testPatients[i].id, person.id);
      }

      const genericPlan = {
        diagnostico: 'Plan de cuidados de prueba', factores: 'Datos sintéticos para validar la pantalla.',
        resultadosNoc: ['Registro de prueba disponible'],
        intervencionesNic: ['Revisar el flujo de captura de enfermería'],
        evaluacion: 'Contenido de demostración; no corresponde a una indicación clínica.'
      };
      for (const personaId of personas.values()) {
        await tx.planCuidados.create({ data: { personaId, ...genericPlan } });
      }

      for (const row of byPatient('signos_vitales')) {
        await tx.notaConsulta.create({ data: {
          pacienteId: personas.get(row.pacienteId), fecha: dateOr(row.registradoEn),
          presionArterial: row.presionArterial || null,
          frecuenciaCardiaca: numberOrNull(row.frecuenciaCardiaca),
          frecuenciaRespiratoria: numberOrNull(row.frecuenciaRespiratoria),
          temperatura: numberOrNull(row.temperatura), saturacion: numberOrNull(row.saturacionO2),
          objetivo: 'Registro de prueba Moscow; identidad y observaciones anonimizadas.'
        } });
      }
      for (const row of byPatient('notas_enfermeria')) {
        await tx.notaEnfermeria.create({ data: {
          personaId: personas.get(row.pacienteId), tipo: 'evolucion', contenido: GENERIC_NOTE,
          creadoEn: dateOr(row.creadoEn), actualizadoEn: dateOr(row.actualizadoEn || row.creadoEn)
        } });
      }
      for (const row of byPatient('balances_hidricos')) {
        const kind = /egreso|salida|output/i.test(row.tipo || '') ? 'egreso' : 'ingreso';
        await tx.balanceHidrico.create({ data: {
          personaId: personas.get(row.pacienteId), tipo: kind,
          via: safeRoute(row.via), volumenMl: numberOrNull(row.cantidadMl) || 1,
          observacion: 'Registro de balance de prueba Moscow; observación anonimizada.',
          registradoEn: dateOr(row.registradoEn)
        } });
      }
      for (const row of byPatient('valoraciones_clinicas')) {
        await tx.valoracionEnfermeria.create({ data: {
          personaId: personas.get(row.pacienteId), escala: safeScale(row.tipo),
          respuestas: { demo: true, fuente: 'Moscow', contenidoAnonimizado: true },
          puntaje: numberOrNull(row.puntajeTotal), nivel: row.nivel ? String(row.nivel).slice(0, 80) : null,
          observacion: 'Valoración de prueba Moscow; texto de observación anonimizado.',
          creadoEn: dateOr(row.registradoEn)
        } });
      }

      const itemBySourcePrescription = new Map();
      for (const row of sourcePrescriptions) {
        const medication = sourceMeds.get(row.medicamentoId);
        const medicationName = safeMedicationName(medication);
        const targetMedication = await tx.medicamento.findFirst({ where: { nombreComercial: { equals: medicationName, mode: 'insensitive' } }, select: { id: true } });
        const start = dateOr(row.fechaInicio);
        const end = dateOr(row.fechaFin, start);
        const duration = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / 86_400_000));
        const prescription = await tx.prescripcion.create({ data: {
          codigo: `MOS-DEMO-${String(row.id).replace(/[^a-z0-9-]/gi, '').slice(0, 40)}`,
          pacienteId: personas.get(row.pacienteId),
          pacienteNombre: `PACIENTE PRUEBA MOSCOW ${String([...personas.keys()].indexOf(row.pacienteId) + 1).padStart(3, '0')}`,
          medicoNombre: 'Personal médico de prueba', fecha: start,
          estado: row.activo === 't' || row.activo === 'true' ? 'emitida' : 'cerrada',
          items: { create: [{
            medicamentoId: targetMedication?.id || null, medicamentoNombre: medicationName,
            dosis: String(row.dosis || 'Dosis de prueba').slice(0, 120),
            frecuencia: row.frecuenciaHoras ? `Cada ${row.frecuenciaHoras} horas` : 'Según indicación de prueba',
            duracion: `${duration} días`, via: safeRoute(row.via)
          }] }
        }, include: { items: true } });
        itemBySourcePrescription.set(row.id, { personaId: personas.get(row.pacienteId), itemId: prescription.items[0].id });
      }
      for (const row of sourceAdmins) {
        const linked = itemBySourcePrescription.get(row.prescripcionId);
        if (!linked) continue;
        const state = safeAdministrationState(row.estado);
        await tx.administracionMedicamento.create({ data: {
          personaId: linked.personaId, itemPrescripcionId: linked.itemId,
          programadaPara: row.horaProgramada ? dateOr(row.horaProgramada) : null,
          administradaEn: state === 'administrado' && row.horaAdministrada ? dateOr(row.horaAdministrada) : null,
          estado: state,
          observacion: 'Administración de prueba Moscow; datos de usuario y firma excluidos.',
          verificacion: { paciente: true, medicamento: true, dosis: true, via: true, hora: true }
        } });
      }
    }, { timeout: 120000 });

    console.log(`Datos Moscow de prueba importados de forma anonimizada en integra: ${JSON.stringify(summary)}`);
  } finally {
    await prisma.$disconnect();
    try { fs.unlinkSync(tempPath); } catch { /* el temporal se elimina al terminar el proceso */ }
  }
}

main().catch(error => {
  console.error(`No se pudo importar Moscow: ${error.message}`);
  process.exitCode = 1;
});
