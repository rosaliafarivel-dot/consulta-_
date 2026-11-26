/**
 * Prepara (sin borrar nada) a "ABC Software SRL" para demostrar la notificación de mora por WhatsApp:
 *  - celular +591 67349403 y correo de prueba si no los tiene;
 *  - al menos un período vencido en etapa NOTA_DE_AVISO (solo si la empresa aún no está en mora).
 * Es idempotente. Uso: node scripts/preparar-demo-notificacion-mora.cjs
 */
const prisma = require('../src/config/prisma-client');
const detalleMora = require('../src/modules/cotizaciones/detalle-mora.service');

const CELULAR = '+591 67349403';
const CORREO = 'notificaciones.demo@abcsoftware.example';
const RAZON = 'ABC Software SRL';

const iso = (d) => d.toISOString().slice(0, 10);
const habil = (d) => ![0, 6].includes(d.getUTCDay());
/** Fecha de vencimiento a 2 días hábiles hacia atrás: la mora queda en día hábil 2 (Nota de Aviso). */
function vencimientoReciente(hoy = new Date()) {
  const d = new Date(`${iso(hoy)}T00:00:00Z`);
  let n = 0;
  while (n < 2) { d.setUTCDate(d.getUTCDate() - 1); if (habil(d)) n += 1; }
  return d;
}

async function main() {
  let empresa = await prisma.empresa.findFirst({ where: { razonSocial: { contains: 'ABC Software', mode: 'insensitive' } }, include: { accesoPortal: true } });
  if (!empresa) {
    empresa = await prisma.empresa.create({
      data: {
        razonSocial: RAZON, nit: '1020304050', tipoEmpleador: 'PRIVADO', direccion: 'La Paz', telefono: '22000000', sector: 'Tecnología',
        fechaAfiliacion: new Date('2024-01-01'),
      },
      include: { accesoPortal: true },
    });
    console.log(`Empresa creada: ${RAZON} (#${empresa.id})`);
  }
  await prisma.empresa.update({
    where: { id: empresa.id },
    data: {
      celularNotificaciones: empresa.celularNotificaciones || CELULAR,
      correoNotificaciones: empresa.correoNotificaciones || CORREO,
    },
  });

  const inicial = await detalleMora.consultar({});
  const fila = inicial.empresas.find((e) => e.empresaId === empresa.id);
  if (!fila) {
    const venc = vencimientoReciente();
    let gestion = venc.getUTCFullYear(); let mes = venc.getUTCMonth(); // mes anterior al del vencimiento (1-12)
    if (mes === 0) { mes = 12; gestion -= 1; }
    for (let i = 0; i < 24; i += 1) {
      const existe = await prisma.matrizControlAportes.findUnique({ where: { empresaId_periodoGestion_periodoMes: { empresaId: empresa.id, periodoGestion: gestion, periodoMes: mes } } });
      if (!existe) break;
      mes -= 1; if (mes === 0) { mes = 12; gestion -= 1; }
    }
    const planilla = await prisma.planillaSalarios.findFirst({ where: { empresaId: empresa.id, estado: { not: 'APROBADA' }, matrizControl: null } });
    await prisma.matrizControlAportes.create({
      data: {
        empresaId: empresa.id, periodoGestion: gestion, periodoMes: mes, estadoAporte: 'EN_MORA', fechaVencimiento: venc,
        planillaSalariosId: planilla?.id ?? null, montoAdeudado: planilla?.totalAporte ?? 0, observaciones: 'Demo de notificación de mora',
      },
    });
    console.log(`Período en mora de demostración creado: ${mes}/${gestion} (vence ${iso(venc)}).`);
  }

  const final = (await detalleMora.consultar({})).empresas.find((e) => e.empresaId === empresa.id);
  console.log(`${RAZON}: etapa=${final?.ultimaAccion ?? 'SIN MORA'} periodos="${final?.periodosEnMora ?? '-'}" celular=${CELULAR}`);
  if (final && final.ultimaAccion !== 'NOTA_DE_AVISO') {
    console.log('AVISO: la empresa ya tenía períodos en mora más antiguos; no se alteraron. Su etapa actual es distinta de NOTA_DE_AVISO.');
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
