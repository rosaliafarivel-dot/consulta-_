// Migra usuarios.json, roles.json, modulos.json y menus.json (Fase 0) a PostgreSQL,
// hasheando las contraseñas en texto plano con bcrypt.
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');
const { requiereRepresentanteLegal } = require('../src/utils/empresa');
const { sembrarVehiculos } = require('./datos-vehiculos');
const { sembrarMantenimiento } = require('./datos-mantenimiento');

const prisma = new PrismaClient();
const DATA_DIR = path.resolve(__dirname, '../../frontend/src/assets/data');

function leerJson(archivo) {
  const contenido = fs.readFileSync(path.join(DATA_DIR, archivo), 'utf-8');
  return JSON.parse(contenido);
}

async function seedRoles() {
  const { roles } = leerJson('roles.json');
  for (const r of roles) {
    await prisma.rol.upsert({
      where: { id: r.rls_id },
      update: {
        nombre: r.rls_nombre,
        codigo: r.rls_codigo,
        descripcion: r.rls_descripcion,
        estado: r.rls_estado,
      },
      create: {
        id: r.rls_id,
        nombre: r.rls_nombre,
        codigo: r.rls_codigo,
        descripcion: r.rls_descripcion,
        estado: r.rls_estado,
      },
    });
  }
  console.log(`Roles migrados: ${roles.length}`);
}

async function seedUsuarios() {
  const { usuarios } = leerJson('usuarios.json');
  for (const u of usuarios) {
    const passwordHash = await bcrypt.hash(u.srs_contrasena, 10);
    await prisma.usuario.upsert({
      where: { id: u.srs_id },
      update: {
        nombre: u.srs_nombre,
        apellido: u.srs_apellido,
        email: u.srs_email,
        usuario: u.srs_usuario,
        passwordHash,
        rolId: u.srs_rol_id,
        establecimientoId: u.srs_establecimiento_id ?? null,
        estado: u.srs_estado,
      },
      create: {
        id: u.srs_id,
        nombre: u.srs_nombre,
        apellido: u.srs_apellido,
        email: u.srs_email,
        usuario: u.srs_usuario,
        passwordHash,
        rolId: u.srs_rol_id,
        establecimientoId: u.srs_establecimiento_id ?? null,
        estado: u.srs_estado,
        creadoEn: new Date(u.srs_creado_en),
      },
    });
  }
  console.log(`Usuarios migrados: ${usuarios.length} (contraseñas originales conservadas, ahora hasheadas con bcrypt)`);
}

async function seedModulos() {
  const { modulos } = leerJson('modulos.json');
  for (const m of modulos) {
    await prisma.modulo.upsert({
      where: { id: m.mdl_id },
      update: {
        nombre: m.mdl_nombre,
        descripcion: m.mdl_descripcion,
        icono: m.mdl_icono,
        ruta: m.mdl_ruta,
        orden: m.mdl_orden,
        color: m.mdl_color,
        grupo: m.mdl_grupo ?? null,
        activo: m.mdl_activo,
      },
      create: {
        id: m.mdl_id,
        nombre: m.mdl_nombre,
        descripcion: m.mdl_descripcion,
        icono: m.mdl_icono,
        ruta: m.mdl_ruta,
        orden: m.mdl_orden,
        color: m.mdl_color,
        grupo: m.mdl_grupo ?? null,
        activo: m.mdl_activo,
      },
    });

    for (const rolId of m.mdl_roles) {
      await prisma.moduloRol.upsert({
        where: { moduloId_rolId: { moduloId: m.mdl_id, rolId } },
        update: {},
        create: { moduloId: m.mdl_id, rolId },
      });
    }
  }
  const rolChofer = await prisma.rol.findUnique({ where: { codigo: 'chofer' }, select: { id: true } });
  if (rolChofer) {
    await prisma.moduloRol.upsert({
      where: { moduloId_rolId: { moduloId: 23, rolId: rolChofer.id } },
      update: {},
      create: { moduloId: 23, rolId: rolChofer.id },
    });
  }
  console.log(`Módulos migrados: ${modulos.length}`);
}

async function seedMenus() {
  const { menus } = leerJson('menus.json');
  for (const m of menus) {
    await prisma.itemMenu.upsert({
      where: { id: m.mns_id },
      update: {
        moduloId: m.mns_modulo_id,
        nombre: m.mns_nombre,
        icono: m.mns_icono,
        ruta: m.mns_ruta,
        padreId: m.mns_padre_id,
        orden: m.mns_orden,
        activo: m.mns_activo,
        grupo: m.mns_grupo ?? null,
      },
      create: {
        id: m.mns_id,
        moduloId: m.mns_modulo_id,
        nombre: m.mns_nombre,
        icono: m.mns_icono,
        ruta: m.mns_ruta,
        padreId: m.mns_padre_id,
        orden: m.mns_orden,
        activo: m.mns_activo,
        grupo: m.mns_grupo ?? null,
      },
    });
  }
  console.log(`Menús migrados: ${menus.length}`);
}

// La migración crea Fichaje antes de cargar los roles en una instalación nueva.
// Usar las rutas evita asumir que todos los centros tienen los mismos IDs.
async function seedAccesosFichaje() {
  const modulo = await prisma.modulo.findFirst({
    where: { ruta: '/fichaje', activo: true },
    include: { menus: true, moduloRoles: true },
  });
  if (!modulo || modulo.moduloRoles.length) return;
  const secciones = {
    admin: modulo.menus.map(m => m.ruta),
    recepcionista: ['/fichaje/turnos', '/fichaje/llamados'],
    medico: ['/fichaje/consultorios', '/fichaje/llamados'],
    enfermeria: ['/fichaje/signos-vitales', '/fichaje/llamados'],
  };
  const roles = await prisma.rol.findMany({ where: { codigo: { in: Object.keys(secciones) } } });
  if (!roles.some(r => r.codigo === 'admin')) return;
  await prisma.$transaction([
    prisma.menuRol.createMany({
      data: roles.flatMap(r => modulo.menus.filter(m => secciones[r.codigo].includes(m.ruta))
        .map(m => ({ menuId: m.id, rolId: r.id }))),
      skipDuplicates: true,
    }),
    prisma.moduloRol.createMany({
      data: roles.map(r => ({ moduloId: modulo.id, rolId: r.id })),
      skipDuplicates: true,
    }),
  ]);
}

async function seedEstablecimientos() {
  const { establecimientos } = leerJson('establecimientos.json');
  for (const e of establecimientos) {
    const data = {
      nombre: e.stb_nombre,
      tipo: e.stb_tipo,
      departamento: e.stb_departamento,
      ciudad: e.stb_ciudad,
      direccion: e.stb_direccion,
      telefono: e.stb_telefono,
      nivel: e.stb_nivel,
      enteGestor: e.stb_ente_gestor,
      estado: e.stb_estado,
      adminUsuarioId: e.stb_admin_usuario_id ?? null,
    };
    await prisma.establecimiento.upsert({
      where: { id: e.stb_id },
      update: data,
      create: { id: e.stb_id, ...data },
    });
  }
  console.log(`Establecimientos migrados: ${establecimientos.length}`);
}

async function seedEspecialidades() {
  const { especialidades } = leerJson('especialidades.json');
  for (const e of especialidades) {
    const data = {
      nombre: e.spc_nombre,
      codigo: e.spc_codigo ?? null,
      descripcion: e.spc_descripcion,
      duracionConsulta: e.spc_duracion_consulta,
      fichasVirtuales: e.spc_fichas_virtuales,
      fichasPresenciales: e.spc_fichas_presenciales,
      activa: e.spc_activa,
    };
    await prisma.especialidad.upsert({
      where: { id: e.spc_id },
      update: data,
      create: { id: e.spc_id, ...data },
    });
  }
  console.log(`Especialidades migradas: ${especialidades.length}`);
}

async function seedConsultorios() {
  const { consultorios } = leerJson('consultorios.json');
  for (const c of consultorios) {
    const data = {
      nombre: c.cns_nombre,
      establecimientoId: c.cns_establecimiento_id,
      especialidadId: c.cns_especialidad_id,
      piso: c.cns_piso,
      numero: c.cns_numero,
      activo: c.cns_activo,
    };
    await prisma.consultorio.upsert({
      where: { id: c.cns_id },
      update: data,
      create: { id: c.cns_id, ...data },
    });
  }
  console.log(`Consultorios migrados: ${consultorios.length}`);
}

async function seedMedicos() {
  const { medicos } = leerJson('medicos.json');
  for (const m of medicos) {
    const data = {
      ci: m.mdc_ci,
      nombre: m.mdc_nombre,
      apellidoPaterno: m.mdc_apellido_paterno,
      apellidoMaterno: m.mdc_apellido_materno,
      registroProfesional: m.mdc_registro_profesional,
      especialidadId: m.mdc_especialidad_id,
      establecimientoId: m.mdc_establecimiento_id,
      telefono: m.mdc_telefono,
      email: m.mdc_email,
      usuarioId: m.mdc_usuario_id || null,
      estado: m.mdc_estado,
      costoHora: m.mdc_costo_hora ?? null,
    };
    await prisma.medico.upsert({
      where: { id: m.mdc_id },
      update: data,
      create: { id: m.mdc_id, ...data },
    });
  }
  console.log(`Médicos migrados: ${medicos.length}`);
}

async function seedEnfermeras() {
  const { enfermeras } = leerJson('enfermeras.json');
  for (const e of enfermeras) {
    const data = {
      ci: e.enf_ci,
      nombre: e.enf_nombre,
      apellidoPaterno: e.enf_apellido_paterno,
      apellidoMaterno: e.enf_apellido_materno,
      registroProfesional: e.enf_registro_profesional,
      area: e.enf_area,
      establecimientoId: e.enf_establecimiento_id,
      telefono: e.enf_telefono,
      email: e.enf_email,
      usuarioId: e.enf_usuario_id || null,
      estado: e.enf_estado,
    };
    await prisma.enfermera.upsert({
      where: { id: e.enf_id },
      update: data,
      create: { id: e.enf_id, ...data },
    });
  }
  console.log(`Enfermeras migradas: ${enfermeras.length}`);
}

