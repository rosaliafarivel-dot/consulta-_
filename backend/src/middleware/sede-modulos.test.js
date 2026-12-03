const { Prisma } = require('.prisma/integra-app-client');
const { campoSede, filtroSede } = require('./sede-afiliacion');
const globales = require('../../config/catalogos-globales-sede.json').modelos;

test('todo modelo tiene sede obligatoria en HTTP o una excepción institucional documentada', () => {
  for (const modelo of Prisma.dmmf.datamodel.models) {
    if (globales[modelo.name]) {
      expect(typeof globales[modelo.name]).toBe('string');
      expect(filtroSede(modelo.name, 20)).toBeNull();
    } else {
      expect(modelo.fields.find(f=>f.name===campoSede(modelo.name))?.type).toBe('Int');
      expect(filtroSede(modelo.name, 20)).not.toBeNull();
    }
  }
});

test('activos y movimientos conservan el filtro de sede independientemente de los permisos por zona', () => {
  expect(filtroSede('ActivoFijo',20)).toEqual({sedeId:20});
  const asignacion=JSON.stringify(filtroSede('ActivoAsignacion',20));
  expect(asignacion).toContain('activo'); expect(asignacion).toContain('custodio');
  expect(asignacion).toContain('20');
});
