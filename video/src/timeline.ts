import type { Acento } from './theme';

/**
 * Todos los tiempos del video en un solo lugar, en frames a 30 fps.
 * Ajustar aquí y no dentro de las escenas.
 */

export const ESCENAS = {
  intro: { desde: 0, duracion: 180 },
  problema: { desde: 180, duracion: 420 },
  presentacion: { desde: 600, duracion: 240 },
  comoFunciona: { desde: 840, duracion: 360 },
  capitulos: { desde: 1200, duracion: 3300 },
  montaje: { desde: 4500, duracion: 360 },
  beneficios: { desde: 4860, duracion: 240 },
  cierre: { desde: 5100, duracion: 300 },
} as const;

export interface Bloque {
  /** Inicio absoluto en frames, relativo al video completo. */
  desde: number;
  duracion: number;
  rol: string;
  frase: string;
  /** Nombres de archivo en public/capturas/, sin extensión. */
  capturas: string[];
}

export interface Capitulo {
  numero: string;
  titulo: string;
  acento: Acento;
  /** Tarjeta de capítulo. */
  tarjeta: { desde: number; duracion: number };
  bloques: Bloque[];
}

export const CAPITULOS: Capitulo[] = [
  {
    numero: '01',
    titulo: 'La llegada',
    acento: 'rojo',
    tarjeta: { desde: 1200, duracion: 60 },
    bloques: [
      {
        desde: 1260, duracion: 120, rol: 'Admisión',
        frase: 'Derechos **verificados**',
        capturas: ['afiliacion-validar-derechos'],
      },
      {
        desde: 1380, duracion: 120, rol: 'Admisión',
        frase: 'Fichas en **segundos**',
        capturas: ['reserva-fichas-nueva'],
      },
      {
        desde: 1500, duracion: 120, rol: 'Admisión',
        frase: 'Agenda **ordenada**',
        capturas: ['reserva-fichas-agenda', 'reserva-fichas-planificacion'],
      },
      {
        desde: 1620, duracion: 120, rol: 'Jefatura',
        frase: 'Consultorios **optimizados**',
        capturas: ['reserva-fichas-consultorios', 'reserva-fichas-indicadores'],
      },
    ],
  },
  {
    numero: '02',
    titulo: 'La consulta',
    acento: 'verde',
    tarjeta: { desde: 1740, duracion: 60 },
    bloques: [
      {
        desde: 1800, duracion: 90, rol: 'Enfermería',
        frase: 'Admisión **ágil**',
        capturas: ['consulta-externa-admision'],
      },
      {
        desde: 1890, duracion: 120, rol: 'Enfermería',
        frase: 'Signos vitales **al instante**',
        capturas: ['consulta-externa-signos-vitales'],
      },
      {
        desde: 2010, duracion: 120, rol: 'Médicos',
        frase: 'Consulta **sin papel**',
        capturas: ['consulta-externa-consulta'],
      },
      {
        desde: 2130, duracion: 120, rol: 'Médicos',
        frase: 'Receta **digital**',
        capturas: ['consulta-externa-prescripcion'],
      },
      {
        desde: 2250, duracion: 90, rol: 'Médicos',
        frase: 'Interconsultas **conectadas**',
        capturas: ['consulta-externa-interconsultas'],
      },
    ],
  },
  {
    numero: '03',
    titulo: 'El diagnóstico',
    acento: 'amarillo',
    tarjeta: { desde: 2340, duracion: 60 },
    bloques: [
      {
        desde: 2400, duracion: 120, rol: 'Laboratorio',
        frase: 'Muestras **trazables**',
        capturas: ['laboratorio-solicitudes', 'laboratorio-muestras'],
      },
      {
        desde: 2520, duracion: 120, rol: 'Laboratorio',
        frase: 'Resultados **conectados**',
        capturas: ['laboratorio-resultados'],
      },
      {
        desde: 2640, duracion: 90, rol: 'Imagenología',
        frase: 'Estudios **programados**',
        capturas: ['imagenologia-programacion'],
      },
      {
        desde: 2730, duracion: 90, rol: 'Imagenología',
        frase: 'Informes **al día**',
        capturas: ['imagenologia-informes'],
      },
    ],
  },
  {
    numero: '04',
    titulo: 'La hospitalización',
    acento: 'rojo',
    tarjeta: { desde: 2820, duracion: 60 },
    bloques: [
      {
        desde: 2880, duracion: 120, rol: 'Enfermería',
        frase: 'Camas **en vivo**',
        capturas: ['internacion-camas'],
      },
      {
        desde: 3000, duracion: 120, rol: 'Médicos',
        frase: 'Evolución **al día**',
        capturas: ['internacion-ingresos', 'internacion-evolucion'],
      },
      {
        desde: 3120, duracion: 90, rol: 'Enfermería',
        frase: 'Kardex **digital**',
        capturas: ['internacion-kardex', 'internacion-dietas'],
      },
      {
        desde: 3210, duracion: 90, rol: 'Cirugía',
        frase: 'Quirófanos **organizados**',
        capturas: ['quirurgico-programacion', 'quirurgico-quirofanos'],
      },
      {
        desde: 3300, duracion: 90, rol: 'Cirugía',
        frase: 'Cirugía **paso a paso**',
        capturas: ['quirurgico-preoperatorio', 'quirurgico-intraoperatorio', 'quirurgico-postoperatorio'],
      },
      {
        desde: 3390, duracion: 90, rol: 'UTI',
        frase: 'Monitoreo **continuo**',
        capturas: ['uti-monitoreo'],
      },
    ],
  },
  {
    numero: '05',
    titulo: 'Farmacia y logística',
    acento: 'verde',
    tarjeta: { desde: 3480, duracion: 60 },
    bloques: [
      {
        desde: 3540, duracion: 120, rol: 'Farmacia',
        frase: 'Dispensación **exacta**',
        capturas: ['farmacia-dispensacion'],
      },
      {
        desde: 3660, duracion: 90, rol: 'Farmacia',
        frase: 'Stock bajo **control**',
        capturas: ['farmacia-inventario'],
      },
      {
        desde: 3750, duracion: 90, rol: 'Farmacia',
        frase: 'Pacientes **protegidos**',
        capturas: ['farmacia-farmacovigilancia'],
      },
      {
        desde: 3840, duracion: 60, rol: 'Logística',
        frase: 'Almacenes **conectados**',
        capturas: ['almacenes-remisiones'],
      },
      {
        desde: 3900, duracion: 60, rol: 'Banco de sangre',
        frase: 'Sangre **disponible**',
        capturas: ['banco-sangre-inventario'],
      },
    ],
  },
  {
    numero: '06',
    titulo: 'Gestión y supervisión',
    acento: 'amarillo',
    tarjeta: { desde: 3960, duracion: 60 },
    bloques: [
      {
        desde: 4020, duracion: 120, rol: 'Dirección',
        frase: 'Cada acceso **registrado**',
        capturas: ['historia-clinica-trazabilidad'],
      },
      {
        desde: 4140, duracion: 120, rol: 'Sistemas',
        frase: 'Roles y **permisos**',
        capturas: ['seguridad-roles', 'seguridad-permisos'],
      },
      {
        desde: 4260, duracion: 90, rol: 'Sistemas',
        frase: 'Estándares **HL7 · FHIR**',
        capturas: ['configurar-interoperabilidad'],
      },
      {
        desde: 4350, duracion: 150, rol: 'Entes gestores',
        frase: 'Supervisión **en tiempo real**',
        capturas: ['asuss-tablero', 'asuss-dashboard'],
      },
    ],
  },
];

