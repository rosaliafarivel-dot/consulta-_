import { Modulo } from '../models/modulo.model';

export interface GrupoModulos {
  nombre: string;
  modulos: Modulo[];
}

/** Agrupa todos los módulos por grupo y conserva el orden de su primera aparición. */
export function agruparModulos(modulos: Modulo[]): GrupoModulos[] {
  const grupos: GrupoModulos[] = [];
  const gruposPorClave = new Map<string, GrupoModulos>();

  for (const modulo of modulos) {
    const nombreGrupo = modulo.mdl_grupo?.trim() || 'Otros';
    const clave = nombreGrupo
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .toLocaleLowerCase('es');
    let grupo = gruposPorClave.get(clave);

    if (!grupo) {
      grupo = { nombre: nombreGrupo, modulos: [] };
      gruposPorClave.set(clave, grupo);
      grupos.push(grupo);
    }

    grupo.modulos.push(modulo);
  }

  return grupos;
}

/** Estado inicial del acordeón de grupos: expandido solo "EMR", el resto colapsado. */
export function estadoInicialAcordeon(grupos: GrupoModulos[]): Record<string, boolean> {
  const estado: Record<string, boolean> = {};
  for (const g of grupos) estado[g.nombre] = g.nombre === 'EMR';
  return estado;
}
