/** Revisión del médico y certificado. En los trámites de incapacidad el certificado es la revisión médica. */
const c = require('./comun');
const { seccionesDe, iniciales, leerCampos, laboralDe, leerLaborales, CONCLUSION, CARGO } = require('./campos');
const { nombreDe: nombreMedico } = require('./catalogos.service');
const { mapSignos, pacientesDeHoy } = require('./signos.service');
const { mapInforme } = require('./informes.service');
const turnos = require('./turnos.service');
const { prisma, dia, nombreDe } = c;

const buscarMedico = (where) => prisma.medico.findFirst({ where, include: { especialidad: { select: { nombre: true } } } });
/** El médico que entra con esa cuenta, según Personal de Salud. Si la cuenta está en varios, el que atiende aquí. */
async function medicoDe(usuarioId) {
  const atienden = (await prisma.mdtMedico.findMany({ where: { activo: true }, select: { medicoId: true } })).map((m) => m.medicoId);
  const suyo = { usuarioId, estado: 'activo' };
  return (await buscarMedico({ ...suyo, id: { in: atienden } })) ?? buscarMedico(suyo);
}

// ── Lista del día ────────────────────────────────────────────────

async function listarRevision(acceso) {
  const medico = await medicoDe(acceso.usuario.id);
  if (!medico && !acceso.admin) throw c.conflicto('Tu cuenta no está asignada a ningún médico. Pide a un administrador que la asigne en Medicina del Trabajo, Médicos.');
  const filas = await pacientesDeHoy(medico && !acceso.admin ? { medicoId: medico.id } : {});
  const estado = ({ paciente }, lista, clase) => {
    if (!(clase === 'RX' ? paciente.rayos_x : paciente.laboratorio)) return 'no pedido';
    const i = lista.find((x) => x.clase === clase);
    return !i ? 'pendiente' : i.recibido ? 'recibido' : 'por recibir';
  };
  const vistas = filas.filter((t) => !t.derivado).map(({ informes, ...t }) => ({ ...t, estado_laboratorio: estado(t, informes, 'LAB'), estado_rayos_x: estado(t, informes, 'RX') }));
  return {
    medico: medico && !acceso.admin ? nombreMedico(medico) : null, sin_signos: vistas.filter((t) => !t.signos && !t.ausente && !t.completado).length,
    espera: vistas.filter((t) => t.signos && !t.completado && !t.ausente), atendidos: vistas.filter((t) => t.completado), ausentes: vistas.filter((t) => t.ausente && !t.completado),
  };
}

async function alternarAtendido(turnoId, acceso) {
  const turno = await turnos.buscarTurno(turnoId, { deHoy: true });
  if (!acceso.admin && (await medicoDe(acceso.usuario.id))?.id !== turno.medicoId) throw c.conflicto(`Solo ${turno.medico} puede marcar a este paciente.`);
  if (turno.derivado) throw c.conflicto('El paciente fue derivado a Registro administrativo.');
  if (turno.completado && await prisma.mdtCertificado.findFirst({ where: { examenId: turno.examenId } })) throw c.conflicto('El paciente ya tiene certificado: sigue como atendido.');
  await prisma.$transaction(async (tx) => {
    if (turno.completado) await tx.mdtTurno.updateMany({ where: turnos.mismasFichas(turno), data: { completado: false, revisadoEn: null } });
    else await turnos.completar(tx, turno);
    await c.auditar(tx, acceso.usuario, 'atencion_marcada', `Marcó a ${nombreDe(turno.examen)} como ${turno.completado ? 'no atendido' : 'atendido'}.`);
  }, c.OPCIONES_TX);
}

// ── Certificado ──────────────────────────────────────────────────

const INCLUIR = { signos: true, informes: true, certificado: true, turnos: { where: { anulado: false }, orderBy: [{ fecha: 'desc' }, { ficha: 'asc' }] } };

/** Turno con el que se atiende: el del médico, o el último si quien entra es administrador. */
const turnoPropio = (examen, medico, admin) => examen.turnos.find((t) => t.medicoId === medico?.id) ?? (admin ? examen.turnos[0] : undefined);