async function seedDiagnosticos() {
  const { diagnosticos } = leerJson('diagnosticos.json');
  for (const d of diagnosticos) {
    const data = {
      codigoCie10: d.dgn_codigo_cie10,
      nombre: d.dgn_nombre,
      categoria: d.dgn_categoria,
      activo: d.dgn_activo,
    };
    await prisma.diagnostico.upsert({
      where: { id: d.dgn_id },
      update: data,
      create: { id: d.dgn_id, ...data },
    });
  }
  console.log(`Diagnósticos migrados: ${diagnosticos.length}`);
}

async function seedMedicamentos() {
  const { medicamentos } = leerJson('medicamentos.json');
  for (const m of medicamentos) {
    const data = {
      codigo: m.mdm_codigo,
      nombreComercial: m.mdm_nombre_comercial,
      principioActivo: m.mdm_principio_activo,
      concentracion: m.mdm_concentracion,
      formaFarmaceutica: m.mdm_forma_farmaceutica,
      viaAdministracion: m.mdm_via_administracion,
      grupoTerapeutico: m.mdm_grupo_terapeutico,
      estado: m.mdm_estado,
    };
    await prisma.medicamento.upsert({
      where: { id: m.mdm_id },
      update: data,
      create: { id: m.mdm_id, ...data },
    });
  }
  console.log(`Medicamentos migrados: ${medicamentos.length}`);
}

async function seedAlmacenes() {
  const { almacenes } = leerJson('almacenes.json');
  for (const a of almacenes) {
    const data = {
      codigo: a.alm_codigo,
      nombre: a.alm_nombre,
      ubicacion: a.alm_ubicacion,
      tipo: a.alm_tipo,
      activo: a.alm_activo,
    };
    await prisma.almacen.upsert({
      where: { id: a.alm_id },
      update: data,
      create: { id: a.alm_id, ...data },
    });
  }
  console.log(`Almacenes migrados: ${almacenes.length}`);
}

async function seedEmpresas() {
  const { empresas } = leerJson('empresas.json');
  for (const e of empresas) {
    const data = {
      razonSocial: e.mpr_razon_social,
      nit: e.mpr_nit,
      direccion: e.mpr_direccion,
      telefono: e.mpr_telefono,
      sector: e.mpr_sector,
      tipoEmpleador: e.mpr_tipo_empleador ?? 'PRIVADO',
      estado: e.mpr_estado,
      fechaAfiliacion: new Date(e.mpr_fecha_afiliacion),
      nroResolucionAsuss: e.mpr_nro_resolucion_asuss ?? null,
      fechaEmisionLicencia: e.mpr_fecha_emision_licencia
        ? new Date(e.mpr_fecha_emision_licencia)
        : null,
      // Un INDEPENDIENTE no tiene representante legal; ver utils/empresa.js.
      representanteLegal: requiereRepresentanteLegal(e.mpr_tipo_empleador)
        ? (e.mpr_representante_legal ?? null)
        : null,
    };
    await prisma.empresa.upsert({
      where: { id: e.mpr_id },
      update: data,
      create: { id: e.mpr_id, ...data },
    });
  }
  console.log(`Empresas migradas: ${empresas.length}`);
}

/**
 * Planillas de cotización con su detalle por tipo de asegurado.
 *
 * El detalle se reemplaza entero en cada corrida: la planilla es una unidad y
 * casar renglón por renglón sólo dejaría filas huérfanas de corridas viejas.
 */
async function seedPlanillasCotizacion() {
  const { planillas } = leerJson('planillas-cotizacion.json');
  for (const p of planillas) {
    const cabecera = {
      empresaId: p.plc_empresa_id,
      periodoGestion: p.plc_periodo_gestion,
      periodoMes: p.plc_periodo_mes,
      fechaRegistro: new Date(p.plc_fecha_registro),
      numeroEmpleados: p.plc_numero_empleados,
    };
    const detalles = (p.detalles ?? []).map((d) => ({
      tipoAsegurado: d.dpc_tipo_asegurado,
      cantidadTitulares: d.dpc_cantidad_titulares ?? 0,
      cantidadBeneficiarios: d.dpc_cantidad_beneficiarios ?? 0,
      montoTitulares: d.dpc_monto_titulares ?? 0,
      montoBeneficiarios: d.dpc_monto_beneficiarios ?? 0,
    }));

    await prisma.detallePlanillaCotizacion.deleteMany({ where: { planillaId: p.plc_id } });
    await prisma.planillaCotizacion.upsert({
      where: { id: p.plc_id },
      update: { ...cabecera, detalles: { create: detalles } },
      create: { id: p.plc_id, ...cabecera, detalles: { create: detalles } },
    });
  }
  console.log(`Planillas de cotización migradas: ${planillas.length}`);
}

/**
 * Bajas. Arranca vacía a propósito (ver el comentario del JSON): existe para
 * que la tabla no quede sin semilla, que es como se pierden datos en el
 * próximo `migrate reset`.
 *
 * No cierra afiliaciones ni relaciones: eso lo hace el service al registrar la
 * baja. Sembrar una fila acá sólo repone la constancia del trámite.
 */
async function seedBajas() {
  const { bajas } = leerJson('bajas.json');
  for (const b of bajas) {
    const data = {
      personaId: b.baj_persona_id,
      tipo: b.baj_tipo,
      causal: b.baj_causal,
      causalDetalle: b.baj_causal_detalle ?? null,
      fechaHechoGenerador: new Date(b.baj_fecha_hecho_generador),
      fechaPresentacion: new Date(b.baj_fecha_presentacion),
      empresaId: b.baj_empresa_id ?? null,
      afiliacionId: b.baj_afiliacion_id ?? null,
      relacionId: b.baj_relacion_id ?? null,
      mesesCotizados: b.baj_meses_cotizados ?? null,
      cesantiaHasta: b.baj_cesantia_hasta ? new Date(b.baj_cesantia_hasta) : null,
      estado: b.baj_estado ?? 'REGISTRADA',
      observacion: b.baj_observacion ?? null,
    };
    await prisma.baja.upsert({
      where: { id: b.baj_id },
      update: data,
      create: { id: b.baj_id, ...data },
    });
  }
  console.log(`Bajas migradas: ${bajas.length}`);
}

async function seedPersonas() {
  const { personas } = leerJson('personas.json');
  for (const p of personas) {
    const data = {
      tipoDocumento: p.per_tipo_documento,
      numeroDocumento: p.per_numero_documento ?? null,
      complemento: p.per_complemento ?? null,
      lugarExpedicion: p.per_lugar_expedicion ?? null,
      nombres: p.per_nombres,
      primerApellido: p.per_primer_apellido,
      segundoApellido: p.per_segundo_apellido ?? null,
      fechaNacimiento: new Date(p.per_fecha_nacimiento),
      sexo: p.per_sexo,
      nacionalidad: p.per_nacionalidad ?? null,
      estadoCivil: p.per_estado_civil ?? null,
      telefono: p.per_telefono ?? null,
      telefonoMovil: p.per_telefono_movil ?? null,
      direccion: p.per_direccion ?? null,
      grupoSanguineo: p.per_grupo_sanguineo ?? null,
      estadoIdentidad: p.per_estado_identidad ?? 'PENDIENTE',
    };
    await prisma.persona.upsert({
      where: { id: p.per_id },
      update: data,
      create: { id: p.per_id, ...data },
    });
  }
  console.log(`Personas migradas: ${personas.length}`);
}

async function seedAfiliaciones() {
  const { afiliaciones } = leerJson('afiliaciones.json');
  for (const a of afiliaciones) {
    const data = {
      personaId: a.afl_persona_id,
      enteGestor: a.afl_ente_gestor,
      empleadorId: a.afl_empleador_id ?? null,
      condicion: a.afl_condicion,
      // Sólo tiene sentido con la condición OTROS; ver afiliaciones.service.js.
      condicionDetalle: a.afl_condicion === 'OTROS' ? (a.afl_condicion_detalle ?? null) : null,
      numeroPatronal: a.afl_numero_patronal ?? null,
      totalGanado: a.afl_total_ganado ?? null,
      cargo: a.afl_cargo ?? null,
      regional: a.afl_regional ?? null,
      fechaInicio: new Date(a.afl_fecha_inicio),
      fechaFin: a.afl_fecha_fin ? new Date(a.afl_fecha_fin) : null,
      estado: a.afl_estado,
      motivo: a.afl_motivo ?? null,
    };
    await prisma.afiliacion.upsert({
      where: { id: a.afl_id },
      update: data,
      create: { id: a.afl_id, ...data },
    });
  }
  console.log(`Afiliaciones migradas: ${afiliaciones.length}`);
}

async function seedDocumentosRespaldo() {
  const documentos = leerJson('documentos-respaldo.json').documentos_respaldo;
  for (const d of documentos) {
    const data = {
      personaId: d.dcr_persona_id ?? null,
      tipoDocumento: d.dcr_tipo_documento,
      numeroDocumento: d.dcr_numero_documento ?? null,
      fechaEmision: d.dcr_fecha_emision ? new Date(d.dcr_fecha_emision) : null,
      entidadEmisora: d.dcr_entidad_emisora ?? null,
      estadoValidacion: d.dcr_estado_validacion,
      observacion: d.dcr_observacion ?? null,
      usuarioRegistro: d.dcr_usuario_registro ?? null,
    };
    await prisma.documentoRespaldo.upsert({
      where: { id: d.dcr_id },
      update: data,
      create: { id: d.dcr_id, ...data },
    });
  }
  console.log(`Documentos de respaldo migrados: ${documentos.length}`);
}

async function seedRelacionesFamiliares() {
  const relaciones = leerJson('relaciones-familiares.json').relaciones_familiares;
  for (const r of relaciones) {
    const data = {
      titularPersonaId: r.rlf_titular_persona_id,
      beneficiarioPersonaId: r.rlf_beneficiario_persona_id,
      parentesco: r.rlf_parentesco,
      fechaInicio: new Date(r.rlf_fecha_inicio),
      fechaFin: r.rlf_fecha_fin ? new Date(r.rlf_fecha_fin) : null,
      estado: r.rlf_estado,
      documentoRespaldoId: r.rlf_documento_respaldo_id ?? null,
      observacion: r.rlf_observacion ?? null,
    };
    await prisma.relacionFamiliar.upsert({
      where: { id: r.rlf_id },
      update: data,
      create: { id: r.rlf_id, ...data },
    });
  }
  console.log(`Relaciones familiares migradas: ${relaciones.length}`);
}

