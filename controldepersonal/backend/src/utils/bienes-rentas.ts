/**
 * Cálculo de vigencia de Declaración Jurada de Bienes y Rentas (CGE):
 * - Personal de Salud / Médicos / Doctores: vigencia de 10 años a partir de que RR.HH. registra/sube la presentación.
 * - Resto del personal: vigencia anual (1 año).
 * - Advertencia automática cuando faltan <= 180 días (6 meses) para el vencimiento, o alerta roja si ya venció.
 */
export interface BienesRentasResumen {
  esSalud: boolean;
  vigenciaAnios: number;
  registrado: boolean;
  fechaPresentacion: string | null;
  fechaVencimiento: string | null;
  diasRestantes: number | null;
  nroDeclaracion: string | null;
  rutaArchivo: string | null;
  estadoAlerta: 'pendiente' | 'vigente' | 'por_vencer' | 'vencida';
  mensaje: string;
}

export function esPersonalSalud(emp: { tipoPersonal?: string | null; cargo?: string | null }): boolean {
  if ((emp.tipoPersonal || '').trim().toLowerCase() === 'salud') return true;
  const cargo = (emp.cargo || '').toLowerCase();
  return /m[eé]dic|doctor|dra\.|dr\.|enfermer|odont|bioqu[ií]m|farmac|cirujan|pediatr|ginec|anestes|salud/.test(cargo);
}

export function calcularBienesRentasResumen(
  emp: { tipoPersonal?: string | null; cargo?: string | null },
  registros: Array<{
    fechaPresentacion: Date | null;
    nroDeclaracion?: string | null;
    rutaArchivo?: string | null;
    estado?: string | null;
    anio?: number;
  }> = [],
  documentosFile: Array<{
    nombreArchivo?: string | null;
    rutaArchivo?: string | null;
    creadoEn?: Date | null;
    requisito?: { nombre?: string | null } | null;
  }> = []
): BienesRentasResumen {
  const esSalud = esPersonalSalud(emp);
  const vigenciaAnios = esSalud ? 10 : 1;

  // Buscar también el PDF subido directamente en el File ("Declaración Jurada de Bienes y Rentas")
  const docsBienesFile = documentosFile
    .filter((d) => (d.requisito?.nombre || '').toLowerCase().includes('bienes y rentas') && d.rutaArchivo)
    .sort((a, b) => new Date(b.creadoEn || 0).getTime() - new Date(a.creadoEn || 0).getTime());
  const ultimoDocFile = docsBienesFile[0] || null;

  // Buscar la última declaración registrada en bienes_rentas_cumpleanos (con fecha de presentación)
  const conFecha = registros
    .filter((r) => r.fechaPresentacion)
    .sort((a, b) => new Date(b.fechaPresentacion!).getTime() - new Date(a.fechaPresentacion!).getTime());

  const ultima = conFecha[0] || null;

  // Tomar la fecha más reciente entre la tabla bienes_rentas y el documento subido en el File
  const fechaEfectiva = ultima?.fechaPresentacion
    ? new Date(ultima.fechaPresentacion)
    : ultimoDocFile?.creadoEn
      ? new Date(ultimoDocFile.creadoEn)
      : null;

  const rutaArchivo = ultimoDocFile?.rutaArchivo || ultima?.rutaArchivo || null;

  if (!fechaEfectiva) {
    return {
      esSalud,
      vigenciaAnios,
      registrado: false,
      fechaPresentacion: null,
      fechaVencimiento: null,
      diasRestantes: null,
      nroDeclaracion: null,
      rutaArchivo,
      estadoAlerta: 'pendiente',
      mensaje: esSalud
        ? 'Pendiente: al subir la Declaración Jurada en su File o asignar fecha, se calculará automáticamente su vigencia de 10 años.'
        : 'Pendiente: al subir la Declaración Jurada en su File aparecerá aquí automáticamente.',
    };
  }

  const fp = fechaEfectiva;
  const fv = new Date(Date.UTC(fp.getUTCFullYear() + vigenciaAnios, fp.getUTCMonth(), fp.getUTCDate()));

  const hoy = new Date();
  const hoyUtc = Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate());
  const diasRestantes = Math.ceil((fv.getTime() - hoyUtc) / (1000 * 60 * 60 * 24));

  let estadoAlerta: 'vigente' | 'por_vencer' | 'vencida' = 'vigente';
  let mensaje = `Vigente por ${vigenciaAnios} año(s) hasta ${fv.toISOString().slice(0, 10)}.`;

  if (diasRestantes < 0) {
    estadoAlerta = 'vencida';
    mensaje = `¡Declaración Jurada vencida hace ${Math.abs(diasRestantes)} día(s)! Debe renovar ante la CGE.`;
  } else if (diasRestantes <= 180) {
    estadoAlerta = 'por_vencer';
    mensaje = `¡Por vencer en ${diasRestantes} día(s)! Próximo a cumplirse los ${vigenciaAnios} año(s) de vigencia.`;
  }

  return {
    esSalud,
    vigenciaAnios,
    registrado: true,
    fechaPresentacion: fp.toISOString().slice(0, 10),
    fechaVencimiento: fv.toISOString().slice(0, 10),
    diasRestantes,
    nroDeclaracion: ultima?.nroDeclaracion || null,
    rutaArchivo,
    estadoAlerta,
    mensaje,
  };
}
