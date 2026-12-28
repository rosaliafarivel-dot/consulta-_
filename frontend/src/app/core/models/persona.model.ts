/**
 * Modelo de afiliación conforme a la normativa ASUSS/BDPA.
 *
 * Reemplaza a `Asegurado` y `Beneficiario`, que eran dos entidades separadas con
 * los mismos campos de identidad. Ahora hay una sola `Persona`; que alguien sea
 * titular o beneficiario se deriva de su afiliación y de sus relaciones
 * familiares, no de un campo `tipo`.
 */

export type EstadoIdentidad = 'PENDIENTE' | 'VALIDADO' | 'OBSERVADO' | 'NO_VALIDADO';
export type EstadoAfiliacion = 'PENDIENTE' | 'ACTIVA' | 'INACTIVA' | 'DESAFILIADA';
export type EstadoRelacion = 'PENDIENTE' | 'VALIDADA' | 'OBSERVADA' | 'TERMINADA';
export type CondicionAfiliado = 'TRABAJADOR' | 'RENTISTA' | 'DERECHOHABIENTE' | 'OTROS' | 'VOLUNTARIO' | 'TRANSFERENCIA';
export type Parentesco = 'CONYUGE' | 'HIJO' | 'PADRE' | 'MADRE' | 'HERMANO' | 'OTRO';
export type RolAfiliado = 'TITULAR' | 'BENEFICIARIO';
export type FuenteValidacion = 'SEGIP' | 'OVT' | 'SEPREC' | 'GESTORA';
export type ResultadoValidacion = 'COINCIDE' | 'NO_COINCIDE' | 'NO_ENCONTRADO' | 'ERROR';

/**
 * Derechos vigentes es OPERATIVO: decide si se puede atender. Es distinto de
 * "población validada" (lo que se reporta a la ASUSS), que además exige la
 * identidad validada. Una identidad observada advierte pero no bloquea.
 */
export interface Derechos {
  vigente: boolean;
  motivo: string;
  estadoIdentidad: EstadoIdentidad | null;
  estadoAfiliacion: EstadoAfiliacion | null;
  estadoRelacion?: EstadoRelacion | null;
  /** Dado de baja, pero todavía cubierto por el período de cesantía. */
  enCesantia?: boolean;
}

/** Vista aplanada que consume todo el código clínico. */
export type CategoriaPadron = 'TITULAR' | 'BENEFICIARIO' | 'BAJA' | 'OTRO';

export interface Paciente {
  fechaBajaCarnet?: string | null;
  fechaCesantiaCarnet?: string | null;
  categoriaPadron?: CategoriaPadron;
  id: number;
  tipoDocumento: string;
  numeroDocumento: string | null;
  complemento?: string | null;
  lugarExpedicion?: string | null;

  nombres: string;
  primerApellido: string;
  segundoApellido?: string | null;
  /** Calculado en el servidor: "Apellidos, Nombres". */
  nombreCompleto: string;
  /** Matrícula del asegurado (CNS), `AA-MMDD-XYZ`. La asigna el servidor al registrar. */
  matricula?: string | null;

  fechaNacimiento: string;
  /** Calculada en el servidor. */
  edad: number;
  sexo: 'M' | 'F';
  nacionalidad?: string | null;
  estadoCivil?: string | null;
  /** Uno de los ocho grupos ABO/Rh; el servidor rechaza cualquier otro valor. */
  grupoSanguineo?: string | null;
  telefono?: string | null;
  /** Celular, separado del fijo: es el que sirve para avisos y recordatorios. */
  telefonoMovil?: string | null;
  direccion?: string | null;
  numeroDireccion?: string | null;
  zona?: string | null;
  correoContacto?: string | null;
  nombreContacto?: string | null;
  numeroContacto?: string | null;

  rol: RolAfiliado | null;
  tiposBaja?: ('TITULAR' | 'BENEFICIARIO')[];
  parentesco?: Parentesco | null;
  titularPersonaId?: number | null;
  titularNombre?: string | null;
  titularDireccion?: string | null;
  titularNumeroDireccion?: string | null;
  titularZona?: string | null;

  enteGestor?: string | null;
  regional?: string | null;
  empleador?: { id: number; razonSocial: string } | null;
  afiliacionActual?: {
    id: number; condicion: string; ocupacion: string | null; fechaIngresoTrabajo: string;
    fechaAfiliacion: string; fechaBaja: string | null; fechaCesantia: string | null;
    salarioMensual: number | null; estado: string; observacion: string | null;
  } | null;

  derechos: Derechos;
}

/** Beneficiario listado desde su titular: añade datos del vínculo. */
export interface PacienteBeneficiario extends Paciente {
  relacionId: number;
  estadoRelacion: EstadoRelacion;
  vencidoPorEdad?: boolean;
  fechaExtincion?: string | null;
  observacionRelacion?: string | null;
}

