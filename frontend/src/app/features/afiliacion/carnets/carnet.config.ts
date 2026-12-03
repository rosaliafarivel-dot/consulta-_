/**
 * Datos institucionales del carnet. Son decisiones de la institución, no de la
 * lógica: se cambian acá sin tocar el generador.
 */

/** Años de vigencia impresos en el carnet. El sistema anterior usaba 5. */
export const VIGENCIA_ANIOS = 5;

/**
 * Regional que se imprime cuando la afiliación no la trae. El padrón anterior
 * era todo "LA PAZ" (archivo `aseguradoslp`).
 */
export const REGIONAL_POR_DEFECTO = 'SIN REGIONAL';

/** Identificación de la encargada en el pie de firma del reverso. */
export const FIRMA_AFILIACIONES = { nombre: 'Celina Montaño Iturri', documento: 'CI 4890158 LP', cargo: 'Encargada de Afiliaciones' } as const;

/**
 * Teléfonos que se imprimen en el reverso. Son los del sistema anterior.
 *
 * ATENCIÓN: `77777777` parece un número de relleno y no de emergencias reales;
 * confírmelo antes de imprimir carnets. Con `null` la línea no se imprime.
 */
export const CONTACTO_INSTITUCIONAL: { telefonoFijo: string | null; telefonoEmergencias: string | null } = {
  telefonoFijo: '3461111',
  telefonoEmergencias: null,
};

/** Texto del reverso (del sistema anterior, con tildes y un error de concordancia corregido). */
export const TEXTO_LEGAL = {
  titulo: 'Señor Asegurado:',
  cuerpo:
    'De conformidad al artículo 35 del Reglamento de Seguridad Social y art. 15 del D. L. 13214, la presentación '
    + 'del carnet de asegurado es imprescindible para cualquier atención médica, asimismo las papeletas de pago '
    + 'de cualquiera de los 2 meses anteriores a la consulta.',
};

/**
 * Qué lleva el QR.
 *  - 'completo': los campos de `QR_CAMPOS`, una línea por dato; se lee sin conexión.
 *  - 'matricula': solo la matrícula (o el CI si aún no tiene); el dato personal no viaja en el carnet.
 */
export const QR_CONTENIDO: 'completo' | 'matricula' = 'completo';

export type CampoQr = 'nombre' | 'matricula' | 'documento' | 'regional' | 'empresa' | 'sangre' | 'direccion' | 'telefono';

/**
 * Campos del QR en modo 'completo'. Cada campo extra agranda el código y achica sus módulos:
 * con dirección y teléfono (como el sistema anterior) el QR pasa de 41 a 53 módulos por lado y
 * queda en 0,33 mm por módulo, que un lector de laboratorio lee pero un celular sobre una tarjeta
 * impresa puede no leer. Se dejan afuera por eso y porque son datos personales que no hace falta
 * llevar en la tarjeta.
 */
export const QR_CAMPOS: ReadonlyArray<CampoQr> = ['nombre', 'matricula', 'documento', 'regional', 'empresa', 'sangre'];

/** Nivel de corrección de errores del QR. 'L' = menos módulos (más fácil de leer a 17 mm); 'M' resiste más desgaste. */
export const QR_CORRECCION: 'L' | 'M' = 'L';

export type VarianteLetra = 'normal' | 'grande';

export const TIPOGRAFIAS_CARNET = [
  { valor: 'Saira', etiqueta: 'Saira condensada' },
  { valor: 'helvetica', etiqueta: 'Helvetica' },
  { valor: 'times', etiqueta: 'Times' },
] as const;

export type TipografiaCarnet = typeof TIPOGRAFIAS_CARNET[number]['valor'];

/** Cuerpo de letra, en puntos, por variante. La grande corresponde a `credencialresp.php` del sistema anterior (8 pt). */
export const LETRAS: Record<VarianteLetra, { etiqueta: number; valor: number }> = {
  normal: { etiqueta: 8, valor: 6.5 },
  grande: { etiqueta: 8.5, valor: 8 },
};

/** Marco de la foto sobre el fondo del frente, en milímetros (medido sobre la imagen). */
export const MARCO_FOTO = { x: 64.1, y: 19.2, ancho: 18.3, alto: 19.2, radio: 0.2 } as const;

/** Tamaño al que el navegador recorta y reduce la foto antes de subirla (mismo aspecto que el marco). */
export const FOTO_SUBIDA = {
  ancho: 412,
  alto: Math.round(412 * (MARCO_FOTO.alto / MARCO_FOTO.ancho)),
  calidad: 0.85,
} as const;

/** Rutas de los recursos del carnet, relativas a la raíz de la aplicación. */
export const RECURSOS_CARNET = {
  frente: 'assets/carnet/carnet-frente-v2.jpg',
  reverso: 'assets/carnet/carnet-reverso.jpg',
  logo: 'assets/login/simbolo-caja.png',
  fuentes: {
    regular: 'assets/carnet/fonts/SairaExtraCondensed-Regular.ttf',
    semibold: 'assets/carnet/fonts/SairaExtraCondensed-SemiBold.ttf',
    bold: 'assets/carnet/fonts/SairaExtraCondensed-Bold.ttf',
  },
} as const;
