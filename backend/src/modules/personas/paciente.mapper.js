const { normalizarRegional } = require('../../utils/regional-afiliacion');
/**
 * Proyección `Paciente`: la vista aplanada que consume todo el código clínico.
 *
 * Reemplaza a los antiguos Asegurado y Beneficiario, que eran dos entidades
 * distintas con los mismos campos de identidad. Quien la consume no necesita
 * saber nada de Afiliacion ni RelacionFamiliar: solo lee `rol` y `derechos`.
 */

const { normalizarTipoDocumento } = require('../../utils/documento-identidad');
const { enCesantia, evaluarLimiteEdad, fechaBolivia } = require('../../utils/baja');

const ESTADOS_RELACION_CON_COBERTURA = ['VALIDADA', 'PENDIENTE', 'OBSERVADA'];

/** Relaciones/afiliaciones vigentes = las que no tienen fecha de fin. */
const vigente = (filas = []) => filas.find((f) => f.fechaFin === null) ?? null;

const soloFecha = (v) => (v ? new Date(v).toISOString().slice(0, 10) : null);

/** Para textos que lee el usuario final; la API sigue devolviendo ISO en los campos. */
const fechaLegible = (v) => {
  const iso = soloFecha(v);
  if (!iso) return '';
  const [anio, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${anio}`;
};

function calcularEdad(fechaNacimiento) {
  const hoy = new Date(fechaBolivia.format(new Date()));
  const nac = new Date(fechaNacimiento);
  let edad = hoy.getUTCFullYear() - nac.getUTCFullYear();
  const m = hoy.getUTCMonth() - nac.getUTCMonth();
  if (m < 0 || (m === 0 && hoy.getUTCDate() < nac.getUTCDate())) edad -= 1;
  return edad;
}

function nombreCompleto(persona) {
  const apellidos = [persona.primerApellido, persona.segundoApellido].filter(Boolean).join(' ');
  return `${apellidos}, ${persona.nombres}`;
}

/**
 * Derechos vigentes es un cálculo OPERATIVO (¿se le puede atender?) y es
 * distinto de población validada (lo que se reporta a ASUSS): la identidad no
 * validada advierte, no bloquea.
 */
function calcularDerechos({
  afiliacionPropia, afiliacionCerrada, relacion, afiliacionDelTitular,
  afiliacionCerradaDelTitular, estadoIdentidad, fechaNacimiento,
}) {
  const base = {
    estadoIdentidad, estadoAfiliacion: null, estadoRelacion: null,
    enCesantia: false, cesantiaHasta: null,
  };

  if (afiliacionPropia) {
    const vigenteAfil = afiliacionPropia.estado === 'ACTIVA';
    return {
      ...base,
      estadoAfiliacion: afiliacionPropia.estado,
      vigente: vigenteAfil,
      motivo: vigenteAfil
        ? 'Titular con afiliación activa'
        : `Titular con afiliación en estado ${afiliacionPropia.estado}`,
    };
  }

  if (relacion) {
    const edad = evaluarLimiteEdad({ ...relacion, fechaNacimiento });
    if (edad.vencido) return { ...base, vigente: false, estadoAfiliacion: afiliacionDelTitular?.estado ?? null,
      estadoRelacion: relacion.estado, motivo: 'Vencimiento por edad el ' + fechaLegible(edad.fechaLimite) };
    const relacionCubre = ESTADOS_RELACION_CON_COBERTURA.includes(relacion.estado);
    const titularActivo = afiliacionDelTitular?.estado === 'ACTIVA';
    let motivo;
    if (!titularActivo) motivo = 'El titular no tiene afiliación activa';
    else if (!relacionCubre) motivo = `Relación familiar en estado ${relacion.estado}`;
    else motivo = 'Beneficiario de titular con afiliación activa';
    return {
      ...base,
      estadoAfiliacion: afiliacionDelTitular?.estado ?? null,
      estadoRelacion: relacion.estado,
      vigente: relacionCubre && titularActivo,
      motivo,
    };
  }

  // Sin vínculo vigente, pero con historial: hay que decir que fue dada de baja,
  // no que nunca existió.
  // Dado de baja pero dentro de la cesantía: el reglamento le conserva las
  // prestaciones en especie hasta esa fecha, así que SÍ se le atiende.
  if (afiliacionCerrada && enCesantia(afiliacionCerrada.cesantiaHasta)) {
    return {
      ...base,
      estadoAfiliacion: afiliacionCerrada.estado,
      enCesantia: true,
      cesantiaHasta: soloFecha(afiliacionCerrada.cesantiaHasta),
      vigente: true,
      motivo: `En período de cesantía hasta el ${fechaLegible(afiliacionCerrada.cesantiaHasta)}`,
    };
  }

  // El beneficiario hereda la cesantía del titular que lo arrastró: su relación
  // está cerrada, pero la afiliación del titular todavía cubre.
  if (afiliacionCerradaDelTitular && enCesantia(afiliacionCerradaDelTitular.cesantiaHasta)) {
    return {
      ...base,
      estadoAfiliacion: afiliacionCerradaDelTitular.estado,
      enCesantia: true,
      cesantiaHasta: soloFecha(afiliacionCerradaDelTitular.cesantiaHasta),
      vigente: true,
      motivo: `Beneficiario en período de cesantía hasta el ${fechaLegible(afiliacionCerradaDelTitular.cesantiaHasta)}`,
    };
  }

  if (afiliacionCerrada) {
    return {
      ...base,
      estadoAfiliacion: afiliacionCerrada.estado,
      vigente: false,
      motivo: afiliacionCerrada.estado === 'DESAFILIADA'
        ? `Desafiliado desde ${fechaLegible(afiliacionCerrada.fechaFin)}`
        : `Última afiliación cerrada el ${fechaLegible(afiliacionCerrada.fechaFin)}`,
    };
  }

  return { ...base, vigente: false, motivo: 'Sin afiliación ni relación familiar registrada' };
}

/**
 * `persona` debe venir con afiliaciones, relacionComoBeneficiario (incluyendo
 * titular.afiliaciones) y el empleador de la afiliación vigente.
 */
function mapPaciente(persona) {
  if (!persona) return null;

  // `afiliaciones` viene ordenada por fechaInicio desc, así que la primera es la
  // más reciente aunque esté cerrada.
  const afiliacionPropia = vigente(persona.afiliaciones);
  const afiliacionCerrada = afiliacionPropia ? null : (persona.afiliaciones ?? [])[0] ?? null;
  const relacion = (persona.relacionComoBeneficiario ?? []).find(
    (r) => r.fechaFin === null && !['TERMINADA', 'BAJA'].includes(r.estado),
  ) ?? null;
  const afiliacionDelTitular = relacion ? vigente(relacion.titular?.afiliaciones) : null;
  // Sólo para la cesantía: si no hay relación vigente, la última cerrada y la
  // afiliación de SU titular. `relacion` sigue significando "vínculo vigente",
  // que es lo que determina el rol y el resto de la ficha.
  const relacionCerrada = relacion
    ? null
    : (persona.relacionComoBeneficiario ?? []).find((r) => r.fechaFin !== null) ?? null;
  const afiliacionCerradaDelTitular = relacionCerrada
    ? (relacionCerrada.titular?.afiliaciones ?? [])[0] ?? null
    : null;
  let fechaBajaCarnet = null;
  let fechaCesantiaCarnet = null;
  if (!afiliacionPropia && !relacion) {
    const finPropio = soloFecha(afiliacionCerrada?.fechaFin);
    const finFamiliar = soloFecha(relacionCerrada?.fechaFin);
    if (finFamiliar && (!finPropio || finFamiliar > finPropio)) {
      fechaBajaCarnet = finFamiliar;
      if (finFamiliar === soloFecha(afiliacionCerradaDelTitular?.fechaFin)) {
        fechaCesantiaCarnet = soloFecha(afiliacionCerradaDelTitular?.cesantiaHasta);
      }
    } else if (finPropio) {
      fechaBajaCarnet = finPropio;
      fechaCesantiaCarnet = soloFecha(afiliacionCerrada?.cesantiaHasta);
    }
  }

  return {
    id: persona.id,
    fechaBajaCarnet,
    fechaCesantiaCarnet,
    establecimientoId: persona.establecimientoId ?? null,
    tipoDocumento: normalizarTipoDocumento(persona.tipoDocumento),
    numeroDocumento: persona.numeroDocumento,
    complemento: persona.complemento,
    lugarExpedicion: persona.lugarExpedicion,

    nombres: persona.nombres,
    primerApellido: persona.primerApellido,
    segundoApellido: persona.segundoApellido,
    nombreCompleto: nombreCompleto(persona),
    matricula: persona.matricula ?? null,

    fechaNacimiento: persona.fechaNacimiento,
    edad: calcularEdad(persona.fechaNacimiento),
    sexo: persona.sexo,
    // Se devuelven para que la pantalla de edición pueda precargarlas; sin esto
    // una edición las mandaría vacías y las borraría sin que nadie lo pida.
    nacionalidad: persona.nacionalidad ?? null,
    estadoCivil: persona.estadoCivil ?? null,
    grupoSanguineo: persona.grupoSanguineo,
    telefono: persona.telefono,
    telefonoMovil: persona.telefonoMovil,
    direccion: persona.direccion,
    numeroDireccion: persona.numeroDireccion ?? null,
    zona: persona.domicilioZona?.zona ?? null,
    correoContacto: persona.correoContacto,
    nombreContacto: persona.nombreContacto,
    numeroContacto: persona.numeroContacto,

    rol: afiliacionPropia || afiliacionCerrada ? 'TITULAR' : relacion ? 'BENEFICIARIO' : null,
    parentesco: relacion?.parentesco ?? null,
    titularPersonaId: relacion?.titularPersonaId ?? null,
    titularNombre: relacion?.titular ? nombreCompleto(relacion.titular) : null,
    titularDireccion: relacion?.titular?.direccion ?? null,
    titularNumeroDireccion: relacion?.titular?.numeroDireccion ?? null,
    titularZona: relacion?.titular?.domicilioZona?.zona ?? null,

    regional: normalizarRegional(afiliacionPropia?.regional ?? afiliacionDelTitular?.regional ?? afiliacionCerrada?.regional),
    enteGestor: afiliacionPropia?.enteGestor ?? afiliacionCerrada?.enteGestor ?? afiliacionDelTitular?.enteGestor ?? null,
    empleador: afiliacionPropia?.empleador
      ? { id: afiliacionPropia.empleador.id, razonSocial: afiliacionPropia.empleador.razonSocial }
      : null,
    afiliacionActual: afiliacionPropia || afiliacionCerrada ? {
      id: (afiliacionPropia || afiliacionCerrada).id,
      condicion: (afiliacionPropia || afiliacionCerrada).condicion,
      ocupacion: (afiliacionPropia || afiliacionCerrada).cargo ?? null,
      fechaIngresoTrabajo: (afiliacionPropia || afiliacionCerrada).fechaIngresoTrabajo || (afiliacionPropia || afiliacionCerrada).fechaInicio,
      fechaAfiliacion: (afiliacionPropia || afiliacionCerrada).fechaInicio,
      fechaBaja: (afiliacionPropia || afiliacionCerrada).fechaFin,
      fechaCesantia: (afiliacionPropia || afiliacionCerrada).cesantiaHasta ?? null,
      salarioMensual: (afiliacionPropia || afiliacionCerrada).totalGanado ?? null,
      estado: (afiliacionPropia || afiliacionCerrada).estado,
      observacion: (afiliacionPropia || afiliacionCerrada).motivo ?? null,
    } : null,

    derechos: calcularDerechos({
      afiliacionPropia,
      afiliacionCerrada,
      relacion,
      afiliacionDelTitular,
      afiliacionCerradaDelTitular,
      estadoIdentidad: persona.estadoIdentidad,
      fechaNacimiento: persona.fechaNacimiento,
    }),
  };
}

/** Include de Prisma necesario para que mapPaciente tenga todo lo que precisa. */
const INCLUDE_PACIENTE = {
  domicilioZona: { select: { zona: true } },
  afiliaciones: {
    include: { empleador: true },
    orderBy: { fechaInicio: 'desc' },
  },
  relacionComoBeneficiario: {
    // Se traen también las cerradas: una relación cerrada por la baja del
    // titular todavía da cobertura mientras corre la cesantía. El límite evita
    // arrastrar el historial entero de alguien con muchos vínculos.
    orderBy: { fechaInicio: 'desc' },
    take: 5,
    include: {
      titular: {
        include: {
          domicilioZona: { select: { zona: true } },
          afiliaciones: { orderBy: { fechaInicio: 'desc' }, take: 1 },
        },
      },
    },
  },
};

module.exports = { mapPaciente, calcularDerechos, calcularEdad, nombreCompleto, INCLUDE_PACIENTE };
