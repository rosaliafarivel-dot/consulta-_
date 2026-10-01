/**
 * Reglas de la entidad empleadora.
 *
 * El representante legal sólo tiene sentido cuando la empresa es una **persona
 * jurídica**: una sociedad, una entidad pública o una mixta actúan a través de
 * alguien que las representa. Un empleador INDEPENDIENTE es una persona
 * natural que se emplea a sí misma, así que no tiene a quién nombrar: ahí el
 * campo no se pide, no se muestra y se guarda como NULL.
 *
 * La misma regla vive en el cliente (`core/utils/empresa.util.ts`) para
 * mostrar u ocultar la casilla; ésta es la que manda, porque es la que escribe.
 */

/** Tipos de empleador que son personas jurídicas y por tanto tienen representante. */
const TIPOS_CON_REPRESENTANTE = ['PUBLICO', 'PRIVADO', 'MIXTO'];

/**
 * ¿Corresponde pedir representante legal para este tipo de empleador?
 *
 * Un tipo desconocido se trata como persona jurídica: es preferible pedir un
 * dato de más que perder el representante de una empresa por un tipo nuevo que
 * todavía no figura en la lista.
 */
function requiereRepresentanteLegal(tipoEmpleador) {
  const tipo = String(tipoEmpleador ?? '').trim().toUpperCase();
  if (!tipo) return true;
  return tipo !== 'INDEPENDIENTE';
}

module.exports = { requiereRepresentanteLegal, TIPOS_CON_REPRESENTANTE };
