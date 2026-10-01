const fs = require('fs');
const { gruposPartidos, RUTA_JSON } = require('../../../scripts/sincronizar-navegacion');

/**
 * El riel lateral agrupa módulos CONSECUTIVOS por `mdl_grupo`
 * (integra/src/app/core/utils/agrupar-modulos.ts). Si los módulos de un grupo
 * no quedan juntos en el orden, ese grupo aparece dos veces en la navegación.
 * Este test vigila el dato real, que es donde se rompe.
 */
describe('modulos.json — navegación', () => {
  const { modulos } = JSON.parse(fs.readFileSync(RUTA_JSON, 'utf8'));
  const activos = modulos.filter((m) => m.mdl_activo);
  const paraAgrupar = activos.map((m) => ({ grupo: m.mdl_grupo ?? null, orden: m.mdl_orden }));

  it('ningún grupo queda partido en dos por el orden', () => {
    expect(gruposPartidos(paraAgrupar)).toEqual([]);
  });

  it('no hay dos módulos con el mismo orden', () => {
    const ordenes = activos.map((m) => m.mdl_orden);
    expect(new Set(ordenes).size).toBe(ordenes.length);
  });

  it('todo módulo activo declara su grupo', () => {
    expect(activos.filter((m) => !m.mdl_grupo).map((m) => m.mdl_nombre)).toEqual([]);
  });

  it('los grupos salen en el orden esperado', () => {
    const secuencia = [];
    for (const m of [...activos].sort((a, b) => a.mdl_orden - b.mdl_orden)) {
      if (secuencia[secuencia.length - 1] !== m.mdl_grupo) secuencia.push(m.mdl_grupo);
    }
    expect(secuencia).toEqual([
      'EMR', 'Salud Pública', 'LIS', 'RIS / PACS', 'Banco de Sangre', 'Farmacia', 'Administración',
    ]);
  });
});
