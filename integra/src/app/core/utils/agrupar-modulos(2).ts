import { Modulo } from '../models/modulo.model';

export interface GrupoModulos {
  nombre: string;
  modulos: Modulo[];
}

/** Agrupa módulos consecutivos por `mdl_grupo`, preservando el orden (mdl_orden ya viene agrupado desde el backend). */
export function agruparModulos(modulos: Modulo[]): GrupoModulos[] {
  const grupos: GrupoModulos[] = [];
  for (const modulo of modulos) {
    const nombreGrupo = modulo.mdl_grupo ?? 'Otros';
    const grupoActual = grupos[grupos.length - 1];
    if (grupoActual?.nombre === nombreGrupo) {
      grupoActual.modulos.push(modulo);
    } else {
      grupos.push({ nombre: nombreGrupo, modulos: [modulo] });
    }
  }
  return grupos;
}

/** Estado inicial del acordeón de grupos: expandido solo "EMR", el resto colapsado. */
export function estadoInicialAcordeon(grupos: GrupoModulos[]): Record<string, boolean> {
  const estado: Record<string, boolean> = {};
  for (const g of grupos) estado[g.nombre] = g.nombre === 'EMR';
  return estado;
}
