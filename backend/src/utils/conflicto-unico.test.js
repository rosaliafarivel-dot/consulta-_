const { errorPersonaDuplicada } = require('./conflicto-unico');
test.each([
  [['per_id'], 'secuencia_desactualizada'], [['rlf_id'], 'secuencia_desactualizada'], [['ada_id'], 'secuencia_desactualizada'], [['afl_id'], 'secuencia_desactualizada'],
  [['per_matricula'], 'matricula_duplicada'],
  [['per_tipo_documento', 'per_numero_documento', 'per_complemento'], 'persona_duplicada'],
  [undefined, 'identificador_duplicado'],
])('distingue el conflicto %j sin afirmar falsamente que se duplicó un documento', (target, code) => {
  expect(errorPersonaDuplicada({ code: 'P2002', meta: { target } })).toMatchObject({ status: 409, code });
});