/**
 * Bloques de agenda planificada.
 *
 * Se generan relativos a la fecha de ejecución (no fijos en un JSON) porque una
 * reserva sólo puede crearse contra un bloque vigente: con fechas fijas el
 * módulo queda inutilizable en cuanto pasan unos días.
 */
async function seedPlanificaciones() {
  // medicoId, especialidadId, consultorioId y establecimientoId deben ser coherentes
  // entre sí; se toman de los médicos y consultorios ya sembrados.
  const agendas = [
    { medicoId: 1, especialidadId: 4, consultorioId: 1, establecimientoId: 1 },
    { medicoId: 2, especialidadId: 2, consultorioId: 2, establecimientoId: 1 },
    { medicoId: 4, especialidadId: 3, consultorioId: 5, establecimientoId: 2 },
    { medicoId: 5, especialidadId: 5, consultorioId: 4, establecimientoId: 1 },
    { medicoId: 6, especialidadId: 15, consultorioId: 6, establecimientoId: 1 },
  ];

  const hoy = new Date();
  hoy.setUTCHours(0, 0, 0, 0);
  let creados = 0;

  // Dos semanas de agenda de lunes a viernes, empezando hoy.
  for (let dia = 0; dia < 14; dia += 1) {
    const fecha = new Date(hoy.getTime() + dia * 24 * 60 * 60 * 1000);
    const diaSemana = fecha.getUTCDay();
    if (diaSemana === 0 || diaSemana === 6) continue;

    for (const agenda of agendas) {
      // Idempotente por médico+fecha: permite agregar una agenda nueva (p. ej.
      // odontología) sin duplicar las que ya existen ni tener que borrar todo.
      const yaExiste = await prisma.planificacionMedica.findFirst({
        where: { medicoId: agenda.medicoId, fecha },
      });
      if (yaExiste) continue;

      await prisma.planificacionMedica.create({
        data: {
          ...agenda,
          fecha,
          horaInicio: '08:00',
          horaFin: '12:00',
          duracionCitaMinutos: 30,
          cuposPresenciales: 6,
          cuposVirtuales: 2,
          estado: 'activo',
        },
      });
      creados += 1;
    }
  }

  console.log(`Planificaciones médicas: ${creados} bloques nuevos (2 semanas hábiles desde hoy)`);
}

async function seedReservas() {
  const { reservas } = leerJson('reservas.json');
  for (const r of reservas) {
    const data = {
      personaId: r.rsr_persona_id,
      medicoId: r.rsr_medico_id,
      consultorioId: r.rsr_consultorio_id,
      especialidadId: r.rsr_especialidad_id,
      establecimientoId: r.rsr_establecimiento_id,
      fecha: new Date(r.rsr_fecha),
      hora: r.rsr_hora,
      turno: r.rsr_turno,
      estado: r.rsr_estado,
      canal: r.rsr_canal,
      observaciones: r.rsr_observaciones ?? '',
      creadoEn: new Date(r.rsr_creado_en),
      motivoInasistencia: r.rsr_motivo_inasistencia ?? null,
      motivoNoAsignada: r.rsr_motivo_no_asignada ?? null,
    };
    await prisma.reserva.upsert({
      where: { id: r.rsr_id },
      update: data,
      create: { id: r.rsr_id, ...data },
    });
  }
  console.log(`Reservas migradas: ${reservas.length}`);
}

async function seedAusencias() {
  const { ausencias } = leerJson('ausencias.json');
  for (const a of ausencias) {
    const data = {
      medicoId: a.aus_medico_id,
      fechaDesde: new Date(a.aus_fecha_desde),
      fechaHasta: new Date(a.aus_fecha_hasta),
      tipo: a.aus_tipo,
      motivo: a.aus_motivo,
    };
    await prisma.ausencia.upsert({
      where: { id: a.aus_id },
      update: data,
      create: { id: a.aus_id, ...data },
    });
  }
  console.log(`Ausencias migradas: ${ausencias.length}`);
}

async function seedInterconsultas() {
  const { interconsultas } = leerJson('interconsultas.json');
  for (const i of interconsultas) {
    const data = {
      pacienteId: i.itc_paciente_id ?? null,
      pacienteNombre: i.itc_paciente_nombre,
      medicoSolicitante: i.itc_medico_solicitante,
      especialidadId: i.itc_especialidad_id,
      motivo: i.itc_motivo,
      urgente: i.itc_urgente,
      estado: i.itc_estado,
      fechaSolicitud: new Date(i.itc_fecha_solicitud),
      fechaRespuesta: i.itc_fecha_respuesta ? new Date(i.itc_fecha_respuesta) : null,
      respuesta: i.itc_respuesta ?? null,
    };
    await prisma.interconsulta.upsert({
      where: { id: i.itc_id },
      update: data,
      create: { id: i.itc_id, ...data },
    });
  }
  console.log(`Interconsultas migradas: ${interconsultas.length}`);
}

async function seedPrescripciones() {
  const { prescripciones } = leerJson('prescripciones.json');
  for (const p of prescripciones) {
    const data = {
      codigo: p.prs_codigo,
      pacienteId: p.prs_paciente_id ?? null,
      pacienteNombre: p.prs_paciente_nombre,
      medicoNombre: p.prs_medico_nombre,
      diagnosticoId: p.prs_diagnostico_id ?? null,
      fecha: new Date(p.prs_fecha),
      estado: p.prs_estado,
    };
    await prisma.prescripcion.upsert({
      where: { id: p.prs_id },
      update: data,
      create: { id: p.prs_id, ...data },
    });
    await prisma.itemPrescripcion.deleteMany({ where: { prescripcionId: p.prs_id } });
    for (const item of p.prs_items) {
      await prisma.itemPrescripcion.create({
        data: {
          prescripcionId: p.prs_id,
          medicamentoId: item.itp_medicamento_id ?? null,
          medicamentoNombre: item.itp_medicamento_nombre,
          dosis: item.itp_dosis,
          frecuencia: item.itp_frecuencia,
          duracion: item.itp_duracion,
          via: item.itp_via,
        },
      });
    }
  }
  console.log(`Prescripciones migradas: ${prescripciones.length}`);
}

async function seedInventarios() {
  const { inventarios } = leerJson('inventarios.json');
  for (const i of inventarios) {
    const data = {
      medicamentoId: i.nvn_medicamento_id,
      farmaciaId: i.nvn_farmacia_id,
      existencia: i.nvn_existencia,
      stockMinimo: i.nvn_stock_minimo,
      stockMaximo: i.nvn_stock_maximo,
      lote: i.nvn_lote,
      fechaVencimiento: new Date(i.nvn_fecha_vencimiento),
      proveedor: i.nvn_proveedor,
      actualizadoEn: new Date(i.nvn_actualizado_en),
    };
    await prisma.inventario.upsert({
      where: { id: i.nvn_id },
      update: data,
      create: { id: i.nvn_id, ...data },
    });
  }
  console.log(`Inventarios migrados: ${inventarios.length}`);
}

async function seedReaccionesAdversas() {
  const { reacciones } = leerJson('reacciones-adversas.json');
  for (const r of reacciones) {
    const data = {
      paciente: r.rva_paciente,
      medicamentoId: r.rva_medicamento_id,
      reaccion: r.rva_reaccion,
      gravedad: r.rva_gravedad,
      descripcion: r.rva_descripcion,
      fecha: new Date(r.rva_fecha),
      estado: r.rva_estado,
      notasSeguimiento: r.rva_notas_seguimiento ?? '',
    };
    await prisma.reaccionAdversa.upsert({
      where: { id: r.rva_id },
      update: data,
      create: { id: r.rva_id, ...data },
    });
  }
  console.log(`Reacciones adversas migradas: ${reacciones.length}`);
}

async function seedIngresosAlmacen() {
  const { cabeceras } = leerJson('ingresos-almacen.json');
  const { detalles } = leerJson('ingresos-detalle.json');
  for (const c of cabeceras) {
    const data = {
      codigo: c.igc_codigo,
      almacenId: c.igc_almacen_id,
      tipo: c.igc_tipo,
      fecha: new Date(c.igc_fecha),
      proveedor: c.igc_proveedor,
      observaciones: c.igc_observaciones ?? '',
      estado: c.igc_estado,
    };
    await prisma.ingresoCabecera.upsert({
      where: { id: c.igc_id },
      update: data,
      create: { id: c.igc_id, ...data },
    });
  }
  for (const d of detalles) {
    const data = {
      cabeceraId: d.igd_cabecera_id,
      medicamentoId: d.igd_medicamento_id,
      cantidad: d.igd_cantidad,
      lote: d.igd_lote,
      fechaVencimiento: new Date(d.igd_fecha_vencimiento),
    };
    await prisma.ingresoDetalle.upsert({
      where: { id: d.igd_id },
      update: data,
      create: { id: d.igd_id, ...data },
    });
  }
  console.log(`Ingresos de almacén migrados: ${cabeceras.length} cabeceras, ${detalles.length} detalles`);
}

async function seedRemisionesAlmacen() {
  const { cabeceras } = leerJson('remisiones-almacen.json');
  const { detalles } = leerJson('remisiones-detalle.json');
  for (const c of cabeceras) {
    const data = {
      codigo: c.rmc_codigo,
      almacenId: c.rmc_almacen_id,
      tipo: c.rmc_tipo,
      fecha: new Date(c.rmc_fecha),
      destino: c.rmc_destino,
      observaciones: c.rmc_observaciones ?? '',
      estado: c.rmc_estado,
    };
    await prisma.remisionCabecera.upsert({
      where: { id: c.rmc_id },
      update: data,
      create: { id: c.rmc_id, ...data },
    });
  }
  for (const d of detalles) {
    const data = {
      cabeceraId: d.rmd_cabecera_id,
      medicamentoId: d.rmd_medicamento_id,
      cantidad: d.rmd_cantidad,
      lote: d.rmd_lote,
    };
    await prisma.remisionDetalle.upsert({
      where: { id: d.rmd_id },
      update: data,
      create: { id: d.rmd_id, ...data },
    });
  }
  console.log(`Remisiones de almacén migradas: ${cabeceras.length} cabeceras, ${detalles.length} detalles`);
}

