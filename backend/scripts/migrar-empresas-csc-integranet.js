/**
 * Migra las 11 empresas de CSCyRA, sus trabajadores afiliados, accesos al Portal,
 * historial de planillas/mora/CUT/UFV/notificaciones y el módulo "Cotizaciones y Mora"
 * (debajo de Consulta Externa) sobre la base restaurada de integranet (Ricardo Mattos).
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const SNAPSHOT_PATH =
  process.env.CSC_SNAPSHOT_PATH ||
  path.resolve(__dirname, '../demo/csc-cotizaciones-snapshot.json');

// Adaptación normativa al esquema Empresa de integranet (<actividad>-<regional>-<correlativo>)
const ADAPTACION_EMPRESAS = {
  1:  { sector: 'MINERIA',      regional: '01', patronal: '100-01-0001' },
  2:  { sector: 'MANUFACTURA',  regional: '02', patronal: '300-02-0001' },
  3:  { sector: 'AGROPECUARIO', regional: '03', patronal: '000-03-0001' },
  4:  { sector: 'SERVICIOS',    regional: '01', patronal: '900-01-0001' },
  5:  { sector: 'SERVICIOS',    regional: '01', patronal: '900-01-0002', nit: '1026111601', razonSocial: 'Servicios Integrales del Altiplano QA SRL' },
  7:  { sector: 'SERVICIOS',    regional: '01', patronal: '900-01-0003' },
  8:  { sector: '410',          regional: '01', patronal: '410-01-0001', razonSocial: 'Constructora Vial Andina SA' },
  9:  { sector: '814',          regional: '01', patronal: '814-01-0001', razonSocial: 'Logística y Transportes Illimani SRL' },
  10: { sector: '420',          regional: '01', patronal: '420-01-0001', razonSocial: 'Empresa Pública Nacional de Vialidad EPNV' },
  11: { sector: '450',          regional: '07', patronal: '450-07-0001', razonSocial: 'Corporación Caminera del Sur SAM' },
  12: { sector: '410',          regional: '03', patronal: '410-03-0001', razonSocial: 'Ingeniería y Puentes del Oriente SRL' },
};

function revive(val) {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map(revive);
  if (typeof val === 'object') {
    if (Object.keys(val).length === 1 && typeof val.__bigint === 'string') return BigInt(val.__bigint);
    if (Object.keys(val).length === 1 && typeof val.__buffer === 'string') return Buffer.from(val.__buffer, 'base64');
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = revive(v);
    return out;
  }
  return val;
}

function normalizarCelular8(valor) {
  if (!valor) return null;
  const digitos = String(valor).replace(/\D/g, '');
  if (digitos.length === 8) return digitos;
  if (digitos.length === 11 && digitos.startsWith('591')) return digitos.slice(3);
  return null;
}

function normalizarTelefonoDigitos(valor) {
  const digitos = String(valor || '').replace(/\D/g, '');
  return digitos || '00000000';
}

function reemplazarPatronalesEnJson(valor, mapaAntiguoANuevo) {
  if (valor === null || valor === undefined) return valor;
  let texto = JSON.stringify(valor);
  for (const [viejo, nuevo] of mapaAntiguoANuevo.entries()) {
    if (viejo) texto = texto.split(viejo).join(nuevo);
  }
  return JSON.parse(texto);
}

async function resolverPasswordConocida(hashActual) {
  const candidatas = ['12345678', 'Portal@2026', 'Portal2026*', 'Admin@2026', 'Demo@2026', 'Demo2026*'];
  for (const clave of candidatas) {
    if (hashActual && await bcrypt.compare(clave, hashActual)) {
      return { password: clave, hash: hashActual };
    }
  }
  const fallback = '12345678';
  return { password: fallback, hash: await bcrypt.hash(fallback, 12) };
}

async function main() {
  const raw = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8'));
  const snap = revive(raw);

  const mapaPatronal = new Map();
  for (const acc of snap.accesosPortal) {
    const nuevo = ADAPTACION_EMPRESAS[acc.empresaId]?.patronal;
    if (acc.numeroPatronal && nuevo) mapaPatronal.set(acc.numeroPatronal, nuevo);
  }

  console.log('1. Deshabilitando triggers de usuario temporalmente para carga histórica...');
  const tablasConTrigger = [
    'empresas',
    'planillas_salarios',
    'detalles_aporte',
    'gestion_declaraciones',
    'gestion_documentos',
    'gestion_verificaciones',
    'gestion_decisiones',
    'gestion_recibos',
    'gestion_eventos',
    'portal_accesos',
  ];
  for (const t of tablasConTrigger) {
    await prisma.$executeRawUnsafe(`ALTER TABLE public."${t}" DISABLE TRIGGER USER;`);
  }

  try {
    console.log('2. Limpiando las empresas de prueba de Ricardo y sus vínculos...');
    await prisma.$executeRawUnsafe(`UPDATE public.usuarios SET srs_empresa_id = NULL WHERE srs_empresa_id IS NOT NULL;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.notificaciones_mora;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.gestion_operacion_evidencias;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.gestion_operacion_comprobantes;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.gestion_operacion_periodos;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.gestion_recibos;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.gestion_decisiones;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.gestion_operaciones;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.gestion_verificaciones;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.gestion_documentos;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.gestion_eventos;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.gestion_declaraciones;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.gestion_reservas_comprobantes;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.portal_sincronizacion;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.portal_accesos;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.cuotas_convenio;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.convenios_pago;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.informes_coactivos;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.notas_cargo;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.notas_aviso;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.sanciones_planilla;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.liquidaciones_mora;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.matriz_control_aportes;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.detalles_aporte;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.planillas_salarios;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.bloqueos_mora;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.cotizaciones_ufv;`);

    await prisma.$executeRawUnsafe(`DELETE FROM public.pagos_subsidio;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.compensaciones;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.solicitudes_reconocimiento;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.ausencias_laborales;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.detalles_planilla_cotizacion;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.planillas_cotizacion;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.detalles_lote_desvinculacion;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.lotes_desvinculacion;`);
    await prisma.$executeRawUnsafe(`UPDATE public.certificados_incapacidad SET cit_empresa_id = NULL, cit_afiliacion_id = NULL WHERE cit_empresa_id IS NOT NULL OR cit_afiliacion_id IS NOT NULL;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.bajas WHERE baj_empresa_id IS NOT NULL OR baj_afiliacion_id IS NOT NULL;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.afiliaciones WHERE afl_empleador_id IS NOT NULL;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.api_tokens WHERE atk_empresa_id IS NOT NULL;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.correlativos_patronales;`);
    await prisma.$executeRawUnsafe(`DELETE FROM public.empresas;`);

    console.log('3. Insertando nuestras 11 empresas adaptadas al esquema de integranet...');
    const correlativos = new Map();
    for (const e of snap.empresas) {
      const cfg = ADAPTACION_EMPRESAS[e.id];
      if (!cfg) throw new Error(`Falta configuración de adaptación para empresa ID ${e.id}`);
      const prefijo = cfg.patronal.slice(0, 6);
      const seq = Number(cfg.patronal.slice(7));
      correlativos.set(prefijo, Math.max(correlativos.get(prefijo) || 0, seq));

      const cel8 = normalizarCelular8(e.celularNotificaciones || e.telefono);
      const correoOf = e.correoNotificaciones || null;

      await prisma.empresa.create({
        data: {
          id: e.id,
          razonSocial: e.razonSocial,
          nit: cfg.nit || normalizarTelefonoDigitos(e.nit),
          numeroPatronal: cfg.patronal,
          celularOficial: cel8,
          correoOficial: correoOf,
          empleadoContacto: e.representanteLegal ? e.representanteLegal.toUpperCase() : null,
          regionalPatronal: cfg.regional,
          tipoEmpleador: e.tipoEmpleador,
          direccion: e.direccion,
          telefono: normalizarTelefonoDigitos(e.telefono),
          sector: cfg.sector,
          estado: 'alta',
          fechaAfiliacion: new Date(e.fechaAfiliacion),
          nroResolucionAsuss: e.nroResolucionAsuss,
          fechaEmisionLicencia: e.fechaEmisionLicencia ? new Date(e.fechaEmisionLicencia) : null,
          representanteLegal: e.representanteLegal ? e.representanteLegal.toUpperCase() : null,
          telefonoRepresentante: cel8,
          correoRepresentante: correoOf,
          correoNotificaciones: e.correoNotificaciones || correoOf,
          celularNotificaciones: e.celularNotificaciones || cel8,
        },
      });
    }

    for (const [prefijo, ultimo] of correlativos.entries()) {
      await prisma.correlativoPatronal.create({ data: { prefijo, ultimo } });
    }

    console.log('4. Vinculando/creando las 57 personas y 54 afiliaciones laborales de nuestras empresas...');
    const mapaPersonaId = new Map();
    for (const p of snap.personas) {
      let existente = null;
      if (p.numeroDocumento) {
        existente = await prisma.persona.findFirst({
          where: {
            tipoDocumento: p.tipoDocumento,
            numeroDocumento: p.numeroDocumento,
            complemento: p.complemento ?? null,
          },
        });
      }
      if (!existente && p.matricula) {
        existente = await prisma.persona.findUnique({ where: { matricula: p.matricula } });
      }
      if (existente) {
        mapaPersonaId.set(p.id, existente.id);
      } else {
        const creada = await prisma.persona.create({
          data: {
            establecimientoId: 1,
            tipoDocumento: p.tipoDocumento,
            numeroDocumento: p.numeroDocumento,
            complemento: p.complemento,
            lugarExpedicion: p.lugarExpedicion,
            nombres: p.nombres,
            primerApellido: p.primerApellido,
            segundoApellido: p.segundoApellido,
            fechaNacimiento: new Date(p.fechaNacimiento),
            sexo: p.sexo,
            nacionalidad: p.nacionalidad,
            estadoCivil: p.estadoCivil,
            matricula: p.matricula,
            fechaDefuncion: p.fechaDefuncion ? new Date(p.fechaDefuncion) : null,
            telefono: p.telefono,
            telefonoMovil: p.telefonoMovil,
            direccion: p.direccion,
            grupoSanguineo: p.grupoSanguineo,
            estadoIdentidad: p.estadoIdentidad,
          },
        });
        mapaPersonaId.set(p.id, creada.id);
      }
    }

    const regionalNombre = { '01': 'La Paz', '02': 'Cochabamba', '03': 'Santa Cruz', '07': 'Tarija' };
    for (const a of snap.afiliaciones) {
      const cfg = ADAPTACION_EMPRESAS[a.empleadorId];
      await prisma.afiliacion.create({
        data: {
          sedeId: 1,
          personaId: mapaPersonaId.get(a.personaId),
          enteGestor: a.enteGestor || 'CSCyRA',
          empleadorId: a.empleadorId,
          condicion: a.condicion,
          condicionDetalle: a.condicionDetalle,
          numeroPatronal: cfg ? cfg.patronal : a.numeroPatronal,
          totalGanado: a.totalGanado,
          cargo: a.cargo,
          regional: a.regional || (cfg ? regionalNombre[cfg.regional] : 'La Paz'),
          fechaInicio: new Date(a.fechaInicio),
          fechaFin: a.fechaFin ? new Date(a.fechaFin) : null,
          estado: a.estado,
          cesantiaHasta: a.cesantiaHasta ? new Date(a.cesantiaHasta) : null,
          motivo: a.motivo,
        },
      });
    }

    for (const r of snap.relaciones) {
      const titularId = mapaPersonaId.get(r.titularPersonaId);
      const benefId = mapaPersonaId.get(r.beneficiarioPersonaId);
      if (!titularId || !benefId) continue;
      const yaExiste = await prisma.relacionFamiliar.findFirst({
        where: { titularPersonaId: titularId, beneficiarioPersonaId: benefId, parentesco: r.parentesco },
      });
      if (!yaExiste) {
        await prisma.relacionFamiliar.create({
          data: {
            sedeId: 1,
            titularPersonaId: titularId,
            beneficiarioPersonaId: benefId,
            parentesco: r.parentesco,
            fechaInicio: new Date(r.fechaInicio),
            fechaFin: r.fechaFin ? new Date(r.fechaFin) : null,
            estado: r.estado,
            prorrogaEstudiosHasta: r.prorrogaEstudiosHasta ? new Date(r.prorrogaEstudiosHasta) : null,
            observacion: r.observacion,
          },
        });
      }
    }

    console.log('5. Migrando credenciales del Portal del Empleador con los nuevos Números Patronales...');
    const credencialesFinales = [];
    for (const acc of snap.accesosPortal) {
      const cfg = ADAPTACION_EMPRESAS[acc.empresaId];
      const resuelta = await resolverPasswordConocida(acc.passwordHash);
      await prisma.accesoPortal.create({
        data: {
          empresaId: acc.empresaId,
          numeroPatronal: cfg.patronal,
          passwordHash: resuelta.hash,
          debeCambiarPassword: false,
          activo: acc.activo,
          version: acc.version,
        },
      });
      const emp = snap.empresas.find((x) => x.id === acc.empresaId);
      credencialesFinales.push({
        id: acc.empresaId,
        razonSocial: emp.razonSocial,
        nit: cfg.nit || normalizarTelefonoDigitos(emp.nit),
        sector: cfg.sector,
        regional: cfg.regional,
        patronalAnterior: acc.numeroPatronal,
        nuevoPatronal: cfg.patronal,
        password: resuelta.password,
      });
    }

    for (const sp of snap.sincronizacionPortal) {
      await prisma.sincronizacionPortal.create({ data: { empresaId: sp.empresaId, version: sp.version } });
    }

    console.log('6. Migrando UFVs, Planillas Salariales, Matriz de Aportes, Trámites CUT y Notificaciones...');
    if (snap.cotizacionesUfv.length) {
      await prisma.cotizacionUfv.createMany({
        data: snap.cotizacionesUfv.map((u) => ({
          id: u.id,
          fecha: new Date(u.fecha),
          valor: u.valor,
          fuente: u.fuente,
          creadoEn: new Date(u.creadoEn),
          actualizadoEn: new Date(u.actualizadoEn),
        })),
      });
    }

    for (const pc of snap.planillasCotizacion) {
      await prisma.planillaCotizacion.create({
        data: {
          id: pc.id,
          sedeId: 1,
          empresaId: pc.empresaId,
          periodoGestion: pc.periodoGestion,
          periodoMes: pc.periodoMes,
          fechaRegistro: new Date(pc.fechaRegistro),
          numeroEmpleados: pc.numeroEmpleados,
          creadoEn: new Date(pc.creadoEn),
          detalles: {
            create: (pc.detalles || []).map((d) => ({
              sedeId: 1,
              tipoAsegurado: d.tipoAsegurado,
              cantidadTitulares: d.cantidadTitulares,
              cantidadBeneficiarios: d.cantidadBeneficiarios,
              montoTitulares: d.montoTitulares,
              montoBeneficiarios: d.montoBeneficiarios,
            })),
          },
        },
      });
    }

    for (const ps of snap.planillasSalarios) {
      await prisma.planillaSalarios.create({
        data: {
          id: ps.id,
          codigoTramite: ps.codigoTramite,
          portalDatos: ps.portalDatos ? reemplazarPatronalesEnJson(ps.portalDatos, mapaPatronal) : undefined,
          presentadaEn: ps.presentadaEn ? new Date(ps.presentadaEn) : null,
          clavePresentacion: ps.clavePresentacion,
          versionPortal: ps.versionPortal,
          empresaId: ps.empresaId,
          periodoGestion: ps.periodoGestion,
          periodoMes: ps.periodoMes,
          fechaPresentacion: new Date(ps.fechaPresentacion),
          numeroEmpleados: ps.numeroEmpleados,
          tipoPlanilla: ps.tipoPlanilla,
          estado: ps.estado,
          totalAporte: ps.totalAporte,
          observaciones: ps.observaciones,
          usuarioRegistroId: ps.usuarioRegistroId,
          creadoEn: new Date(ps.creadoEn),
          actualizadoEn: new Date(ps.actualizadoEn),
        },
      });
    }

    if (snap.detallesAporte.length) {
      await prisma.detalleAporte.createMany({ data: snap.detallesAporte });
    }

    for (const m of snap.matrizControlAportes) {
      await prisma.matrizControlAportes.create({
        data: {
          ...m,
          fechaVencimiento: new Date(m.fechaVencimiento),
          fechaPago: m.fechaPago ? new Date(m.fechaPago) : null,
          creadoEn: new Date(m.creadoEn),
          actualizadoEn: new Date(m.actualizadoEn),
        },
      });
    }

    for (const s of snap.sancionesPlanilla) {
      await prisma.sancionPlanilla.create({
        data: {
          ...s,
          fechaLimitePresentacion: new Date(s.fechaLimitePresentacion),
          fechaPresentacion: new Date(s.fechaPresentacion),
          creadoEn: new Date(s.creadoEn),
        },
      });
    }

    for (const na of snap.notasAviso) {
      await prisma.notaAviso.create({
        data: {
          ...na,
          fechaEmision: new Date(na.fechaEmision),
          fechaVencimiento: new Date(na.fechaVencimiento),
          creadoEn: new Date(na.creadoEn),
        },
      });
    }

    for (const nc of snap.notasCargo) {
      await prisma.notaCargo.create({
        data: {
          ...nc,
          fechaEmision: new Date(nc.fechaEmision),
          creadoEn: new Date(nc.creadoEn),
        },
      });
    }

    for (const ic of snap.informesCoactivos) {
      await prisma.informeCoactivo.create({
        data: {
          ...ic,
          fechaEmision: new Date(ic.fechaEmision),
          creadoEn: new Date(ic.creadoEn),
          actualizadoEn: new Date(ic.actualizadoEn),
        },
      });
    }

    for (const cp of snap.conveniosPago) {
      await prisma.convenioPago.create({
        data: {
          ...cp,
          fechaSuscripcion: new Date(cp.fechaSuscripcion),
          creadoEn: new Date(cp.creadoEn),
          actualizadoEn: new Date(cp.actualizadoEn),
        },
      });
    }

    for (const cc of snap.cuotasConvenio) {
      await prisma.cuotaConvenio.create({
        data: {
          ...cc,
          fechaVencimiento: new Date(cc.fechaVencimiento),
          fechaPago: cc.fechaPago ? new Date(cc.fechaPago) : null,
        },
      });
    }

    for (const bm of snap.bloqueosMora) {
      await prisma.bloqueoMora.create({
        data: {
          ...bm,
          fechaInicio: new Date(bm.fechaInicio),
          fechaFin: bm.fechaFin ? new Date(bm.fechaFin) : null,
          creadoEn: new Date(bm.creadoEn),
          actualizadoEn: new Date(bm.actualizadoEn),
        },
      });
    }

    for (const d of snap.declaracionesGestion) {
      await prisma.declaracionGestion.create({
        data: {
          ...d,
          recibidoEn: new Date(d.recibidoEn),
          datos: reemplazarPatronalesEnJson(d.datos, mapaPatronal),
          pagoVerificado: d.pagoVerificado ?? undefined,
        },
      });
    }

    for (const doc of snap.documentosGestion) {
      await prisma.documentoGestion.create({
        data: { ...doc, creadoEn: new Date(doc.creadoEn) },
      });
    }

    for (const v of snap.verificacionesGestion) {
      await prisma.verificacionGestion.create({
        data: {
          ...v,
          pago: v.pago ?? undefined,
          fecha: new Date(v.fecha),
        },
      });
    }

    for (const rc of snap.reservasComprobante) {
      await prisma.reservaComprobante.create({
        data: { ...rc, creadoEn: new Date(rc.creadoEn) },
      });
    }

    for (const op of snap.operacionesGestion) {
      await prisma.operacionGestion.create({
        data: { ...op, creadoEn: new Date(op.creadoEn) },
      });
    }

    for (const dec of snap.decisionesGestion) {
      await prisma.decisionGestion.create({
        data: { ...dec, fecha: new Date(dec.fecha) },
      });
    }

    for (const rec of snap.recibosGestion) {
      await prisma.reciboGestion.create({
        data: {
          ...rec,
          fecha: new Date(rec.fecha),
          datos: rec.datos ? reemplazarPatronalesEnJson(rec.datos, mapaPatronal) : undefined,
        },
      });
    }

    for (const pop of snap.periodosOperacionGestion) {
      await prisma.periodoOperacionGestion.create({ data: pop });
    }

    for (const cop of snap.comprobantesOperacionGestion) {
      await prisma.comprobanteOperacionGestion.create({
        data: { ...cop, fecha: new Date(cop.fecha) },
      });
    }

    for (const ev of snap.evidenciasOperacionGestion) {
      await prisma.evidenciaOperacionGestion.create({
        data: { ...ev, fecha: new Date(ev.fecha) },
      });
    }

    for (const evg of snap.eventosGestion) {
      await prisma.eventoGestion.create({
        data: { ...evg, fecha: new Date(evg.fecha) },
      });
    }

    for (const nm of snap.notificacionesMora) {
      let msg = nm.mensaje;
      let asunto = nm.asunto;
      for (const [viejo, nuevo] of mapaPatronal.entries()) {
        msg = msg.split(viejo).join(nuevo);
        asunto = asunto.split(viejo).join(nuevo);
      }
      await prisma.notificacionMora.create({
        data: {
          ...nm,
          asunto,
          mensaje: msg,
          respuestaExterna: nm.respuestaExterna ?? undefined,
          enviadoEn: new Date(nm.enviadoEn),
        },
      });
    }

    console.log('7. Configurando Módulo "Cotizaciones y Mora" justo debajo de Consulta Externa (EMR)...');
    await prisma.modulo.updateMany({ where: { grupo: 'ADMINISTRACIÓN' }, data: { grupo: 'Administración' } });
    const consultaExterna = await prisma.modulo.findFirst({ where: { ruta: '/consulta-externa' } });
    const ordenObjetivo = (consultaExterna?.orden ?? 3) + 1;

    let moduloCotiz = await prisma.modulo.findFirst({ where: { ruta: '/cotizaciones' } });
    if (!moduloCotiz) {
      await prisma.modulo.updateMany({
        where: { orden: { gte: ordenObjetivo } },
        data: { orden: { increment: 1 } },
      });
      moduloCotiz = await prisma.modulo.create({
        data: {
          nombre: 'Cotizaciones y Mora',
          descripcion: 'Gestión de planillas salariales, cálculo de aportes, matriz de mora y cobranza',
          icono: 'calculator-outline',
          ruta: '/cotizaciones',
          orden: ordenObjetivo,
          color: '#0B4FC4',
          grupo: 'EMR',
          activo: true,
        },
      });
    } else {
      moduloCotiz = await prisma.modulo.update({
        where: { id: moduloCotiz.id },
        data: { grupo: 'EMR', orden: ordenObjetivo, activo: true, color: '#0B4FC4' },
      });
    }

    await prisma.itemMenu.deleteMany({ where: { moduloId: moduloCotiz.id } });
    await prisma.itemMenu.createMany({
      data: [
        {
          moduloId: moduloCotiz.id,
          nombre: 'Gestión de Planillas',
          icono: 'receipt-outline',
          ruta: '/cotizaciones/planillas',
          orden: 1,
          activo: true,
        },
        {
          moduloId: moduloCotiz.id,
          nombre: 'Reportes Generales y Mora',
          icono: 'calendar-outline',
          ruta: '/cotizaciones/reportes-generales',
          orden: 2,
          activo: true,
        },
        {
          moduloId: moduloCotiz.id,
          nombre: 'Convenios y Cobranza',
          icono: 'document-text-outline',
          ruta: '/cotizaciones/convenios',
          orden: 3,
          activo: true,
        },
      ],
    });

    const rolCotiz = await prisma.rol.upsert({
      where: { codigo: 'cotizaciones' },
      update: { nombre: 'Operador de Cotizaciones', estado: 'activo' },
      create: {
        nombre: 'Operador de Cotizaciones',
        codigo: 'cotizaciones',
        descripcion: 'Recepción de planillas patronales, control de mora, convenios y notificaciones CSC',
        estado: 'activo',
      },
    });

    const rolesPermitidos = [1, 5, 6, rolCotiz.id];
    for (const rId of rolesPermitidos) {
      const rolExiste = await prisma.rol.findUnique({ where: { id: rId } });
      if (rolExiste) {
        await prisma.moduloRol.upsert({
          where: { moduloId_rolId: { moduloId: moduloCotiz.id, rolId: rId } },
          update: {},
          create: { moduloId: moduloCotiz.id, rolId: rId },
        });
      }
    }

    const hashOperador = await bcrypt.hash('Cotizaciones@2026', 10);
    await prisma.usuario.upsert({
      where: { usuario: 'cotizaciones' },
      update: { rolId: rolCotiz.id, establecimientoId: 1, estado: 'activo', passwordHash: hashOperador },
      create: {
        nombre: 'Operador',
        apellido: 'Cotizaciones CSC',
        email: 'cotizaciones@integra.gob.bo',
        usuario: 'cotizaciones',
        passwordHash: hashOperador,
        rolId: rolCotiz.id,
        establecimientoId: 1,
        estado: 'activo',
        cargo: 'Analista de Cotizaciones y Mora',
      },
    });

    // Sincronizar secuencias PostgreSQL
    const secuencias = [
      ['empresas', 'mpr_id'],
      ['personas', 'per_id'],
      ['afiliaciones', 'afl_id'],
      ['relaciones_familiares', 'rlf_id'],
      ['modulos', 'mdl_id'],
      ['menus', 'mns_id'],
      ['roles', 'rls_id'],
      ['usuarios', 'srs_id'],
      ['planillas_cotizacion', 'plc_id'],
      ['detalles_planilla_cotizacion', 'dpc_id'],
      ['planillas_salarios', 'pls_id'],
      ['detalles_aporte', 'dap_id'],
      ['matriz_control_aportes', 'mca_id'],
      ['liquidaciones_mora', 'lqm_id'],
      ['sanciones_planilla', 'spl_id'],
      ['notas_aviso', 'nav_id'],
      ['notas_cargo', 'nca_id'],
      ['informes_coactivos', 'ipc_id'],
      ['convenios_pago', 'cvp_id'],
      ['cuotas_convenio', 'cuc_id'],
      ['bloqueos_mora', 'blm_id'],
      ['cotizaciones_ufv', 'ufv_id'],
      ['notificaciones_mora', 'ntm_id'],
    ];
    for (const [tabla, col] of secuencias) {
      await prisma.$executeRawUnsafe(
        `SELECT setval(pg_get_serial_sequence('public."${tabla}"', '${col}'), COALESCE((SELECT MAX("${col}") FROM public."${tabla}"), 1), (SELECT COUNT(*) > 0 FROM public."${tabla}"));`
      );
    }

    console.log('\n=== CREDENCIALES ACTUALIZADAS DEL PORTAL DEL EMPLEADOR (11 EMPRESAS) ===');
    console.table(credencialesFinales);
  } finally {
    console.log('8. Rehabilitando triggers de usuario...');
    for (const t of tablasConTrigger) {
      await prisma.$executeRawUnsafe(`ALTER TABLE public."${t}" ENABLE TRIGGER USER;`);
    }
  }
}

main()
  .catch((err) => {
    console.error('Error en migración:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