export interface Afiliacion {
  id: number;
  personaId: number;
  enteGestor: string;
  empleadorId: number | null;
  empleador?: { id: number; razonSocial: string; nit: string; numeroPatronal?: string | null } | null;
  condicion: CondicionAfiliado;
  /** Qué es ese "otro". Sólo con condición OTROS; null en las demás. */
  condicionDetalle?: string | null;
  nroResolucionAsuss?: string | null;
  numeroPatronal?: string | null;
  /** Salario bruto declarado. null = no declarado, que no es lo mismo que 0. */
  totalGanado?: number | null;
  cargo?: string | null;
  modalidadContrato?:
    | 'INDEFINIDO'
    | 'LABORAL_EVENTUAL'
    | 'PLAZO_FIJO'
    | 'OBRA_DETERMINADA'
    | 'CONSULTOR_LINEA'
    | 'CONSULTOR_PRODUCTO'
    | 'SERVICIOS_PROFESIONALES'
    | 'INTERINATO'
    | 'PASANTIA'
    | 'OTRO'
    | string
    | null;
  regional?: string | null;
  fechaInicio: string;
  fechaIngresoTrabajo?: string | null;
  fechaFin: string | null;
  estado: EstadoAfiliacion;
  motivo?: string | null;
  vigente: boolean;
}

export interface RelacionFamiliar {
  id: number;
  titularPersonaId: number;
  titularNombre: string | null;
  beneficiarioPersonaId: number;
  beneficiarioNombre: string | null;
  beneficiarioTipoDocumento?: string | null;
  beneficiarioNumeroDocumento?: string | null;
  parentesco: Parentesco;
  discapacidad?: boolean;
  numeroCertificadoDiscapacidad?: string | null;
  resolucionProcedencia?: string | null;
  fechaInicio: string;
  fechaFin: string | null;
  estado: EstadoRelacion;
  documentoRespaldoId: number | null;
  documentoRespaldo?: {
    id: number;
    tipoDocumento: string;
    numeroDocumento: string | null;
    estadoValidacion: string;
  } | null;
  observacion?: string | null;
  vigente: boolean;
}

export interface ValidacionIdentidad {
  id: number;
  personaId: number;
  fuente: FuenteValidacion;
  resultado: ResultadoValidacion;
  estadoResultante: EstadoIdentidad;
  camposObservados: string[];
  mensaje?: string | null;
  fechaConsulta: string;
}

export interface ItemSaneamiento {
  personaId: number;
  nombreCompleto: string;
  tipoDocumento: string;
  numeroDocumento: string | null;
  estadoIdentidad: EstadoIdentidad;
  ultimaValidacion: ValidacionIdentidad | null;
}

export interface EventoAuditoriaAfiliacion {
  id: number;
  fechaHora: string;
  usuario: string;
  operacion: string;
  entidad: string;
  entidadId: number;
  campo: string | null;
  valorAnterior: string | null;
  valorNuevo: string | null;
  motivo: string | null;
}

export interface Pagina<T> {
  total: number;
  page: number;
  limit: number;
  items: T[];
}

export interface ResultadoDerechos {
  encontrado: boolean;
  paciente: Paciente | null;
  derechos: Derechos;
  /** El documento coincide con varias personas: hace falta el complemento para desempatar. */
  requiereComplemento?: boolean;
  coincidencias?: Pick<Paciente, 'id' | 'tipoDocumento' | 'numeroDocumento' | 'complemento' | 'nombreCompleto'>[];
}

/** La entidad empleadora del titular. */
export interface Empresa {
  mpr_id: number;
  mpr_razon_social: string;
  mpr_nit: string;
  mpr_numero_patronal?: string | null;
  mpr_celular_oficial?: string | null;
  mpr_correo_oficial?: string | null;
  mpr_empleado_contacto?: string | null;
  mpr_regional_patronal?: string | null;
  mpr_tipo_empleador: string;
  mpr_direccion: string;
  mpr_numero_direccion?: string | null;
  mpr_zona?: string | null;
  mpr_telefono: string;
  mpr_sector: string;
  mpr_codigo_caeb?: string | null;
  mpr_fecha_afiliacion: string;
  /** alta | baja | baja_temporal */
  mpr_estado: string;
  /** Resolución de la ASUSS que autoriza a la empresa. Opcional. */
  mpr_nro_resolucion_asuss?: string | null;
  /** Emisión de la licencia de funcionamiento (AAAA-MM-DD). Obligatoria al
   *  registrar; null en el padrón anterior a la regla. */
  mpr_fecha_emision_licencia?: string | null;
  /** Sólo en personas jurídicas; null si el empleador es INDEPENDIENTE.
   *  Ver `core/utils/empresa.util.ts`. */
  mpr_representante_legal?: string | null;
  /** Contacto del representante legal; null si el empleador es INDEPENDIENTE. */
  mpr_telefono_representante?: string | null;
  mpr_correo_representante?: string | null;
  /** Fecha de constitución de la empresa (AAAA-MM-DD). Opcional. */
  mpr_fecha_constitucion?: string | null;
  /** Nro. de matrícula SEPREC (Registro de Comercio). Opcional. */
  mpr_seprec?: string | null;
}

