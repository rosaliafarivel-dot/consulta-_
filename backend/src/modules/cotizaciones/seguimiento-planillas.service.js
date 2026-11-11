const prisma = require('../../config/prisma-client');
const { calcularFechaLimite } = require('./cotizaciones.service');

// DATE de PostgreSQL se conserva como día civil; los instantes usan La Paz.
function diaLocal(valor = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(valor));
}
function fechaCivil(valor) {
  if (!valor) return null;
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString().slice(0, 10);
}
const diasEntre = (desde, hasta) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86400000);

function clasificar(empresa, planilla, matriz, hoy) {
  const gestion = planilla?.periodoGestion ?? matriz?.periodoGestion;
  const mes = planilla?.periodoMes ?? matriz?.periodoMes;
  const periodo = Number.isInteger(gestion) && gestion > 0 && Number.isInteger(mes) && mes >= 1 && mes <= 12
    ? `${gestion}-${String(mes).padStart(2, '0')}` : null;
  const maximo = periodo ? fechaCivil(calcularFechaLimite(gestion, mes)) : null;
  const individual = fechaCivil(planilla?.sancion?.fechaLimitePresentacion) || fechaCivil(matriz?.fechaVencimiento);
  const fechaLimite = individual && maximo ? (individual < maximo ? individual : maximo) : individual || maximo;
  const recibos = planilla?.recibosAporte || [];
  const conciliado = recibos.find(r => r.estado === 'CONCILIADO' && r.reciboOficial);
  const alDia = matriz?.estadoAporte === 'VIGENTE' || Boolean(conciliado);
  const reciboPendiente = recibos.find(r => ['PENDIENTE_PAGO', 'PAGADO'].includes(r.estado));
  const deuda = matriz && Number(matriz.montoAdeudado) > 0 ? Number(matriz.montoAdeudado) : null;
  const porPagar = Boolean(reciboPendiente || deuda || ['EN_MORA', 'EN_CONVENIO', 'COACTIVO'].includes(matriz?.estadoAporte));
  const pendiente = ['BORRADOR', 'PRESENTADA', 'OBSERVADA'].includes(planilla?.estado) || matriz?.estadoAporte === 'PENDIENTE';
  const diasRestantes = fechaLimite ? diasEntre(hoy, fechaLimite) : null;
  let categoria = alDia ? 'AL_DIA' : porPagar ? 'POR_PAGAR' : pendiente ? 'PENDIENTE' : 'SIN_CLASIFICAR';
  if (!alDia && (porPagar || pendiente) && diasRestantes !== null && diasRestantes < 0) categoria = 'FUERA_PLAZO';
  const fechaPago = fechaCivil(matriz?.fechaPago) || (conciliado ? diaLocal(conciliado.reciboOficial.fechaDeposito) : null);
  return {
    clave: planilla ? `planilla-${planilla.id}` : matriz ? `matriz-${matriz.id}` : `empresa-${empresa.id}`,
    empresaId: empresa.id, razonSocial: empresa.razonSocial, nit: empresa.nit,
    planillaId: planilla?.id ?? null, periodo, categoria,
    estado: planilla?.estado || matriz?.estadoAporte || 'SIN PLANILLAS',
    estadoAporte: matriz?.estadoAporte || null, estadoPago: recibos[0]?.estado || null,
    fechaRegistro: planilla?.creadoEn ? diaLocal(planilla.creadoEn) : null,
    fechaLimite, fechaPago, diasRestantes,
    diasVencidos: diasRestantes === null ? null : Math.max(0, -diasRestantes),
    regularizadaFueraPlazo: Boolean(alDia && fechaPago && fechaLimite && fechaPago > fechaLimite),
    // Un depósito reportado no equivale a un pago conciliado ni reduce el saldo.
    importePendiente: alDia ? null : deuda ?? (reciboPendiente?.estado === 'PENDIENTE_PAGO' ? Number(reciboPendiente.totalLiquidado) : null),
    indicador: categoria === 'PENDIENTE' && diasRestantes !== null
      ? diasRestantes === 0 ? 'Vence hoy' : diasRestantes <= 7 ? 'Próximo a vencer' : 'Pendiente'
      : null,
  };
}

