/**
 * Crea datos sintéticos para probar Reserva de Fichas en la sede La Paz/Sopocachi.
 * Solo se ejecuta manualmente con `npm run reservas:demo`; no corre en producción.
 */
const prisma = require('../src/config/prisma-client');

const NOMBRE_SEDE = 'Regional La Paz / Sopocachi - Caja de Salud de Caminos y R.A.';

function claveNombre(valor) {
  return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function fechaMananaLaPaz() {
  const fecha = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, dia + 1));
}

function codigoSeguro(valor) {
  return String(valor || 'ESP').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function requiereReferencia(especialidad) {
  const codigo = claveNombre(especialidad.codigo).replace(/[^a-z0-9]/g, '');
  const nombre = claveNombre(especialidad.nombre);
  const exentas = new Set(['odo', 'ped', 'gin', 'obs', 'eme', 'emergencia', 'emergencias']);
  return !exentas.has(codigo) && !/(odontolog|pediatr|ginecolog|obstetric|emergenc)/.test(nombre);
}

function esGeneralOFamiliar(especialidad) {
  if (!especialidad) return false;
  const codigo = claveNombre(especialidad.codigo).replace(/[^a-z0-9]/g, '');
  const nombre = claveNombre(especialidad.nombre);
  return ['mg', 'mf', 'medicinageneral', 'medicinafamiliar'].includes(codigo) || /\b(general|familiar)\b/.test(nombre);
}

async function sembrarPacientesYReferenciasDemo(tx, sede, especialidades) {
  const especialidadOrigen = especialidades.find(es => esGeneralOFamiliar(es));
  if (!especialidadOrigen) {
    throw new Error('No se encontró Medicina General o Medicina Familiar para crear referencias demo.');
  }
  const medicoOrigen = await tx.medico.findFirst({
    where: { establecimientoId: sede.id, especialidadId: especialidadOrigen.id, ci: { startsWith: 'DEMO-' }, estado: 'activo' },
  });
  if (!medicoOrigen) {
    throw new Error('No se encontró el médico DEMO de Medicina General/Familiar. Ejecute nuevamente la siembra de agenda.');
  }

  const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());
  const fecha = new Date(`${hoy}T00:00:00.000Z`);
  const pacientes = [];

  for (let indice = 1; indice <= 2; indice++) {
    const sufijo = String(indice).padStart(2, '0');
    const numeroDocumento = `DEMO-REF-${sufijo}`;
    let persona = await tx.persona.findFirst({
      where: { tipoDocumento: 'OTRO', numeroDocumento, complemento: null },
    });
    if (!persona) {
      persona = await tx.persona.create({
        data: {
          establecimientoId: sede.id,
          tipoDocumento: 'OTRO',
          numeroDocumento,
          nombres: `PACIENTE DE PRUEBA ${sufijo}`,
          primerApellido: 'DEMO RESERVAS',
          segundoApellido: null,
          fechaNacimiento: new Date(indice === 1 ? '1990-05-12T00:00:00.000Z' : '1985-09-24T00:00:00.000Z'),
          sexo: indice === 1 ? 'F' : 'M',
          nacionalidad: 'BOLIVIANA',
          estadoCivil: 'SOLTERO/A',
          estadoIdentidad: 'VALIDADO',
        },
      });
    }

    const afiliacion = await tx.afiliacion.findFirst({ where: { personaId: persona.id, fechaFin: null } });
    if (!afiliacion) {
      await tx.afiliacion.create({
        data: {
          sedeId: sede.id,
          personaId: persona.id,
          enteGestor: 'CAJA DE SALUD DE CAMINOS Y R.A.',
          condicion: 'DEPENDIENTE',
          numeroPatronal: 'DEMO',
          regional: 'La Paz',
          fechaInicio: fecha,
          estado: 'ACTIVA',
          motivo: 'REGISTRO SINTETICO PARA DEMOSTRACION DE RESERVA DE FICHAS',
        },
      });
    }
    pacientes.push(persona);
  }

  let referenciasCreadas = 0;
  let destinosConReferencia = 0;
  for (const destino of especialidades.filter(requiereReferencia)) {
    destinosConReferencia++;
    for (let indice = 0; indice < pacientes.length; indice++) {
      const paciente = pacientes[indice];
      const motivo = `DEMO: Referencia de prueba a ${destino.nombre}. No usar para atención clínica.`;
      const existente = await tx.interconsulta.findFirst({
        where: { pacienteId: paciente.id, especialidadId: destino.id, medicoId: medicoOrigen.id, motivo },
      });
      if (!existente) {
        await tx.interconsulta.create({
          data: {
            sedeId: sede.id,
            pacienteId: paciente.id,
            pacienteNombre: `${paciente.primerApellido} ${paciente.nombres}`,
            medicoSolicitante: 'MEDICO DEMO - DATOS SINTETICOS',
            medicoId: medicoOrigen.id,
            especialidadId: destino.id,
            motivo,
            urgente: false,
            estado: 'aceptada',
            fechaSolicitud: fecha,
            fechaRespuesta: fecha,
            respuesta: 'Referencia sintética para revisar el flujo de reserva. No válida para atención clínica.',
          },
        });
        referenciasCreadas++;
      }
    }
  }

  return { pacientesDemo: pacientes.length, destinosConReferencia, referenciasCreadas };
}