/** Un renglón de la planilla: un tipo de asegurado con sus cantidades y montos. */
export interface DetallePlanillaCotizacion {
  dpc_id?: number;
  dpc_planilla_id?: number;
  /** Mismas condiciones que la afiliación: TRABAJADOR, RENTISTA, OTROS. */
  dpc_tipo_asegurado: string;
  dpc_cantidad_titulares: number;
  dpc_cantidad_beneficiarios: number;
  dpc_monto_titulares: number;
  dpc_monto_beneficiarios: number;
  /** Calculado por el servidor: titulares + beneficiarios de este renglón. */
  dpc_monto_total?: number;
}

/**
 * Planilla de cotizaciones que una empresa declara por un mes devengado.
 * Los totales los calcula el servidor sumando el detalle; no se envían.
 */
export interface PlanillaCotizacion {
  plc_id: number;
  plc_empresa_id: number;
  plc_periodo_gestion: number;
  plc_periodo_mes: number;
  plc_fecha_registro: string;
  plc_numero_empleados: number;
  detalles: DetallePlanillaCotizacion[];
  plc_total_titulares?: number;
  plc_total_beneficiarios?: number;
  plc_total_general?: number;
  plc_total_titulares_declarados?: number;
  plc_total_beneficiarios_declarados?: number;
  plc_total_asegurados?: number;
}

/** Documento presentado en un trámite de baja. */
export interface DocumentoBaja {
  dcr_id?: number;
  dcr_tipo_documento: string;
  dcr_numero_documento?: string | null;
  dcr_fecha_emision?: string | null;
  dcr_entidad_emisora?: string | null;
  dcr_estado_validacion?: string;
}

/** Cómo quedó el plazo de 30 días que tiene la empresa para reportar. */
export interface PlazoBaja {
  diasTranscurridos: number;
  plazoDias: number;
  fueraDePlazo: boolean;
  diasDeAtraso: number;
}

export interface Baja {
  baj_id: number;
  baj_persona_id: number;
  persona: { id: number; nombreCompleto: string; numeroDocumento: string | null; matricula: string | null } | null;
  baj_tipo: 'TITULAR' | 'BENEFICIARIO';
  baj_causal: string;
  causalEtiqueta: string;
  baj_causal_detalle: string | null;
  baj_fecha_hecho_generador: string;
  baj_fecha_presentacion: string;
  empresa: { id: number; razonSocial: string; nit: string } | null;
  baj_meses_cotizados: number | null;
  baj_cesantia_hasta: string | null;
  enCesantia: boolean;
  baj_baja_origen_id: number | null;
  baj_estado: string;
  baj_observacion: string | null;
  plazo: PlazoBaja;
  documentos: DocumentoBaja[];
  documentosEsperados: string[];
  documentosFaltantes: string[];
  beneficiariosArrastrados: number;
}

/** Causal de baja tal como la describe el servidor. */
export interface CausalBaja {
  valor: string;
  etiqueta: string;
  tipo: 'TITULAR' | 'BENEFICIARIO';
  documentos: string[];
  obligatorios: string[];
  exigeDetalle: boolean;
}

export interface CatalogoBajas {
  tipos: string[];
  causales: CausalBaja[];
  plazoReporteDias: number;
  mesesCesantia: number;
  mesesCotizadosMinimos: number;
  edadLimiteHijo: number;
  edadLimiteHijoConEstudios: number;
}

/** Hijo beneficiario que venció o está por vencer por límite de edad. */
export interface VencimientoEdad {
  rlf_id: number;
  beneficiarioPersonaId: number;
  beneficiario: string;
  numeroDocumento: string | null;
  matricula: string | null;
  fechaNacimiento: string;
  titularPersonaId: number;
  titular: string;
  prorrogaEstudiosHasta: string | null;
  vencido: boolean;
  porVencer: boolean;
  fechaLimite: string;
  diasParaVencer: number;
  prorrogaVigente: boolean;
}

export interface Vencimientos {
  vencidos: VencimientoEdad[];
  porVencer: VencimientoEdad[];
}

export interface TotalesPadron {
  titularesValidos: number;
  beneficiariosValidados: number;
  titularesObservados: number;
  beneficiarioObservado: number;
  recienNacidos: number;
}

export interface ReportePadron {
  fechaCorte: string;
  nacional: TotalesPadron;
  detalle: (TotalesPadron & { departamento: string; regional: string })[];
}