function construirRespuesta(empresas, filtros = {}, ahora = new Date()) {
  const hoy = diaLocal(ahora);
  const consulta = String(filtros.q || '').trim().toLocaleLowerCase('es');
  const registros = empresas.flatMap(empresa => {
    const planillas = empresa.planillasSalarios || [];
    const matrices = empresa.matrizAportes || [];
    const filas = planillas.map(p => clasificar(empresa, p, matrices.find(m => m.planillaSalariosId === p.id
      || (m.periodoGestion === p.periodoGestion && m.periodoMes === p.periodoMes)), hoy));
    matrices.filter(m => !planillas.some(p => p.id === m.planillaSalariosId
      || (p.periodoGestion === m.periodoGestion && p.periodoMes === m.periodoMes)))
      .forEach(m => filas.push(clasificar(empresa, null, m, hoy)));
    return filas.length ? filas : [clasificar(empresa, null, null, hoy)];
  }).filter(r => !consulta || `${r.razonSocial} ${r.nit} ${r.empresaId} ${r.periodo || ''} ${r.periodo ? r.periodo.slice(5) + '/' + r.periodo.slice(0, 4) : ''}`.toLocaleLowerCase('es').includes(consulta));
  const resumen = { empresas: new Set(registros.map(r => r.empresaId)).size, PENDIENTE: 0, POR_PAGAR: 0, AL_DIA: 0, FUERA_PLAZO: 0, SIN_CLASIFICAR: 0 };
  registros.forEach(r => resumen[r.categoria]++);
  const categorias = ['PENDIENTE', 'POR_PAGAR', 'AL_DIA', 'FUERA_PLAZO', 'SIN_CLASIFICAR'];
  const categoria = categorias.includes(filtros.categoria) ? filtros.categoria : 'TODAS';
  const filtrados = registros.filter(r => categoria === 'TODAS' || r.categoria === categoria);
  const sentido = filtros.orden === 'desc' ? -1 : 1;
  const fechaOrden = r => r.categoria === 'AL_DIA' ? r.fechaPago : r.fechaLimite;
  filtrados.sort((a, b) => {
    if (categoria === 'TODAS' && a.categoria !== b.categoria) return categorias.indexOf(a.categoria) - categorias.indexOf(b.categoria);
    const fa = fechaOrden(a), fb = fechaOrden(b);
    if (!fa || !fb) return fa ? -1 : fb ? 1 : a.clave.localeCompare(b.clave);
    return sentido * fa.localeCompare(fb) || a.clave.localeCompare(b.clave);
  });
  const limite = 25;
  const paginas = Math.max(1, Math.ceil(filtrados.length / limite));
  const pagina = Math.min(paginas, Math.max(1, Math.floor(Number(filtros.pagina) || 1)));
  return { registros: filtrados.slice((pagina - 1) * limite, pagina * limite), resumen,
    total: filtrados.length, pagina, paginas, fechaConsulta: hoy };
}

async function consultar(filtros) {
  // Mismo alcance autenticado que el listado general de empresas y planillas.
  // Sólo lectura: no modifica estados financieros ni genera sanciones.
  const empresas = await prisma.empresa.findMany({
    select: { id: true, razonSocial: true, nit: true,
      matrizAportes: true,
      planillasSalarios: { include: { sancion: true } },
    },
  });
  let advertencia = null;
  let recibos = [];
  try {
    recibos = await prisma.reciboAporte.findMany({
      orderBy: { id: 'desc' }, include: { reciboOficial: true },
    });
  } catch (error) {
    // Compatibilidad explícita con instalaciones anteriores al módulo de recibos.
    // No ocultar fallos de conexión ni ausencia de las tablas principales.
    if (error.code !== 'P2021' || !/recibos_aporte|recibos_oficiales_caja/.test(error.meta?.table || '')) throw error;
    advertencia = 'Las tablas de recibos todavía no están disponibles en esta base de datos. El seguimiento usa las planillas y la matriz existentes; los pagos por recibo no se pueden verificar hasta actualizar el esquema de recibos.';
  }
  const porPlanilla = new Map();
  recibos.forEach(recibo => {
    const lista = porPlanilla.get(recibo.planillaSalariosId) || [];
    lista.push(recibo);
    porPlanilla.set(recibo.planillaSalariosId, lista);
  });
  empresas.forEach(empresa => empresa.planillasSalarios.forEach(planilla => {
    planilla.recibosAporte = porPlanilla.get(planilla.id) || [];
  }));
  return { ...construirRespuesta(empresas, filtros), advertencia };
}
module.exports = { consultar, construirRespuesta, diaLocal };