async function seedCamas() {
  const { camas } = leerJson('camas.json');
  for (const c of camas) {
    const data = {
      numero: c.cms_numero,
      servicio: c.cms_servicio,
      tipo: c.cms_tipo,
      establecimientoId: c.cms_establecimiento_id,
      piso: c.cms_piso,
      sala: c.cms_sala,
      estado: c.cms_estado,
    };
    await prisma.cama.upsert({ where: { id: c.cms_id }, update: data, create: { id: c.cms_id, ...data } });
  }
  console.log(`Camas (internación) migradas: ${camas.length}`);
}

async function seedQuirofanos() {
  const { quirofanos } = leerJson('quirofanos.json');
  for (const q of quirofanos) {
    const data = {
      nombre: q.qrf_nombre,
      establecimientoId: q.qrf_establecimiento_id,
      tipoCirugia: q.qrf_tipo_cirugia,
      estado: q.qrf_estado,
      activo: q.qrf_activo,
      eliminado: q.eliminado ?? false,
    };
    await prisma.quirofano.upsert({ where: { id: q.qrf_id }, update: data, create: { id: q.qrf_id, ...data } });
  }
  console.log(`Quirófanos migrados: ${quirofanos.length}`);
}

async function seedEquiposImagen() {
  const { equipos } = leerJson('equipos-imagen.json');
  for (const e of equipos) {
    const data = {
      nombre: e.eqp_nombre,
      tipo: e.eqp_tipo,
      marca: e.eqp_marca,
      modelo: e.eqp_modelo,
      sala: e.eqp_sala,
      estado: e.eqp_estado,
    };
    await prisma.equipoImagen.upsert({ where: { id: e.eqp_id }, update: data, create: { id: e.eqp_id, ...data } });
  }
  console.log(`Equipos de imagenología migrados: ${equipos.length}`);
}

async function seedEquiposLab() {
  const { equipos } = leerJson('equipos-lab.json');
  for (const e of equipos) {
    const data = {
      codigo: e.eql_codigo,
      nombre: e.eql_nombre,
      marca: e.eql_marca,
      modelo: e.eql_modelo,
      serie: e.eql_serie,
      categoria: e.eql_categoria,
      ubicacion: e.eql_ubicacion,
      fechaAdquisicion: new Date(e.eql_fecha_adquisicion),
      fechaUltimoMantenimiento: new Date(e.eql_fecha_ultimo_mantenimiento),
      fechaProximoMantenimiento: new Date(e.eql_fecha_proximo_mantenimiento),
      estado: e.eql_estado,
    };
    await prisma.equipoLab.upsert({ where: { id: e.eql_id }, update: data, create: { id: e.eql_id, ...data } });
  }
  console.log(`Equipos de laboratorio migrados: ${equipos.length}`);
}

async function seedEstudiosLab() {
  const { estudios } = leerJson('estudios-lab.json');
  for (const e of estudios) {
    const data = {
      codigo: e.est_codigo,
      nombre: e.est_nombre,
      categoria: e.est_categoria,
      muestra: e.est_muestra,
      tiempoHoras: e.est_tiempo_horas,
      activo: e.est_activo,
    };
    await prisma.estudioLab.upsert({ where: { id: e.est_id }, update: data, create: { id: e.est_id, ...data } });
  }
  console.log(`Estudios de laboratorio migrados: ${estudios.length}`);
}

async function seedCamasUti() {
  const { camas } = leerJson('camas-uti.json');
  for (const c of camas) {
    const data = {
      numero: c.numero,
      sector: c.sector,
      paciente: c.paciente ?? null,
      ci: c.ci ?? null,
      diagnostico: c.diagnostico ?? null,
      medico: c.medico ?? null,
      diasInternado: c.diasInternado ?? 0,
      estado: c.estado,
      pa: c.pa ?? '-',
      spo2: c.spo2 ?? 0,
      fc: c.fc ?? 0,
      temp: c.temp ?? 0,
      fr: c.fr ?? 0,
      eliminado: c.eliminado ?? false,
    };
    await prisma.camaUti.upsert({ where: { id: c.id }, update: data, create: { id: c.id, ...data } });
  }
  console.log(`Camas UTI migradas (normalizado desde camelCase): ${camas.length}`);
}

async function seedEquiposUti() {
  const { equipos } = leerJson('equipos-uti.json');
  for (const e of equipos) {
    const data = {
      nombre: e.nombre,
      tipo: e.tipo,
      marca: e.marca,
      cama: e.cama ?? null,
      estado: e.estado,
      cantidad: e.cantidad ?? 1,
      numeroSerie: e.numeroSerie,
      eliminado: e.eliminado ?? false,
    };
    await prisma.equipoUti.upsert({ where: { id: e.id }, update: data, create: { id: e.id, ...data } });
  }
  console.log(`Equipos UTI migrados (normalizado desde camelCase): ${equipos.length}`);
}

async function seedCirugias() {
  const { cirugias } = leerJson('programacion-quirurgica.json');
  for (const c of cirugias) {
    const data = {
      paciente: c.paciente,
      ci: c.ci,
      quirofano: c.quirofano,
      cirujano: c.cirujano,
      procedimiento: c.procedimiento,
      diagnostico: c.diagnostico,
      fecha: new Date(c.fecha),
      hora: c.hora,
      tipo: c.tipo,
      estado: c.estado,
      eliminado: c.eliminado ?? false,
    };
    await prisma.cirugia.upsert({ where: { id: c.id }, update: data, create: { id: c.id, ...data } });
  }
  console.log(`Programación quirúrgica migrada (normalizado desde camelCase): ${cirugias.length}`);
}

// ── Fase 3: colecciones que antes eran mock hardcodeado en el servicio ──────

