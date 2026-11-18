const { AsyncLocalStorage } = require('async_hooks');
const contexto = new AsyncLocalStorage();

// La matrícula es única en toda la institución. Sólo se autoriza comprobar una
// cadena concreta, nunca recuperar filas de otra sede ni contar todo su padrón.
function esConsultaMatricula(params) {
  return contexto.getStore() === true && params.model === 'Persona' && params.action === 'count' &&
    typeof params.args?.where?.matricula === 'string' && Object.keys(params.args.where).length === 1;
}
async function matriculaTomada(matricula) {
  const prisma = require('../config/prisma-client');
  return contexto.run(true, async () => (await prisma.persona.count({ where: { matricula } })) > 0);
}
module.exports = { esConsultaMatricula, matriculaTomada };
