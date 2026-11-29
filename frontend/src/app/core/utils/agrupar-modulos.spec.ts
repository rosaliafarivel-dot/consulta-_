import { agruparModulos, estadoInicialAcordeon } from './agrupar-modulos';
import { Modulo } from '../models/modulo.model';

const modulo = (id: number, grupo: string | undefined, orden: number): Modulo => ({
  mdl_id: id,
  mdl_nombre: `Módulo ${id}`,
  mdl_descripcion: '',
  mdl_icono: '',
  mdl_ruta: `/m${id}`,
  mdl_orden: orden,
  mdl_color: '#000',
  mdl_roles: [1],
  mdl_grupo: grupo,
  mdl_activo: true
});

describe('agruparModulos', () => {
  it('sin módulos no hay grupos', () => {
    expect(agruparModulos([])).toEqual([]);
  });

  it('junta los módulos consecutivos del mismo grupo', () => {
    const grupos = agruparModulos([
      modulo(1, 'EMR', 1),
      modulo(2, 'EMR', 2),
      modulo(3, 'LIS', 3)
    ]);
    expect(grupos.map(g => g.nombre)).toEqual(['EMR', 'LIS']);
    expect(grupos[0].modulos.length).toBe(2);
  });

  it('un módulo sin grupo cae en "Otros"', () => {
    expect(agruparModulos([modulo(1, undefined, 1)])[0].nombre).toBe('Otros');
  });

  it('combina en una sola sección los módulos del mismo grupo aunque estén separados', () => {
    const grupos = agruparModulos([
      modulo(1, 'EMR', 1),
      modulo(2, 'LIS', 2),
      modulo(3, 'EMR', 3)
    ]);
    expect(grupos.map(g => g.nombre)).toEqual(['EMR', 'LIS']);
    expect(grupos[0].modulos.map(m => m.mdl_id)).toEqual([1, 3]);
  });

});

describe('estadoInicialAcordeon', () => {
  it('expande sólo EMR y colapsa el resto', () => {
    const estado = estadoInicialAcordeon(agruparModulos([
      modulo(1, 'EMR', 1),
      modulo(2, 'Salud Pública', 2),
      modulo(3, 'Administración', 3)
    ]));
    expect(estado).toEqual({ 'EMR': true, 'Salud Pública': false, 'Administración': false });
  });
});