async function main() {
  const sede = await prisma.establecimiento.findFirst({ where: { nombre: NOMBRE_SEDE } });
  if (!sede) throw new Error(`No se encontró la sede de demostración: ${NOMBRE_SEDE}`);

  const catalogo = await prisma.especialidad.findMany({
    where: { activa: true }, orderBy: { id: 'asc' },
  });
  const porNombre = new Map();
  for (const especialidad of catalogo) {
    const clave = claveNombre(especialidad.nombre);
    if (!porNombre.has(clave)) {
      porNombre.set(clave, especialidad);
    }
  }
  const especialidades = [...porNombre.values()];
  if (!especialidades.length) throw new Error('No hay especialidades activas para sembrar.');

  const fecha = fechaMananaLaPaz();
  const resultado = await prisma.$transaction(async tx => {
    let medicosCreados = 0;
    let consultoriosCreados = 0;
    let bloquesCreados = 0;

    for (const especialidad of especialidades) {
      const codigo = codigoSeguro(especialidad.codigo || especialidad.nombre);
      const nombreConsultorio = `CONSULTORIO DEMO - ${especialidad.nombre.toUpperCase()}`;
      let consultorio = await tx.consultorio.findFirst({
        where: { establecimientoId: sede.id, especialidadId: especialidad.id, nombre: nombreConsultorio },
      });
      if (!consultorio) {
        consultorio = await tx.consultorio.create({
          data: {
            sedeId: sede.id,
            nombre: nombreConsultorio,
            establecimientoId: sede.id,
            especialidadId: especialidad.id,
            piso: 1,
            numero: `DEMO-${codigo}`,
            activo: true,
          },
        });
        consultoriosCreados++;
      }

      for (let indice = 1; indice <= 2; indice++) {
        const sufijo = String(indice).padStart(2, '0');
        const ci = `DEMO-${codigo}-${sufijo}`;
        let medico = await tx.medico.findFirst({ where: { ci } });
        if (!medico) {
          medico = await tx.medico.create({
            data: {
              sedeId: sede.id,
              ci,
              nombre: 'MEDICO DEMO',
              apellidoPaterno: especialidad.nombre.toUpperCase(),
              apellidoMaterno: sufijo,
              registroProfesional: `DEMO-${codigo}-${sufijo}`,
              especialidadId: especialidad.id,
              establecimientoId: sede.id,
              telefono: `700000${codigo.length}${sufijo}`.slice(-8),
              email: `medico.demo.${codigo.toLowerCase()}.${sufijo}@example.invalid`,
              estado: 'activo',
            },
          });
          medicosCreados++;
        } else if (medico.establecimientoId !== sede.id || medico.estado !== 'activo') {
          medico = await tx.medico.update({
            where: { id: medico.id },
            data: { sedeId: sede.id, establecimientoId: sede.id, especialidadId: especialidad.id, estado: 'activo' },
          });
        }

        const bloqueExistente = await tx.planificacionMedica.findFirst({
          where: {
            sedeId: sede.id,
            establecimientoId: sede.id,
            especialidadId: especialidad.id,
            consultorioId: consultorio.id,
            medicoId: medico.id,
            fecha,
            horaInicio: indice === 1 ? '08:00' : '13:00',
            horaFin: indice === 1 ? '12:00' : '17:00',
          },
        });
        if (!bloqueExistente) {
          await tx.planificacionMedica.create({
            data: {
              sedeId: sede.id,
              establecimientoId: sede.id,
              especialidadId: especialidad.id,
              consultorioId: consultorio.id,
              medicoId: medico.id,
              fecha,
              horaInicio: indice === 1 ? '08:00' : '13:00',
              horaFin: indice === 1 ? '12:00' : '17:00',
              duracionCitaMinutos: 15,
              cuposPresenciales: indice === 1 ? 16 : 0,
              cuposVirtuales: indice === 1 ? 0 : 16,
              estado: 'activo',
            },
          });
          bloquesCreados++;
        }
      }
    }

    const datosReferencia = await sembrarPacientesYReferenciasDemo(tx, sede, especialidades);
    return { especialidades: especialidades.length, medicosCreados, consultoriosCreados, bloquesCreados, fecha, ...datosReferencia };
  });

  console.log(JSON.stringify({ sede: sede.nombre, ...resultado }, null, 2));
}

main().catch(error => {
  console.error(error.message || error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