/** Vacío si se puede guardar; si no, la razón. */
function impedimento(examen, acceso, medico) {
  const previo = examen.certificado;
  if (examen.anulado) return 'El trámite fue anulado.';
  if (!acceso.revisar) return 'Solo un médico puede llenar este documento.';
  if (previo?.finalizado) return 'La revisión ya fue finalizada y no se puede modificar.';
  if (previo) return acceso.admin || previo.medicoId === medico?.id ? '' : `Solo ${previo.medico} puede modificar este documento.`;
  if (!examen.turnos.length) return 'El paciente todavía no tiene ficha con un médico.';
  const turno = turnoPropio(examen, medico, acceso.admin);
  if (!turno) return `El paciente tiene ficha con ${examen.turnos[0].medico}.`;
  if (turno.derivado) return 'El paciente fue derivado a Registro administrativo.';
  return examen.signos ? '' : 'Primero se deben registrar los signos vitales.';
}

async function buscarExamen(id) {
  const examen = await prisma.mdtExamen.findFirst({ where: { id: c.leerId(id) }, include: INCLUIR });
  if (!examen) throw c.noExiste('El examen no existe.');
  return examen;
}

async function obtener(id, acceso) {
  const examen = await buscarExamen(id);
  const medico = await medicoDe(acceso.usuario.id);
  const previo = examen.certificado;
  const firma = previo ? await buscarMedico({ id: previo.medicoId }) : null;
  const motivo = impedimento(examen, acceso, medico);
  const secciones = seccionesDe(examen.tipo, examen.sexo);
  const base = iniciales(secciones);
  if (examen.tipo === 'INCAP') base.estado_civil = examen.signos?.estadoCivil ?? '';
  base[examen.tipo === 'INCAP' ? 'ocupacion' : 'cargo'] = examen.signos?.cargo ?? '';
  return {
    paciente: { ...c.mapPaciente(examen), tipo_solicitud: examen.tipoSolicitud, fecha_solicitud: dia(examen.fechaSolicitud) },
    signos: mapSignos(examen.signos), informes: Object.fromEntries(examen.informes.map((i) => [i.clase, mapInforme(i)])),
    secciones, laboral: laboralDe(examen.tipo), conclusiones: examen.tipo === 'INCAP' ? [] : Object.entries(CONCLUSION),
    editable: !motivo, motivo_bloqueo: motivo, guardado: Boolean(previo),
    documento: previo ? {
      medico: previo.medico, especialidad: previo.especialidad, matricula: firma?.registroProfesional ?? '', fecha_examen: dia(previo.fechaExamen), conclusion: previo.conclusion ?? '',
      datos: { ...base, ...previo.datos }, laborales: previo.laborales, diagnosticos: previo.diagnosticos, finalizado: previo.finalizado, finalizado_en: previo.finalizadoEn,
    } : {
      medico: '', especialidad: '', matricula: '', fecha_examen: c.hoyTexto(), conclusion: examen.tipo === 'INCAP' ? '' : 'APTO', datos: base, laborales: [], diagnosticos: [], finalizado: false, finalizado_en: null,
    },
  };
}

/** Del CIE-10 de INTEGRA (solo lectura) si se eligió de la lista; si no, lo que se escribió. */
async function leerDiagnosticos(filas) {
  const pedidos = (Array.isArray(filas) ? filas : []).slice(0, 30);
  const ids = pedidos.filter((d) => d?.id).map((d) => c.leerId(d.id, 'El diagnóstico no es válido.'));
  const catalogo = new Map((ids.length ? await prisma.diagnostico.findMany({ where: { id: { in: ids } } }) : []).map((d) => [d.id, d]));
  return pedidos.map((d) => {
    const observacion = c.mayusculas(d?.observacion, 1000);
    if (!d?.id) return { id: null, codigo: '', descripcion: c.mayusculas(d?.descripcion, 300), observacion };
    const oficial = catalogo.get(Number(d.id));
    if (!oficial) throw c.invalido('Uno de los diagnósticos ya no está en la lista CIE-10.');
    return { id: oficial.id, codigo: oficial.codigoCie10, descripcion: oficial.nombre.toLocaleUpperCase('es'), observacion };
  }).filter((d) => d.descripcion);
}

