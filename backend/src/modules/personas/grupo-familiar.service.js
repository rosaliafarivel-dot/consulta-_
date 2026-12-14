const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const personas = require('./personas.service');
const afiliaciones = require('../afiliaciones/afiliaciones.service');
const relaciones = require('../relaciones-familiares/relaciones-familiares.service');

const esObjeto = valor => valor !== null && typeof valor === 'object' && !Array.isArray(valor);

async function guardar({ titularId = null, persona, afiliacion, correccion, beneficiarios = [] }, req) {
  if (!esObjeto(persona) || !Array.isArray(beneficiarios) || (afiliacion !== undefined && !esObjeto(afiliacion))
    || (correccion !== undefined && (!titularId || !esObjeto(correccion) || afiliacion
      || !Number.isInteger(correccion.id) || !esObjeto(correccion.datos)))) {
    throw new ApiError(400, 'grupo_familiar_invalido', 'Revise los datos de la persona, la afiliación y sus beneficiarios');
  }
  if (beneficiarios.length && afiliacion?.condicion === 'DERECHOHABIENTE') {
    throw new ApiError(409, 'derechohabiente_sin_beneficiarios', 'La condición Derechohabiente no permite registrar beneficiarios');
  }
  for (const beneficiario of beneficiarios) {
    if (!esObjeto(beneficiario) || !beneficiario.parentesco || !beneficiario.fechaInicio
      || (beneficiario.personaId === undefined ? !esObjeto(beneficiario.persona) :
        !Number.isInteger(beneficiario.personaId) || beneficiario.personaId <= 0 || beneficiario.persona !== undefined)) {
      throw new ApiError(400, 'beneficiario_invalido', 'Indique la persona, el parentesco y el inicio del vínculo de cada beneficiario');
    }
  }

  if (!titularId) personas.validarRegistro(persona);
  for (const beneficiario of beneficiarios) {
    if (beneficiario.persona) personas.validarRegistro(beneficiario.persona);
  }

  for (let intento = 0; ; intento += 1) {
    try {
      return await prisma.$transaction(async db => {
        const titular = titularId
          ? await personas.actualizar(titularId, persona, req, db, { completarMatricula: true })
          : await personas.crear(persona, req, db);
        let vigente = await afiliaciones.vigenteDe(titular.id, db);
        if (afiliacion) vigente = await afiliaciones.crear({ ...afiliacion, personaId: titular.id }, req, db);
        if (correccion) {
          if (!vigente || vigente.id !== correccion.id) {
            throw new ApiError(409, 'afiliacion_cambio', 'La afiliación vigente cambió. Abra nuevamente el registro antes de editar.');
          }
          vigente = await afiliaciones.actualizar(vigente.id, correccion.datos, req, db);
        }
        if (beneficiarios.length && !vigente) {
          throw new ApiError(409, 'titular_sin_afiliacion', 'Registre una afiliación como titular para agregar beneficiarios');
        }
        if (beneficiarios.length && vigente?.condicion === 'DERECHOHABIENTE') {
          throw new ApiError(409, 'derechohabiente_sin_beneficiarios', 'La condición Derechohabiente no permite registrar beneficiarios');
        }
        for (const beneficiario of beneficiarios) {
          const beneficiarioPersonaId = beneficiario.personaId ?? (await personas.crear(beneficiario.persona, req, db)).id;
          await relaciones.crear({
            titularPersonaId: titular.id,
            beneficiarioPersonaId,
            parentesco: beneficiario.parentesco,
            discapacidad: beneficiario.discapacidad,
            numeroCertificadoDiscapacidad: beneficiario.numeroCertificadoDiscapacidad,
            resolucionProcedencia: beneficiario.resolucionProcedencia,
            fechaInicio: beneficiario.fechaInicio,
          }, req, db);
        }
        return personas.obtenerPaciente(titular.id, db);
      }, { isolationLevel: 'Serializable', timeout: 15000 });
    } catch (error) {
      if ((error.code === 'P2034' || personas.esColisionMatricula(error)) && intento < 4) continue;
      if (error.code === 'P2034') {
        throw new ApiError(409, 'grupo_familiar_en_conflicto', 'El padrón cambió durante el guardado. Vuelva a intentar.');
      }
      throw error;
    }
  }
}

module.exports = { guardar };