async function seedMockFase3() {
  const monitoreoUti = [
    { paciente: 'Condori Apaza, Rosa', cama: 'UTI-01', ci: '6789012', pa: '95/60', spo2: 92, fc: 108, temp: 38.9, fr: 24, vm: false, glasgow: 14, diuresis: '30 mL/h', ultimaActualizacion: '12:45', alertas: ['SpO2 < 95%', 'Taquicardia', 'Fiebre'] },
    { paciente: 'Romero Chávez, Andrés', cama: 'UTI-03', ci: '3412890', pa: '130/85', spo2: 88, fc: 96, temp: 37.4, fr: 28, vm: true, glasgow: 10, diuresis: '45 mL/h', ultimaActualizacion: '12:50', alertas: ['SpO2 crítico < 90%', 'VM activo', 'Taquipnea'] },
    { paciente: 'RN Quispe (37 sem)', cama: 'NEO-01', ci: '-', pa: '55/35', spo2: 94, fc: 148, temp: 36.8, fr: 52, vm: true, glasgow: 15, diuresis: '2 mL/kg/h', ultimaActualizacion: '12:55', alertas: ['VM neonatal activo'] },
  ];
  await prisma.monitoreoUti.deleteMany();
  for (const m of monitoreoUti) await prisma.monitoreoUti.create({ data: m });

  const preop = [
    { paciente: 'Vargas Ríos, Pedro', ci: '3245678', cirugia: 'Apendicectomía', fecha: new Date('2026-06-11'),
      items: [
        { descripcion: 'Ayuno mínimo 6 horas', completado: true },
        { descripcion: 'Consentimiento informado firmado', completado: true },
        { descripcion: 'Laboratorios preoperatorios', completado: true },
        { descripcion: 'Electrocardiograma', completado: false },
        { descripcion: 'Valoración anestesiológica', completado: false },
        { descripcion: 'Premedicación administrada', completado: false },
        { descripcion: 'Vía venosa permeable', completado: true },
        { descripcion: 'Zona operatoria preparada', completado: false },
      ] },
    { paciente: 'Condori Apaza, Rosa', ci: '8901234', cirugia: 'Cesárea', fecha: new Date('2026-06-12'),
      items: [
        { descripcion: 'Ayuno mínimo 6 horas', completado: false },
        { descripcion: 'Consentimiento informado firmado', completado: true },
        { descripcion: 'Laboratorios preoperatorios', completado: true },
        { descripcion: 'Grupo sanguíneo y factor Rh', completado: true },
        { descripcion: 'Valoración anestesiológica', completado: true },
        { descripcion: 'Vía venosa permeable', completado: false },
        { descripcion: 'Monitoreo fetal', completado: true },
      ] },
  ];
  await prisma.checklistPreop.deleteMany();
  for (const p of preop) await prisma.checklistPreop.create({ data: p });

  const postop = [
    { paciente: 'Mamani Quispe, Juan', ci: '4512378', procedimiento: 'Colecistectomía laparoscópica', cirujano: 'Dr. Mendoza', horaFin: '09:45', sala: 'Recuperación 1', estado: 'estable', horasPostop: 2, pa: '120/80', spo2: 98, fc: 76 },
    { paciente: 'Flores Lima, Carmen', ci: '6789012', procedimiento: 'Reducción de fractura', cirujano: 'Dr. Alvarado', horaFin: '12:30', sala: 'Recuperación 2', estado: 'recuperacion', horasPostop: 0, pa: '100/65', spo2: 95, fc: 92 },
  ];
  await prisma.pacientePostop.deleteMany();
  for (const p of postop) await prisma.pacientePostop.create({ data: p });

  const internados = [
    { nombre: 'Mamani Quispe, Juan Carlos', ci: '4512378', edad: 52, cama: '101-B', servicio: 'Medicina Interna', medico: 'Dr. Mendoza', diagnostico: 'Neumonía adquirida en comunidad', fechaIngreso: new Date('2026-06-08'), diasInternado: 3, estado: 'activa' },
    { nombre: 'Condori Apaza, Rosa Elvira', ci: '6789012', edad: 38, cama: 'UTI-01', servicio: 'UTI Adultos', medico: 'Dr. Alvarado', diagnostico: 'Sepsis urinaria severa', fechaIngreso: new Date('2026-06-09'), diasInternado: 2, estado: 'activa' },
    { nombre: 'Gutierrez Vda. de Lima', ci: '2345678', edad: 67, cama: '101-A', servicio: 'Medicina Interna', medico: 'Dra. Rojas', diagnostico: 'Diabetes mellitus descompensada', fechaIngreso: new Date('2026-06-07'), diasInternado: 4, estado: 'pendiente_alta' },
  ];
  await prisma.pacienteInternado.deleteMany();
  for (const p of internados) await prisma.pacienteInternado.create({ data: p });

  const evoluciones = [
    { pacienteId: 1, fecha: new Date('2026-06-08'), hora: '08:00', medico: 'Dr. Mendoza', subjetivo: 'Paciente refiere mejora de disnea, persiste tos productiva.', objetivo: 'FR 18 rpm, SpO2 95%, T° 37.8°C, PA 120/80.', plan: 'Continuar antibioticoterapia. Control Rx tórax mañana.' },
    { pacienteId: 1, fecha: new Date('2026-06-09'), hora: '08:30', medico: 'Dr. Mendoza', subjetivo: 'Paciente más tranquilo, tos disminuida.', objetivo: 'FR 16 rpm, SpO2 97%, T° 37.2°C, PA 118/76.', plan: 'Buena evolución. Considerar alta en 48h.' },
    { pacienteId: 3, fecha: new Date('2026-06-07'), hora: '09:00', medico: 'Dra. Rojas', subjetivo: 'Paciente con glicemia 380 mg/dL al ingreso. Refiere poliuria y polidipsia.', objetivo: 'Consciente, orientada. Mucosas secas. Glicemia capilar 320 mg/dL.', plan: 'Hidratación IV, insulinoterapia. Control glicémico c/4h.' },
    { pacienteId: 3, fecha: new Date('2026-06-08'), hora: '08:00', medico: 'Dra. Rojas', subjetivo: 'Paciente refiere mejoría. Diuresis conservada.', objetivo: 'Glicemia capilar 185 mg/dL. TA 130/85.', plan: 'Ajuste de dosis de insulina. Dieta diabética estricta. Valorar alta en 24h.' },
  ];
  await prisma.evolucionMedica.deleteMany();
  for (const e of evoluciones) await prisma.evolucionMedica.create({ data: e });

  const dietas = [
    { nombre: 'Mamani Quispe, Juan Carlos', cama: '101-B', dieta: 'Blanda hipocalórica', restricciones: 'Sin sal, sin grasa', desde: new Date('2026-06-08'),
      historial: [{ fecha: '2026-06-08', hora: '08:00', usuario: 'Dr. Mendoza', detalle: "Asignación inicial: 'Blanda hipocalórica' (Sin sal, sin grasa)" }] },
    { nombre: 'Condori Apaza, Rosa Elvira', cama: 'UTI-01', dieta: 'Nutrición parenteral', restricciones: 'NPO', desde: new Date('2026-06-09'),
      historial: [{ fecha: '2026-06-09', hora: '08:00', usuario: 'Dr. Alvarado', detalle: "Asignación inicial: 'Nutrición parenteral' (NPO)" }] },
    { nombre: 'Gutierrez Vda. de Lima', cama: '101-A', dieta: 'Diabética 1800 kcal', restricciones: 'Sin azúcar, sin carbohidratos simples', desde: new Date('2026-06-07'),
      historial: [{ fecha: '2026-06-07', hora: '08:00', usuario: 'Dra. Rojas', detalle: "Asignación inicial: 'Diabética 1800 kcal' (Sin azúcar, sin carbohidratos simples)" }] },
  ];
  await prisma.asignacionDieta.deleteMany();
  for (const d of dietas) await prisma.asignacionDieta.create({ data: d });

  const kardex = [
    { nombre: 'Mamani Quispe, Juan Carlos', cama: '101-B', diagnostico: 'Neumonía',
      medicamentos: [
        { medicamento: 'Amoxicilina-Clavulánico 1g IV', dosis: '1g', via: 'IV', manana: true, tarde: false, noche: true, observaciones: 'Diluir en 100mL SF',
          historial: [{ fecha: '2026-06-08', hora: '08:00', usuario: 'Dr. Mendoza', detalle: 'Indicación inicial: 1g IV, mañana y noche' }] },
        { medicamento: 'Paracetamol 1g IV', dosis: '1g', via: 'IV', manana: true, tarde: true, noche: true, observaciones: 'Si T° > 38°C',
          historial: [{ fecha: '2026-06-08', hora: '08:00', usuario: 'Dr. Mendoza', detalle: 'Indicación inicial: 1g IV, cada turno' }] },
        { medicamento: 'Salbutamol NBZ', dosis: '2.5mg', via: 'nebulización', manana: true, tarde: true, noche: false, observaciones: '',
          historial: [{ fecha: '2026-06-08', hora: '08:00', usuario: 'Dr. Mendoza', detalle: 'Indicación inicial: 2.5mg nebulización, mañana y tarde' }] },
      ] },
    { nombre: 'Gutierrez Vda. de Lima', cama: '101-A', diagnostico: 'DM tipo 2',
      medicamentos: [
        { medicamento: 'Insulina NPH', dosis: '20 UI SC', via: 'SC', manana: true, tarde: false, noche: true, observaciones: 'Rotar sitio de inyección',
          historial: [{ fecha: '2026-06-07', hora: '09:00', usuario: 'Dra. Rojas', detalle: 'Indicación inicial: 20 UI SC, mañana y noche' }] },
        { medicamento: 'Metformina 850mg VO', dosis: '850mg', via: 'VO', manana: false, tarde: true, noche: false, observaciones: 'Con alimentos',
          historial: [{ fecha: '2026-06-07', hora: '09:00', usuario: 'Dra. Rojas', detalle: 'Indicación inicial: 850mg VO, tarde' }] },
        { medicamento: 'Enalapril 5mg VO', dosis: '5mg', via: 'VO', manana: true, tarde: false, noche: false, observaciones: '',
          historial: [{ fecha: '2026-06-07', hora: '09:00', usuario: 'Dra. Rojas', detalle: 'Indicación inicial: 5mg VO, mañana' }] },
      ] },
  ];
  await prisma.kardexPaciente.deleteMany();
  for (const k of kardex) await prisma.kardexPaciente.create({ data: k });

  await prisma.solicitudAlta.deleteMany();
  await prisma.solicitudAlta.create({ data: { nombre: 'Gutierrez Vda. de Lima', ci: '2345678', cama: '101-A', medico: 'Dra. Rojas', diagnostico: 'Diabetes mellitus descompensada', fechaIngreso: new Date('2026-06-07'), diasInternado: 4, estadoAlta: 'pendiente' } });

  const triaje = [
    { nombre: 'Mamani Quispe, Juan', ci: '4512378', edad: 45, genero: 'M', nivel: 'II', color: 'naranja', motivo: 'Dolor torácico irradiado al brazo', horaIngreso: '08:15', estado: 'en_atencion', urgente: true },
    { nombre: 'Flores Lima, Carmen', ci: '6789012', edad: 32, genero: 'F', nivel: 'III', color: 'amarillo', motivo: 'Fiebre alta y cefalea intensa', horaIngreso: '09:00', estado: 'espera', urgente: false },
    { nombre: 'Condori Apaza, Luis', ci: '2134567', edad: 68, genero: 'M', nivel: 'I', color: 'rojo', motivo: 'Paro cardiorrespiratorio', horaIngreso: '09:30', estado: 'en_atencion', urgente: true },
    { nombre: 'Vargas Ríos, María', ci: '8901234', edad: 25, genero: 'F', nivel: 'IV', color: 'verde', motivo: 'Trauma en tobillo derecho', horaIngreso: '10:00', estado: 'espera', urgente: false },
    { nombre: 'Quispe Mamani, Pedro', ci: '5678901', edad: 58, genero: 'M', nivel: 'III', color: 'amarillo', motivo: 'Crisis hipertensiva', horaIngreso: '10:20', estado: 'observacion', urgente: false },
  ];
  await prisma.triaje.deleteMany();
  for (const t of triaje) await prisma.triaje.create({ data: t });

  const observacion = [
    { nombre: 'Quispe Mamani, Pedro', ci: '5678901', cama: 'OBS-3', diagnostico: 'Crisis hipertensiva', horaIngreso: '10:20', medico: 'Dr. Mendoza', estado: 'estable', horasEnObservacion: 2, historial: [] },
    { nombre: 'Gutierrez Vda. de Lima', ci: '7823456', cama: 'OBS-1', diagnostico: 'Gastroenteritis aguda con deshidratación', horaIngreso: '07:00', medico: 'Dra. Rojas', estado: 'mejorando', horasEnObservacion: 4, historial: [] },
    { nombre: 'Romero Chávez, Andrés', ci: '3412890', cama: 'OBS-2', diagnostico: 'Asma bronquial severo', horaIngreso: '06:30', medico: 'Dr. Alvarado', estado: 'critico', horasEnObservacion: 5, historial: [] },
  ];
  await prisma.pacienteObservacion.deleteMany();
  for (const o of observacion) await prisma.pacienteObservacion.create({ data: o });

  const recursos = [
    { nombre: 'Camillas de atención', categoria: 'camilla', disponible: 3, total: 10, unidad: 'camillas' },
    { nombre: 'Camillas de observación', categoria: 'camilla', disponible: 2, total: 6, unidad: 'camillas' },
    { nombre: 'Monitor multiparamétrico', categoria: 'equipo', disponible: 4, total: 6, unidad: 'equipos' },
    { nombre: 'Desfibrilador', categoria: 'equipo', disponible: 2, total: 3, unidad: 'equipos' },
    { nombre: 'Ventilador mecánico', categoria: 'equipo', disponible: 1, total: 4, unidad: 'equipos' },
    { nombre: 'Oxígeno medicinal', categoria: 'equipo', disponible: 8, total: 10, unidad: 'balones' },
  ];
  await prisma.recursoEmergencia.deleteMany();
  for (const r of recursos) await prisma.recursoEmergencia.create({ data: r });

  const solicitudesLab = [
    { paciente: 'Mamani Quispe, Juan', ci: '4512378', estudios: ['Hemograma completo', 'Glucosa en ayunas'], medicoSolicitante: 'Dr. Mendoza', fecha: new Date('2026-06-11'), hora: '08:30', estado: 'pendiente', urgente: false },
    { paciente: 'Flores Salinas, Ana María', ci: '6789012', estudios: ['Urea', 'Creatinina', 'Ácido úrico'], medicoSolicitante: 'Dr. Alvarado', fecha: new Date('2026-06-11'), hora: '09:15', estado: 'en_proceso', urgente: true },
    { paciente: 'Vargas Pinto, Carmen', ci: '3245678', estudios: ['Colesterol total', 'Triglicéridos', 'HDL', 'LDL'], medicoSolicitante: 'Dra. Rojas', fecha: new Date('2026-06-11'), hora: '10:00', estado: 'completada', urgente: false },
    { paciente: 'Quispe Lima, Pedro', ci: '5901234', estudios: ['TSH', 'T3', 'T4'], medicoSolicitante: 'Dr. Mendoza', fecha: new Date('2026-06-10'), hora: '14:30', estado: 'completada', urgente: false },
  ];
  await prisma.solicitudLab.deleteMany();
  for (const s of solicitudesLab) await prisma.solicitudLab.create({ data: s });

  const muestras = [
    { solicitudId: 1, paciente: 'Mamani Quispe, Juan', ci: '4512378', tipo: 'sangre', estudio: 'Hemograma completo', hora: '08:30', estado: 'pendiente' },
    { solicitudId: 1, paciente: 'Mamani Quispe, Juan', ci: '4512378', tipo: 'sangre', estudio: 'Glucosa en ayunas', hora: '08:30', estado: 'tomada' },
    { solicitudId: 2, paciente: 'Flores Salinas, Ana María', ci: '6789012', tipo: 'sangre', estudio: 'Urea', hora: '09:15', estado: 'tomada' },
    { solicitudId: 2, paciente: 'Flores Salinas, Ana María', ci: '6789012', tipo: 'sangre', estudio: 'Creatinina', hora: '09:15', estado: 'pendiente' },
    { solicitudId: 2, paciente: 'Flores Salinas, Ana María', ci: '6789012', tipo: 'orina', estudio: 'EGO', hora: '09:15', estado: 'pendiente' },
  ];
  await prisma.muestra.deleteMany();
  for (const m of muestras) await prisma.muestra.create({ data: m });

  const resultados = [
    { paciente: 'Vargas Pinto, Carmen', ci: '3245678', estudio: 'Perfil lipídico', fecha: new Date('2026-06-11'), medicoSolicitante: 'Dra. Rojas', estado: 'completo',
      valores: [
        { parametro: 'Colesterol total', valor: '210 mg/dL', referencia: '< 200 mg/dL', alerta: true },
        { parametro: 'Triglicéridos', valor: '145 mg/dL', referencia: '< 150 mg/dL', alerta: false },
        { parametro: 'HDL', valor: '52 mg/dL', referencia: '> 40 mg/dL', alerta: false },
        { parametro: 'LDL', valor: '130 mg/dL', referencia: '< 100 mg/dL', alerta: true },
      ] },
    { paciente: 'Quispe Lima, Pedro', ci: '5901234', estudio: 'Función tiroidea', fecha: new Date('2026-06-10'), medicoSolicitante: 'Dr. Mendoza', estado: 'completo',
      valores: [
        { parametro: 'TSH', valor: '3.2 µIU/mL', referencia: '0.4–4.0 µIU/mL', alerta: false },
        { parametro: 'T3', valor: '1.1 ng/mL', referencia: '0.8–2.0 ng/mL', alerta: false },
        { parametro: 'T4', valor: '8.5 µg/dL', referencia: '5.0–12.0 µg/dL', alerta: false },
      ] },
    { paciente: 'Mamani Quispe, Juan', ci: '4512378', estudio: 'Hemograma completo', fecha: new Date('2026-06-11'), medicoSolicitante: 'Dr. Mendoza', estado: 'parcial',
      valores: [
        { parametro: 'Hemoglobina', valor: '10.2 g/dL', referencia: '13.5–17.5 g/dL', alerta: true },
        { parametro: 'Hematocrito', valor: '31%', referencia: '41–53%', alerta: true },
        { parametro: 'Leucocitos', valor: 'Pendiente', referencia: '4,500–11,000/µL', alerta: false },
      ] },
    { paciente: 'Flores Salinas, Ana María', ci: '6789012', estudio: 'Función renal', fecha: new Date('2026-06-11'), medicoSolicitante: 'Dr. Alvarado', estado: 'pendiente', valores: [] },
  ];
  await prisma.resultadoLab.deleteMany();
  for (const r of resultados) await prisma.resultadoLab.create({ data: r });

  const solicitudesImagen = [
    { paciente: 'Mamani Quispe, Juan', ci: '4512378', estudio: 'Radiografía de tórax PA', tipo: 'radiografia', medicoSolicitante: 'Dr. Mendoza', fecha: new Date('2026-06-11'), estado: 'pendiente', urgente: false },
    { paciente: 'Flores Salinas, Ana María', ci: '6789012', estudio: 'Ecografía abdominal', tipo: 'ecografia', medicoSolicitante: 'Dra. Rojas', fecha: new Date('2026-06-11'), estado: 'programada', urgente: false },
    { paciente: 'Vargas Pinto, Carmen', ci: '3245678', estudio: 'TAC de cráneo sin contraste', tipo: 'tomografia', medicoSolicitante: 'Dr. Alvarado', fecha: new Date('2026-06-11'), estado: 'pendiente', urgente: true },
    { paciente: 'Quispe Lima, Pedro', ci: '5901234', estudio: 'RMN de columna lumbar', tipo: 'resonancia', medicoSolicitante: 'Dr. Mendoza', fecha: new Date('2026-06-10'), estado: 'realizada', urgente: false },
  ];
  await prisma.solicitudImagen.deleteMany();
  for (const s of solicitudesImagen) await prisma.solicitudImagen.create({ data: s });

  const programacionImagen = [
    { paciente: 'Flores Salinas, Ana María', ci: '6789012', estudio: 'Ecografía abdominal', equipo: 'Ultrasonido General', fecha: new Date('2026-06-11'), hora: '10:00', estado: 'programada' },
    { paciente: 'Gutierrez Mamani, Rosa', ci: '7823456', estudio: 'Radiografía de tórax', equipo: 'Equipo de Rayos X Digital', fecha: new Date('2026-06-11'), hora: '10:30', estado: 'programada' },
    { paciente: 'Condori Apaza, Luis', ci: '2134567', estudio: 'Ecografía obstétrica', equipo: 'Ultrasonido Obstétrico', fecha: new Date('2026-06-11'), hora: '11:00', estado: 'en_curso' },
    { paciente: 'Quispe Lima, Pedro', ci: '5901234', estudio: 'RMN columna lumbar', equipo: 'Resonancia Magnética 1.5T', fecha: new Date('2026-06-10'), hora: '14:00', estado: 'realizada' },
  ];
  await prisma.programacionImagen.deleteMany();
  for (const p of programacionImagen) await prisma.programacionImagen.create({ data: p });

  const informesImagen = [
    { paciente: 'Quispe Lima, Pedro', ci: '5901234', estudio: 'RMN de columna lumbar', fecha: new Date('2026-06-10'), radiologo: 'Dr. Ramírez', estado: 'firmado',
      hallazgos: 'Se observa protrusión discal L4-L5 con leve compresión radicular. Sin signos de fractura. Médula espinal de morfología normal.',
      conclusion: 'Hernia discal L4-L5 leve. Correlacionar con clínica.' },
    { paciente: 'Vargas Pinto, Carmen', ci: '3245678', estudio: 'Radiografía de tórax', fecha: new Date('2026-06-09'), radiologo: 'Dr. Ramírez', estado: 'firmado',
      hallazgos: 'Índice cardiotorácico dentro de límites normales. Hilios pulmonares de aspecto normal. Sin infiltrados ni consolidaciones.',
      conclusion: 'Radiografía de tórax sin alteraciones significativas.' },
  ];
  await prisma.informeImagen.deleteMany();
  for (const i of informesImagen) await prisma.informeImagen.create({ data: i });

  const trazabilidad = [
    { fecha: new Date('2026-06-11'), hora: '08:15', usuario: 'cmendoza', tipo: 'acceso', accion: 'LECTURA', modulo: 'Historia Clínica', detalle: 'Visualización HC-000001 — Mamani Quispe', ip: '192.168.1.10' },
    { fecha: new Date('2026-06-11'), hora: '08:30', usuario: 'cmendoza', tipo: 'modificacion', accion: 'ESCRITURA', modulo: 'Consulta Externa', detalle: 'Registro de consulta — Diagnóstico I10', ip: '192.168.1.10' },
    { fecha: new Date('2026-06-11'), hora: '09:00', usuario: 'aflores', tipo: 'modificacion', accion: 'ESCRITURA', modulo: 'Signos Vitales', detalle: 'Registro signos HC-000002 — Flores Salinas', ip: '192.168.1.15' },
    { fecha: new Date('2026-06-11'), hora: '09:45', usuario: 'rvargas', tipo: 'acceso', accion: 'LECTURA', modulo: 'Prescripción', detalle: 'Consulta prescripción RX-2026-0023', ip: '192.168.1.20' },
    { fecha: new Date('2026-06-11'), hora: '10:20', usuario: 'admin', tipo: 'modificacion', accion: 'MODIFICACION', modulo: 'Seguridad', detalle: 'Cambio de contraseña usuario aflores', ip: '192.168.1.5' },
    { fecha: new Date('2026-06-10'), hora: '14:30', usuario: 'cmendoza', tipo: 'modificacion', accion: 'ESCRITURA', modulo: 'Internación', detalle: 'Evolución médica HC-000001 — Día 3', ip: '192.168.1.10' },
    { fecha: new Date('2026-06-10'), hora: '15:00', usuario: 'asuss', tipo: 'exportacion', accion: 'LECTURA', modulo: 'ASUSS', detalle: 'Descarga reporte mensual Junio 2026', ip: '10.0.0.50' },
  ];
  await prisma.eventoTrazabilidad.deleteMany();
  for (const t of trazabilidad) await prisma.eventoTrazabilidad.create({ data: t });

  console.log('Colecciones mock de Fase 3 migradas (monitoreo UTI, preop/postop, internación, triaje/observación, laboratorio, imagenología, trazabilidad).');
}

