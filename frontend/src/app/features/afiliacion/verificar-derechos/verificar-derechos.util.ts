import { PacienteBeneficiario, ResultadoDerechos } from '../../../core/models/persona.model';

/** Menos letras que esto devolverían medio padrón. */
export const MINIMO_BUSQUEDA = 3;

/** Matrícula del asegurado: `AA-MMDD-XYZ` o `AAAA-MMDD-XYZ`, completa o por su prefijo. */
const MATRICULA = /^(?:\d{2}|\d{4})-\d{4}(?:-[A-ZÑ]*)?$/i;

/**
 * El documento se consulta exacto y sin limitarse a la sede, igual que antes; la
 * matrícula y el nombre van por la búsqueda general del padrón.
 */
export function pareceDocumento(termino: string): boolean {
  const limpio = termino.trim();
  return /\d/.test(limpio) && !MATRICULA.test(limpio) && !/[a-zñáéíóú]{2,}\s+[a-zñáéíóú]{2,}/i.test(limpio);
}

/**
 * Si el beneficiario está cubierto por ESTE vínculo. Uno cerrado sólo cubre
 * durante la cesantía heredada del titular, y no cuenta cuando la cobertura
 * viene de una afiliación propia posterior.
 */
export function beneficiarioConDerecho(b: PacienteBeneficiario): boolean {
  if (b.vencidoPorEdad) return false;
  const cerrado = !!b.fechaExtincion || ['TERMINADA', 'BAJA'].includes(b.estadoRelacion);
  if (cerrado) return b.rol !== 'TITULAR' && !!b.derechos.vigente && !!b.derechos.enCesantia;
  return !!b.derechos.vigente;
}

/** Título del veredicto. Una baja se distingue de quien nunca tuvo cobertura. */
export function tituloVeredicto(resultado: ResultadoDerechos): string {
  if (resultado.derechos.vigente) return 'TIENE DERECHO';
  return resultado.paciente?.afiliacionActual?.fechaBaja ? 'DADO DE BAJA' : 'SIN DERECHO';
}
