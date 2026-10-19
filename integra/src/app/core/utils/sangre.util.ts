/**
 * Grupos sanguíneos ABO/Rh.
 *
 * Única fuente de la lista en el cliente. Estaba escrita cinco veces —en las
 * tres pantallas de banco de sangre, en el padrón de personas, y una sexta vez
 * como unión de literales en `TipoSangre`—, todas iguales y todas capaces de
 * desincronizarse por separado.
 *
 * El tipo se **deriva** de la lista: agregar un grupo acá lo agrega al tipo, y
 * no hay forma de que uno diga algo distinto del otro.
 *
 * El espejo del servidor es `backend/src/utils/sangre.js`, que es quien valida.
 */
export const GRUPOS_SANGUINEOS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] as const;

export type TipoSangre = (typeof GRUPOS_SANGUINEOS)[number];