async function seedAsuss() {
  const indicadores = [
    { nombre: 'Consultas externas / día', valor: 287, meta: 300, unidad: 'consultas', tendencia: 'up', categoria: 'Producción', descripcion: 'Promedio diario del mes en curso', cumple: false },
    { nombre: 'Tasa de ocupación hospitalaria', valor: 78, meta: 85, unidad: '%', tendencia: 'stable', categoria: 'Internación', descripcion: 'Porcentaje de camas ocupadas', cumple: false },
    { nombre: 'Estancia media', valor: 4.2, meta: 5.0, unidad: 'días', tendencia: 'down', categoria: 'Internación', descripcion: 'Promedio de días de internación', cumple: true },
    { nombre: 'Tasa de cirugías electivas', valor: 92, meta: 90, unidad: '%', tendencia: 'up', categoria: 'Quirúrgico', descripcion: 'Cirugías realizadas vs programadas', cumple: true },
    { nombre: 'Prescripciones dispensadas', valor: 1840, meta: 1800, unidad: 'recetas', tendencia: 'up', categoria: 'Farmacia', descripcion: 'Total del mes en curso', cumple: true },
    { nombre: 'Tiempo promedio de espera', valor: 38, meta: 30, unidad: 'minutos', tendencia: 'down', categoria: 'Calidad', descripcion: 'Espera en consulta externa', cumple: false },
    { nombre: 'Índice de satisfacción', valor: 87, meta: 85, unidad: '%', tendencia: 'up', categoria: 'Calidad', descripcion: 'Encuestas de satisfacción', cumple: true },
    { nombre: 'Estudios de lab. entregados a tiempo', valor: 94, meta: 95, unidad: '%', tendencia: 'stable', categoria: 'Laboratorio', descripcion: 'Resultados entregados en tiempo estándar', cumple: false },
  ];
  await prisma.indicadorAsuss.deleteMany();
  for (const i of indicadores) await prisma.indicadorAsuss.create({ data: i });

  const auditoria = [
    { fecha: new Date('2026-06-11'), hora: '08:00', usuario: 'admin', tipo: 'acceso', modulo: 'Seguridad', descripcion: 'Inicio de sesión exitoso', resultado: 'exitoso' },
    { fecha: new Date('2026-06-11'), hora: '08:35', usuario: 'cmendoza', tipo: 'modificacion', modulo: 'Historia Clínica', descripcion: 'Actualización de diagnóstico HC-000001', resultado: 'exitoso' },
    { fecha: new Date('2026-06-11'), hora: '09:10', usuario: 'desconocido', tipo: 'acceso', modulo: 'Login', descripcion: 'Intento de acceso con credenciales inválidas', resultado: 'fallido' },
    { fecha: new Date('2026-06-11'), hora: '09:45', usuario: 'rvargas', tipo: 'exportacion', modulo: 'Farmacia', descripcion: 'Exportación de inventario a Excel', resultado: 'exitoso' },
    { fecha: new Date('2026-06-11'), hora: '10:20', usuario: 'admin', tipo: 'modificacion', modulo: 'Seguridad', descripcion: 'Restablecimiento de contraseña: aflores', resultado: 'exitoso' },
    { fecha: new Date('2026-06-10'), hora: '16:00', usuario: 'asuss', tipo: 'exportacion', modulo: 'ASUSS', descripcion: 'Descarga reporte mensual Junio 2026', resultado: 'exitoso' },
    { fecha: new Date('2026-06-10'), hora: '23:45', usuario: 'sistema', tipo: 'error', modulo: 'Laboratorio', descripcion: 'Error en sincronización de resultados batch', resultado: 'fallido' },
  ];
  await prisma.eventoAuditoria.deleteMany();
  for (const a of auditoria) await prisma.eventoAuditoria.create({ data: a });

  const reportes = [
    { nombre: 'Producción mensual de consultas', descripcion: 'Total de consultas externas por especialidad y médico', categoria: 'Producción', formato: 'Excel / PDF', periodicidad: 'Mensual', ultimaGeneracion: new Date('2026-06-01') },
    { nombre: 'Estadística de internación', descripcion: 'Ingresos, egresos, ocupación y estancia media', categoria: 'Internación', formato: 'Excel / PDF', periodicidad: 'Mensual', ultimaGeneracion: new Date('2026-06-01') },
    { nombre: 'Consumo de medicamentos', descripcion: 'Medicamentos dispensados por servicio y diagnóstico', categoria: 'Farmacia', formato: 'Excel', periodicidad: 'Mensual', ultimaGeneracion: new Date('2026-06-01') },
    { nombre: 'Indicadores de calidad ASUSS', descripcion: 'Indicadores regulatorios de calidad y seguridad del paciente', categoria: 'ASUSS', formato: 'PDF', periodicidad: 'Trimestral', ultimaGeneracion: new Date('2026-04-01') },
    { nombre: 'Actividad quirúrgica', descripcion: 'Cirugías realizadas por tipo, especialidad y cirujano', categoria: 'Quirúrgico', formato: 'Excel / PDF', periodicidad: 'Mensual', ultimaGeneracion: new Date('2026-06-01') },
    { nombre: 'Resultados de laboratorio', descripcion: 'Exámenes solicitados y entregados por servicio', categoria: 'Laboratorio', formato: 'Excel', periodicidad: 'Mensual', ultimaGeneracion: new Date('2026-06-01') },
    { nombre: 'Padrón de asegurados activos', descripcion: 'Listado actualizado de asegurados y beneficiarios por empresa', categoria: 'Afiliación', formato: 'Excel', periodicidad: 'Semanal', ultimaGeneracion: new Date('2026-06-09') },
    { nombre: 'Auditoría del sistema', descripcion: 'Accesos, modificaciones y eventos de seguridad del sistema', categoria: 'Seguridad', formato: 'PDF', periodicidad: 'Mensual', ultimaGeneracion: new Date('2026-06-01') },
  ];
  await prisma.reporteAsuss.deleteMany();
  for (const r of reportes) await prisma.reporteAsuss.create({ data: r });

  console.log(`ASUSS migrado: ${indicadores.length} indicadores, ${auditoria.length} eventos de auditoría, ${reportes.length} reportes`);
}