async function guardar(id, cuerpo, acceso) {
  const examen = await buscarExamen(id);
  const cuenta = await medicoDe(acceso.usuario.id);
  const motivo = impedimento(examen, acceso, cuenta);
  if (motivo) throw c.conflicto(motivo);
  const incap = examen.tipo === 'INCAP';
  const previo = examen.certificado;
  const fecha = c.leerFecha(cuerpo?.fecha_examen, 'Fecha del examen');
  if (fecha > c.hoyTexto()) throw c.invalido('Fecha del examen: no puede ser posterior a hoy.');
  if (fecha < dia(examen.fechaSolicitud)) throw c.invalido('Fecha del examen: no puede ser anterior a la solicitud.');
  if (!incap && !Object.hasOwn(CONCLUSION, cuerpo.conclusion ?? '')) throw c.invalido('Selecciona la conclusión.');
  const diagnosticos = await leerDiagnosticos(cuerpo.diagnosticos);
  const finalizar = incap && cuerpo.finalizar === true;
  if (!diagnosticos.length && (!incap || finalizar)) throw c.invalido('Agrega al menos un diagnóstico.');
  const data = {
    fechaExamen: c.aFecha(fecha), conclusion: incap ? null : cuerpo.conclusion, datos: leerCampos(seccionesDe(examen.tipo, examen.sexo), cuerpo.datos),
    laborales: leerLaborales(examen.tipo, cuerpo.laborales), diagnosticos, guardadoPor: acceso.usuario.nombre, ...(finalizar ? { finalizado: true, finalizadoEn: new Date() } : {}),
  };
  const turno = turnoPropio(examen, previo ? { id: previo.medicoId } : cuenta, acceso.admin);
  const documento = incap ? 'la revisión de incapacidad' : 'el certificado';
  await prisma.$transaction(async (tx) => {
    if (previo) {
      const { count } = await tx.mdtCertificado.updateMany({ where: { id: previo.id, finalizado: false }, data });
      if (!count) throw c.conflicto('La revisión ya fue finalizada y no se puede modificar.');
    } else {
      const medico = await tx.medico.findFirst({ where: { id: turno.medicoId }, include: { especialidad: { select: { nombre: true } } } });
      if (!medico) throw c.conflicto('El médico de la ficha ya no existe en INTEGRA.');
      await tx.mdtCertificado.create({ data: { ...data, examenId: examen.id, medicoId: medico.id, medico: nombreMedico(medico), especialidad: medico.especialidad.nombre } });
    }
    if (turno) await turnos.completar(tx, turno);
    await c.auditar(tx, acceso.usuario, finalizar ? 'revision_finalizada' : 'certificado_guardado', `${finalizar ? 'Finalizó' : previo ? 'Modificó' : 'Registró'} ${documento} de ${nombreDe(examen)}.`);
  }, c.OPCIONES_TX).catch((err) => { throw err.code === 'P2002' ? c.conflicto('Otra persona acaba de guardar este documento. Vuelve a abrirlo.') : err; });
  return obtener(id, acceso);
}

/** Corrige el nombre o el sexo aunque el paciente ya haya sido atendido. */
async function corregirPaciente(id, cuerpo, autor) {
  const examen = await prisma.mdtExamen.findFirst({ where: { id: c.leerId(id) } });
  if (!examen) throw c.noExiste('El examen no existe.');
  const data = { apellidoPaterno: c.mayusculas(cuerpo?.apellido_paterno, 100), apellidoMaterno: c.mayusculas(cuerpo?.apellido_materno, 100), nombres: c.mayusculas(cuerpo?.nombres, 150), sexo: cuerpo?.sexo };
  if (!data.apellidoPaterno || !data.nombres) throw c.invalido('Escribe el apellido paterno y los nombres.');
  if (!['M', 'F'].includes(data.sexo)) throw c.invalido('Selecciona el sexo.');
  const motivo = c.exigirMotivo(cuerpo.motivo, 'Indica el motivo de la corrección.');
  if (data.sexo === 'M') data.posibleEmbarazo = false;
  const cambio = `Antes: ${nombreDe(examen)} (${examen.sexo}). Después: ${nombreDe(data)} (${data.sexo}).`;
  await prisma.$transaction(async (tx) => {
    await tx.mdtExamen.update({ where: { id: examen.id }, data: { ...data, motivoCambio: `CORRECCIÓN DE DATOS. ${cambio} Motivo: ${motivo}`, modificadoPor: autor.nombre, modificadoEn: new Date() } });
    await c.auditar(tx, autor, 'paciente_corregido', `Corrigió los datos del paciente del registro N° ${examen.id}. ${cambio} Motivo: ${motivo}`);
  }, c.OPCIONES_TX);
}

module.exports = { CARGO, listarRevision, alternarAtendido, obtener, guardar, corregirPaciente };
