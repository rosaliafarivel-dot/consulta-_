/**
 * Reglas de la entidad empleadora, del lado del cliente.
 *
 * Espejo de `backend/src/utils/empresa.js`: aquí sirve para mostrar u ocultar
 * la casilla del representante legal, allá para decidir qué se guarda. El
 * servidor es el que manda; si los dos discreparan, gana el servidor.
 */

/** Tipos de empleador que son personas jurídicas y por tanto tienen representante. */
export const TIPOS_CON_REPRESENTANTE = ['PUBLICO', 'PRIVADO', 'MIXTO'];

/**
 * ¿Corresponde pedir representante legal para este tipo de empleador?
 *
 * Un empleador INDEPENDIENTE es una persona natural que se emplea a sí misma:
 * no tiene a quién nombrar. Cualquier otro tipo, incluido uno desconocido, sí.
 */
export function requiereRepresentanteLegal(tipoEmpleador: string | null | undefined): boolean {
  const tipo = (tipoEmpleador ?? '').trim().toUpperCase();
  if (!tipo) return true;
  return tipo !== 'INDEPENDIENTE';
}

export function correoValido(correo: string): boolean {
  return /^[a-z0-9!#$%&'*+\/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+\/=?^_`{|}~-]+)*@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(correo);
}
