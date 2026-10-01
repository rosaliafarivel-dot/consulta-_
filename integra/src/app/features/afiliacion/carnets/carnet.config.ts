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
export const REGIONAL_POR_DEFECTO = 'LA PAZ';

/** Firmas del reverso. Las firmas manuscritas están en la imagen de fondo. */
export const FIRMANTES: ReadonlyArray<{ nombre: string; cargo: string }> = [
  { nombre: 'Lic. Cristina Cuellar Soliz', cargo: 'Encargado de Afiliaciones' },
  { nombre: 'Dr. Endhir Manuel Valle Larrea', cargo: 'Jefe Médico' },
];

/** Rutas de los recursos del carnet, relativas a la raíz de la aplicación. */
export const RECURSOS_CARNET = {
  frente: 'assets/carnet/carnet-frente.jpg',
  reverso: 'assets/carnet/carnet-reverso.jpg',
  fuentes: {
    regular: 'assets/carnet/fonts/SairaExtraCondensed-Regular.ttf',
    light: 'assets/carnet/fonts/SairaExtraCondensed-Light.ttf',
    semibold: 'assets/carnet/fonts/SairaExtraCondensed-SemiBold.ttf',
    bold: 'assets/carnet/fonts/SairaExtraCondensed-Bold.ttf',
  },
} as const;
