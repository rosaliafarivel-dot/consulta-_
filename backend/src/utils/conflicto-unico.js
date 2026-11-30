const ApiError = require('./api-error');

function camposUnicos(error) {
  const target = error?.meta?.target;
  return Array.isArray(target) ? target : typeof target === 'string' ? [target] : [];
}

function esClavePrimaria(error) {
  const campos = camposUnicos(error);
  return campos.length === 1 && (campos[0] === 'id' || /_pkey$/.test(campos[0]) || /^(per|afl|pln|ldv|rlf|dcr|ada|aus|dld)_id$/.test(campos[0]));
}

function errorPersonaDuplicada(error) {
  if (esClavePrimaria(error)) return new ApiError(409, 'secuencia_desactualizada',
    'El contador de identificadores de la base está desactualizado. No es un documento duplicado. El administrador debe ejecutar la reparación de secuencias.');
  if (camposUnicos(error).some(c => /matricula/i.test(c))) return new ApiError(409, 'matricula_duplicada',
    'La matrícula generada ya está asignada. Vuelva a intentar el registro para obtener otra matrícula.');
  if (camposUnicos(error).some(c => /Documento|documento|complemento/.test(c))) return new ApiError(409, 'persona_duplicada',
    'Ese documento y complemento ya están registrados, posiblemente en otra sucursal. Revise el registro existente antes de crear otro.');
  return new ApiError(409, 'identificador_duplicado', 'Existe un conflicto de identificadores al registrar. No se confirmó un documento duplicado; solicite revisar la restricción de la base.');
}

module.exports = { camposUnicos, esClavePrimaria, errorPersonaDuplicada };