async function seedAmbulancias() {
  const ambulancias = [
    { placa: '1234-ABC', marca: 'Mercedes-Benz', modelo: 'Sprinter 415', anio: 2022, tipo: 'avanzada', establecimientoId: 1, estado: 'disponible', numeroChasis: 'WDB9066571S123456', numeroMotor: 'OM651-9988', capacidadPacientes: 2, equipamiento: ['Desfibrilador', 'Monitor multiparamétrico', 'Ventilador de transporte', 'Camilla rígida', 'Oxígeno portátil'], kilometraje: 18500, fechaAdquisicion: new Date('2022-03-10'), fechaUltimoMantenimiento: new Date('2026-05-01'), fechaProximoMantenimiento: new Date('2026-11-01'), ubicacionLat: -16.5000, ubicacionLng: -68.1500, ubicacionActualizadaEn: new Date() },
    { placa: '5678-DEF', marca: 'Nissan', modelo: 'Urvan NV350', anio: 2020, tipo: 'basica', establecimientoId: 1, estado: 'en_servicio', numeroChasis: 'JN1BVAE26U0654321', numeroMotor: 'YD25-4471', capacidadPacientes: 1, equipamiento: ['Botiquín de primeros auxilios', 'Camilla plegable', 'Oxígeno portátil'], kilometraje: 62300, fechaAdquisicion: new Date('2020-07-15'), fechaUltimoMantenimiento: new Date('2026-04-12'), fechaProximoMantenimiento: new Date('2026-10-12'), ubicacionLat: -16.5121, ubicacionLng: -68.1367, ubicacionActualizadaEn: new Date() },
    { placa: '9012-GHI', marca: 'Toyota', modelo: 'Hiace', anio: 2019, tipo: 'basica', establecimientoId: 3, estado: 'mantenimiento', numeroChasis: 'JTFSS22P900112233', numeroMotor: '2KD-7789', capacidadPacientes: 1, equipamiento: ['Botiquín de primeros auxilios', 'Camilla plegable'], kilometraje: 88950, fechaAdquisicion: new Date('2019-01-20'), fechaUltimoMantenimiento: new Date('2026-06-01'), fechaProximoMantenimiento: new Date('2026-07-01'), ubicacionLat: null, ubicacionLng: null, ubicacionActualizadaEn: null },
  ];
  const creadas = [];
  for (const a of ambulancias) {
    const existente = await prisma.ambulancia.findUnique({ where: { placa: a.placa } });
    creadas.push(existente ?? await prisma.ambulancia.create({ data: a }));
  }

  const personal = [
    { ci: '4501122', nombre: 'Freddy', apellidoPaterno: 'Choque', apellidoMaterno: 'Ramos', tipo: 'chofer', especialidad: null, licenciaConducir: 'LIC-A2-88231', telefono: '76511223', establecimientoId: 1, estado: 'activo' },
    { ci: '5602233', nombre: 'Verónica', apellidoPaterno: 'Salazar', apellidoMaterno: 'Nina', tipo: 'paramedico', especialidad: 'Técnico en Emergencias Médicas', licenciaConducir: null, telefono: '76522334', establecimientoId: 1, estado: 'activo' },
    { ci: '6703344', nombre: 'Marco Antonio', apellidoPaterno: 'Fernández', apellidoMaterno: 'Lima', tipo: 'chofer_paramedico', especialidad: 'Enfermería', licenciaConducir: 'LIC-A2-90144', telefono: '76533445', establecimientoId: 1, estado: 'activo' },
    { ci: '7804455', nombre: 'Daniela', apellidoPaterno: 'Ortiz', apellidoMaterno: 'Vargas', tipo: 'paramedico', especialidad: 'Medicina de Urgencias', licenciaConducir: null, telefono: '76544556', establecimientoId: 3, estado: 'activo' },
  ];
  const personalCreado = [];
  for (const p of personal) {
    const existente = await prisma.personalAmbulancia.findUnique({ where: { ci: p.ci } });
    personalCreado.push(existente ?? await prisma.personalAmbulancia.create({ data: p }));
  }

  const programacion = [
    { ambulanciaId: creadas[0].id, diaSemana: 'lunes', horaInicio: '07:00', horaFin: '19:00', personalIds: [personalCreado[0].id, personalCreado[1].id] },
    { ambulanciaId: creadas[0].id, diaSemana: 'martes', horaInicio: '07:00', horaFin: '19:00', personalIds: [personalCreado[0].id, personalCreado[1].id] },
    { ambulanciaId: creadas[0].id, diaSemana: 'sabado', horaInicio: '19:00', horaFin: '07:00', personalIds: [personalCreado[2].id] },
    { ambulanciaId: creadas[1].id, diaSemana: 'lunes', horaInicio: '19:00', horaFin: '07:00', personalIds: [personalCreado[2].id] },
    { ambulanciaId: creadas[1].id, diaSemana: 'domingo', horaInicio: '07:00', horaFin: '19:00', personalIds: [personalCreado[3].id] },
  ];
  const existentes = await prisma.ambulanciaProgramacion.count();
  if (existentes === 0) {
    for (const p of programacion) await prisma.ambulanciaProgramacion.create({ data: p });
  }

  console.log(`Ambulancias migradas: ${creadas.length}, personal: ${personalCreado.length}, turnos de programación: ${programacion.length}`);
}

