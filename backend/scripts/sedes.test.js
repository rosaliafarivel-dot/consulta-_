const { prepararPlan } = require('./preparar-catalogo-sedes');
const { dependenciasDeSedes } = require('./auditar-sedes');
const catalogo = require('../config/sedes-institucionales.json');

describe('Revisión de sedes institucionales', () => {
  test('un alias solo identifica una sucursal del departamento correspondiente', () => {
    const plan = prepararPlan([], [
      { id: 1, nombre: 'La Paz', departamentoId: 10 },
      { id: 2, nombre: 'La Paz', departamentoId: 20 },
    ], [{ id: 10, nombre: 'La Paz' }, { id: 20, nombre: 'Oruro' }]);
    expect(plan.sucursalesFarmacia.find(s => s.codigo === 'LP-REGIONAL-SOPOCACHI').coincidencias).toEqual([1]);
    expect(plan.sucursalesFueraCatalogo.map(s => s.id)).toEqual([2]);
  });

  test('rechaza duplicados en lugar de escoger arbitrariamente una sede', () => {
    const nombre = catalogo.sedes[0].nombre;
    expect(() => prepararPlan([{ id: 1, nombre }, { id: 2, nombre }], [], [])).toThrow(/varias coincidencias/);
  });

  test('un catálogo ya normalizado conserva las correspondencias al repetir la revisión', () => {
    const departamentos = [...new Set(catalogo.sedes.map(s => s.departamento))]
      .map((nombre, index) => ({ id: index + 1, nombre }));
    const establecimientos = catalogo.sedes.map((s, index) => ({ id: index + 100, nombre: s.nombre }));
    const sucursales = catalogo.sedes.map((s, index) => ({
      id: index + 200, nombre: s.nombre,
      departamentoId: departamentos.find(d => d.nombre === s.departamento).id,
    }));
    const plan = prepararPlan(establecimientos, sucursales, departamentos);
    expect(plan.establecimientosFueraCatalogo).toEqual([]);
    expect(plan.sucursalesFueraCatalogo).toEqual([]);
    expect(plan.establecimientos.every(s => s.coincidencias.length === 1)).toBe(true);
    expect(plan.sucursalesFarmacia.every(s => s.coincidencias.length === 1)).toBe(true);
  });

  test('incluye columnas de sede sin relación Prisma y no confunde relaciones inversas', () => {
    const modelos = [{ name: 'Registro', dbName: 'registros', fields: [
      { name: 'establecimientoId', dbName: 'sede_id', kind: 'scalar' },
      { name: 'nombre', kind: 'scalar' },
      { name: 'sucursales', type: 'FarmadocSucursal', kind: 'object', relationFromFields: [] },
    ] }];
    expect(dependenciasDeSedes(modelos)).toEqual([{
      modelo: 'Registro', tabla: 'registros', campo: 'sede_id', catalogo: 'Establecimiento',
      relacionDeclaradaEnPrisma: false,
    }]);
  });
});
