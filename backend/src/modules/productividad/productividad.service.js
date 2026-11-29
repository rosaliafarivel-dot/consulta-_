const prisma = require('../../config/prisma-client');

/** Horarios de atención fijos ofrecidos por el sistema (debe coincidir con reserva.service.ts del frontend). */
const HORAS_DISPONIBLES_LEN = 16;
/** Costo/hora (Bs.) asumido cuando el médico no tiene costoHora definido. */
const COSTO_HORA_DEFECTO = 180;
/** Duración (min.) asumida cuando la especialidad no tiene duracionConsulta definida. */
const DURACION_CONSULTA_DEFECTO = 30;

function diasEnRango(desde, hasta) {
  const dias = [];
  const cursor = new Date(`${desde}T00:00:00Z`);
  const fin = new Date(`${hasta}T00:00:00Z`);
  while (cursor <= fin) {
    dias.push(cursor.toISOString().split('T')[0]);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dias;
}

function medicosFiltrados(medicos, filtro) {
  return medicos.filter(m =>
    (!filtro.medicoId || m.id === filtro.medicoId) &&
    (!filtro.especialidadId || m.especialidadId === filtro.especialidadId) &&
    (!filtro.establecimientoId || (m.sedeId ?? m.establecimientoId) === filtro.establecimientoId)
  );
}

function fechaStr(d) {
  return d.toISOString().slice(0, 10);
}

function reservasFiltradas(reservas, desde, hasta, filtro = {}) {
  return reservas.filter(r => {
    const f = fechaStr(r.fecha);
    return f >= desde && f <= hasta &&
      (!filtro.medicoId || r.medicoId === filtro.medicoId) &&
      (!filtro.especialidadId || r.especialidadId === filtro.especialidadId) &&
      (!filtro.establecimientoId || (r.sedeId ?? r.establecimientoId) === filtro.establecimientoId);
  });
}

function diasDisponiblesPorMedico(medicoId, dias, ausencias) {
  const propias = ausencias.filter(a => a.medicoId === medicoId);
  return dias.filter(d => !propias.some(a => d >= fechaStr(a.fechaDesde) && d <= fechaStr(a.fechaHasta))).length;
}

function capacidadInstaladaCalculo(medicosF, dias, ausencias) {
  return medicosF.reduce(
    (total, m) => total + diasDisponiblesPorMedico(m.id, dias, ausencias) * HORAS_DISPONIBLES_LEN,
    0
  );
}

function impactoEconomicoInasistencias(reservas, medicos, especialidades) {
  return reservas
    .filter(r => r.estado === 'no_asistio')
    .reduce((total, r) => {
      const medico = medicos.find(m => m.id === r.medicoId);
      const especialidad = especialidades.find(e => e.id === r.especialidadId);
      const costoHora = medico?.costoHora ?? COSTO_HORA_DEFECTO;
      const duracionMin = especialidad?.duracionConsulta ?? DURACION_CONSULTA_DEFECTO;
      return total + (duracionMin / 60) * costoHora;
    }, 0);
}

async function datosBase() {
  const [reservas, medicos, especialidades, ausencias] = await Promise.all([
    prisma.reserva.findMany(),
    prisma.medico.findMany(),
    prisma.especialidad.findMany(),
    prisma.ausencia.findMany(),
  ]);
  return { reservas, medicos, especialidades, ausencias };
}

async function capacidadInstalada(desde, hasta, filtro = {}) {
  const { medicos, ausencias } = await datosBase();
  return capacidadInstaladaCalculo(medicosFiltrados(medicos, filtro), diasEnRango(desde, hasta), ausencias);
}

async function indicadoresPeriodo(desde, hasta, filtro = {}) {
  const { reservas, medicos, especialidades, ausencias } = await datosBase();
  const medicosF = medicosFiltrados(medicos, filtro);
  const reservasF = reservasFiltradas(reservas, desde, hasta, filtro);
  const dias = diasEnRango(desde, hasta);
  const capacidadTeorica = medicosF.length * dias.length * HORAS_DISPONIBLES_LEN;
  const capInstalada = capacidadInstaladaCalculo(medicosF, dias, ausencias);

  const citasAtendidas = reservasF.filter(r => r.estado === 'atendida').length;
  const citasEnEspera = reservasF.filter(r => r.estado === 'pendiente' || r.estado === 'confirmada').length;
  const citasNoAsignadas = reservasF.filter(r => r.estado === 'cancelada').length;
  const inasistencias = reservasF.filter(r => r.estado === 'no_asistio').length;
  const citasCumplidas = citasAtendidas + inasistencias;

  return {
    desde,
    hasta,
    diasEnRango: dias.length,
    medicosActivos: medicosF.length,
    capacidadInstalada: capInstalada,
    capacidadPerdidaPorAusencias: capacidadTeorica - capInstalada,
    diasAusenciaMedica: (capacidadTeorica - capInstalada) / HORAS_DISPONIBLES_LEN,
    citasProgramadas: citasAtendidas + inasistencias + citasEnEspera,
    citasAtendidas,
    citasEnEspera,
    citasNoAsignadas,
    inasistencias,
    tasaOcupacion: capInstalada > 0 ? (citasAtendidas + citasEnEspera) / capInstalada : 0,
    tasaInasistencia: citasCumplidas > 0 ? inasistencias / citasCumplidas : 0,
    impactoEconomico: impactoEconomicoInasistencias(reservasF, medicos, especialidades),
  };
}

async function productividadPorMedico(desde, hasta, filtro = {}) {
  const { reservas, medicos, especialidades, ausencias } = await datosBase();
  const dias = diasEnRango(desde, hasta);
  const reservasEnRango = reservasFiltradas(reservas, desde, hasta);

  return medicosFiltrados(medicos, filtro)
    .map(m => {
      const propias = reservasEnRango.filter(r => r.medicoId === m.id);
      const atendidas = propias.filter(r => r.estado === 'atendida').length;
      const enEspera = propias.filter(r => r.estado === 'pendiente' || r.estado === 'confirmada').length;
      const inasistenciasM = propias.filter(r => r.estado === 'no_asistio').length;
      const noAsignadas = propias.filter(r => r.estado === 'cancelada').length;
      const especialidad = especialidades.find(e => e.id === m.especialidadId);
      const capInstalada = diasDisponiblesPorMedico(m.id, dias, ausencias) * HORAS_DISPONIBLES_LEN;

      return {
        medicoId: m.id,
        medico: `Dr(a). ${m.apellidoPaterno}, ${m.nombre}`,
        especialidad: especialidad?.nombre ?? '—',
        capacidadInstalada: capInstalada,
        diasAusencia: dias.length - diasDisponiblesPorMedico(m.id, dias, ausencias),
        capacidadPerdidaPorAusencias: dias.length * HORAS_DISPONIBLES_LEN - capInstalada,
        atendidas,
        inasistencias: inasistenciasM,
        noAsignadas,
        tasaOcupacion: capInstalada > 0 ? (atendidas + enEspera) / capInstalada : 0,
      };
    })
    .sort((a, b) => b.atendidas - a.atendidas);
}

async function inasistenciasPorMotivo(desde, hasta, filtro = {}) {
  const { reservas } = await datosBase();
  const noAsistio = reservasFiltradas(reservas, desde, hasta, filtro).filter(r => r.estado === 'no_asistio');

  const conteo = new Map();
  noAsistio.forEach(r => {
    const motivo = r.motivoInasistencia ?? 'sin_especificar';
    conteo.set(motivo, (conteo.get(motivo) ?? 0) + 1);
  });

  return Array.from(conteo.entries())
    .map(([motivo, cantidad]) => ({ motivo, cantidad }))
    .sort((a, b) => b.cantidad - a.cantidad);
}

module.exports = { capacidadInstalada, indicadoresPeriodo, productividadPorMedico, inasistenciasPorMotivo };