async function seedVehiculos() {
  await sembrarVehiculos(prisma);
  await sembrarMantenimiento(prisma);
}

async function seedTrabajoSocial() {
  const existentes = await prisma.casoSocial.count();
  if (existentes > 0) {
    console.log('Casos sociales ya sembrados, se omite.');
    return;
  }
  const asegurados = await prisma.persona.findMany({ take: 2, orderBy: { id: 'asc' } });
  if (asegurados.length === 0) return;

  const caso1 = await prisma.casoSocial.create({
    data: {
      personaId: asegurados[0].id,
      establecimientoId: 1,
      motivo: 'Situación de abandono familiar detectada durante internación',
      tipoVulnerabilidad: 'abandono',
      valoracionSocioeconomica: 'Ingreso familiar insuficiente, sin red de apoyo cercana.',
      valoracionFamiliar: 'Paciente vive solo, hijos residen en otro departamento.',
      trabajadorSocial: 'Lic. Rosario Fernández',
      estado: 'en_seguimiento',
    },
  });
  await prisma.casoSocialSeguimiento.create({
    data: { casoId: caso1.id, nota: 'Primera visita domiciliaria realizada, se coordina apoyo alimentario.', trabajadorSocial: 'Lic. Rosario Fernández' },
  });
  await prisma.casoSocialDerivacion.create({
    data: { casoId: caso1.id, institucion: 'SLIM - Gobierno Autónomo Municipal', motivo: 'Evaluación de riesgo y seguimiento social', estado: 'pendiente' },
  });

  if (asegurados[1]) {
    await prisma.casoSocial.create({
      data: {
        personaId: asegurados[1].id,
        establecimientoId: 1,
        motivo: 'Solicitud de apoyo por discapacidad sobreviniente',
        tipoVulnerabilidad: 'discapacidad',
        trabajadorSocial: 'Lic. Rosario Fernández',
        estado: 'abierto',
      },
    });
  }

  console.log('Casos sociales sembrados: 2 (con seguimiento y derivación de ejemplo)');
}

// Tras insertar filas con id explícito, la secuencia autoincremental de cada
// tabla queda desfasada; la sincronizamos para que los próximos INSERT sin id
// (creados vía API en fases posteriores) no choquen con los ids migrados.
async function sincronizarSecuencias() {
  const tablas = [
    ['roles', 'rls_id'],
    ['usuarios', 'srs_id'],
    ['modulos', 'mdl_id'],
    ['menus', 'mns_id'],
    ['establecimientos', 'stb_id'],
    ['especialidades', 'spc_id'],
    ['consultorios', 'cns_id'],
    ['medicos', 'mdc_id'],
    ['enfermeras', 'enf_id'],
    ['diagnosticos', 'dgn_id'],
    ['medicamentos', 'mdm_id'],
    ['almacenes', 'alm_id'],
    ['empresas', 'mpr_id'],
    ['planillas_cotizacion', 'plc_id'],
    ['detalles_planilla_cotizacion', 'dpc_id'],
    ['personas', 'per_id'],
    ['afiliaciones', 'afl_id'],
    ['relaciones_familiares', 'rlf_id'],
    ['bajas', 'baj_id'],
    ['documentos_respaldo', 'dcr_id'],
    ['validaciones_identidad', 'vld_id'],
    ['auditoria_afiliacion', 'ada_id'],
    ['planificaciones_medicas', 'pln_id'],
    ['reservas', 'rsr_id'],
    ['ausencias', 'aus_id'],
    ['interconsultas', 'itc_id'],
    ['prescripciones', 'prs_id'],
    ['prescripcion_items', 'id'],
    ['inventarios', 'nvn_id'],
    ['reacciones_adversas', 'rva_id'],
    ['ingresos_cabecera', 'igc_id'],
    ['ingresos_detalle', 'igd_id'],
    ['remisiones_cabecera', 'rmc_id'],
    ['remisiones_detalle', 'rmd_id'],
    ['camas', 'cms_id'],
    ['quirofanos', 'qrf_id'],
    ['equipos_imagen', 'eqp_id'],
    ['equipos_lab', 'eql_id'],
    ['estudios_lab', 'est_id'],
    ['camas_uti', 'cut_id'],
    ['equipos_uti', 'equ_id'],
    ['monitoreo_uti', 'mtu_id'],
    ['programacion_quirurgica', 'crg_id'],
    ['checklist_preoperatorio', 'pre_id'],
    ['postoperatorio', 'pop_id'],
    ['pacientes_internados', 'ntr_id'],
    ['evoluciones_medicas', 'vlc_id'],
    ['asignaciones_dieta', 'dta_id'],
    ['kardex_pacientes', 'kdx_id'],
    ['solicitudes_alta', 'alt_id'],
    ['triaje', 'trj_id'],
    ['pacientes_observacion', 'obs_id'],
    ['recursos_emergencia', 'rec_id'],
    ['solicitudes_lab', 'sol_id'],
    ['muestras_lab', 'mst_id'],
    ['resultados_lab', 'rsl_id'],
    ['solicitudes_imagen', 'sim_id'],
    ['programacion_imagen', 'pim_id'],
    ['informes_imagen', 'inf_id'],
    ['eventos_trazabilidad', 'trz_id'],
    ['indicadores_asuss', 'ind_id'],
    ['eventos_auditoria', 'aud_id'],
    ['reportes_asuss', 'rpt_id'],
    ['archivos_adjuntos', 'adj_id'],
    ['ambulancias', 'amb_id'],
    ['personal_ambulancia', 'pam_id'],
    ['ambulancia_programacion', 'apg_id'],
    ['vehiculos', 'veh_id'],
    ['conductores', 'cnd_id'],
    ['asignaciones_vehiculo', 'asv_id'],
    ['salidas_vehiculo', 'slv_id'],
    ['entradas_vehiculo', 'etv_id'],
    ['talleres', 'tlv_id'],
    ['repuestos', 'rpv_id'],
    ['mantenimientos', 'mtv_id'],
    ['hl7_mensajes', 'hl7_id'],
    ['casos_sociales', 'cst_id'],
    ['caso_social_seguimientos', 'css_id'],
    ['caso_social_derivaciones', 'csd_id'],
  ];
  for (const [tabla, columna] of tablas) {
    await prisma.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('${tabla}', '${columna}'), COALESCE((SELECT MAX(${columna}) FROM ${tabla}), 1))`
    );
  }
  console.log('Secuencias autoincrementales sincronizadas.');
}

async function main() {
  await seedRoles();
  await seedUsuarios();
  await seedModulos();
  await seedMenus();
  await seedAccesosFichaje();
  // En una base vacía las migraciones se aplican antes de que existan los roles.
  const menuAlmacen = fs.readFileSync(path.join(__dirname,
    '../prisma/migrations/20261206091000_menu_almacen_medicamentos/migration.sql'), 'utf8');
  await prisma.$executeRawUnsafe(menuAlmacen);

  await seedEstablecimientos();
  await seedEspecialidades();
  await seedConsultorios();
  await seedMedicos();
  await seedEnfermeras();
  await seedDiagnosticos();
  await seedMedicamentos();
  await seedAlmacenes();
  await seedEmpresas();
  await seedPlanillasCotizacion();
  await seedPersonas();
  await seedAfiliaciones();
  await seedDocumentosRespaldo();
  await seedRelacionesFamiliares();
  await seedBajas();

  await seedPlanificaciones();
  await seedReservas();
  await seedAusencias();
  await seedInterconsultas();
  await seedPrescripciones();
  await seedInventarios();
  await seedReaccionesAdversas();
  await seedIngresosAlmacen();
  await seedRemisionesAlmacen();

  await seedCamas();
  await seedQuirofanos();
  await seedEquiposImagen();
  await seedEquiposLab();
  await seedEstudiosLab();
  await seedCamasUti();
  await seedEquiposUti();
  await seedCirugias();
  await seedMockFase3();

  await seedAsuss();
  await seedAmbulancias();
  await seedVehiculos();
  await seedTrabajoSocial();

  await sincronizarSecuencias();
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