/** Escena 2 — las seis preguntas, 2 s cada una, y el remate. */
export const PREGUNTAS = [
  '¿Historias en **papel**?',
  '¿Fichas a **mano**?',
  '¿Filas **interminables**?',
  '¿Stock sin **control**?',
  '¿Camas **sin saber**?',
  '¿Datos **dispersos**?',
];
export const REMATE_PROBLEMA = 'Hay una **mejor** forma.';

/** Escena 6 — mosaico de módulos. */
export const MOSAICO = [
  'mosaico-vacunacion',
  'mosaico-epidemiologia',
  'mosaico-ambulancias',
  'mosaico-odontologia',
  'mosaico-trabajo-social',
  'mosaico-personal-salud',
  'mosaico-beneficiarios',
  'mosaico-empresas',
  'mosaico-especialidades',
  'mosaico-ausencias',
  'mosaico-catalogo-lab',
  'mosaico-equipamiento',
  'mosaico-emergencias',
  'mosaico-uti-camas',
  'mosaico-almacenes-gestion',
  'mosaico-farmacia-catalogo',
  'mosaico-banco-sangre-donantes',
  'mosaico-historia-clinica-buscar',
  'mosaico-seguridad-usuarios',
  'mosaico-landing',
];

export const TOTAL_MODULOS = 23;

export const ROLES_MONTAJE = [
  'Para **médicos**.',
  'Para **enfermería**.',
  'Para **farmacia**.',
  'Para **laboratorio**.',
  'Para **la gestión**.',
];

/** Escena 7 — beneficios, dos pares de 4 s. */
export const BENEFICIOS: [string, string][] = [
  ['Menos **papel**.', 'Más **atención**.'],
  ['Información **segura**.', 'Decisiones **a tiempo**.'],
];
