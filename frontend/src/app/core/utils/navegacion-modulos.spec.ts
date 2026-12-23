import { Modulo } from '../models/modulo.model';
import { RUTA_VIGENCIA, moduloDeUrl, ordenarNavegacion } from './navegacion-modulos';

const modulo = (ruta: string): Modulo => ({ mdl_ruta: ruta }) as Modulo;
const rutas = (modulos: Modulo[]) => modulos.map(m => m.mdl_ruta);

describe('Navegación de módulos', () => {
  const catalogo = ['/afiliacion', '/subsidios', '/reserva-fichas', '/consulta-externa', '/cotizaciones', RUTA_VIGENCIA, '/uti'].map(modulo);

  it('ubica Vigencia después de Cotizaciones y conserva el resto', () => {
    expect(rutas(ordenarNavegacion(catalogo))).toEqual([
      '/afiliacion', '/cotizaciones', RUTA_VIGENCIA, '/reserva-fichas', '/subsidios', '/consulta-externa', '/uti',
    ]);
  });

  it('conserva los permisos del catálogo y no inventa Vigencia si no viene del servidor', () => {
    expect(rutas(ordenarNavegacion(catalogo.filter(m => m.mdl_ruta !== RUTA_VIGENCIA)))).not.toContain(RUTA_VIGENCIA);
  });

  it('marca sólo el módulo más específico', () => {
    const modulos = catalogo;
    expect(moduloDeUrl(modulos, RUTA_VIGENCIA)?.mdl_ruta).toBe(RUTA_VIGENCIA);
    expect(moduloDeUrl(modulos, `${RUTA_VIGENCIA}/incapacidades`)?.mdl_ruta).toBe(RUTA_VIGENCIA);
    expect(moduloDeUrl(modulos, '/afiliacion/titulares')?.mdl_ruta).toBe('/afiliacion');
    expect(moduloDeUrl(modulos, '/landing')).toBeUndefined();
  });
});
