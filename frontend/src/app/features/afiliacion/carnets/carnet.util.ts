import qrcode from 'qrcode-generator';
import { Afiliacion, Paciente } from '../../../core/models/persona.model';
import { nombreSinTildes } from '../../../core/utils/nombres-persona.util';
import { ETIQUETA_PARENTESCO } from '../estados-afiliacion';
import {
  CampoQr, QR_CAMPOS, QR_CONTENIDO, QR_CORRECCION, REGIONAL_POR_DEFECTO, VIGENCIA_ANIOS,
} from './carnet.config';

/**
 * Datos del carnet de afiliado (86 × 54 mm, frente y reverso).
 *
 * Todo lo de este archivo es puro —sin Angular ni DOM—: arma QUÉ se imprime.
 * El dibujo del PDF está en `carnet-pdf.ts`.
 */

export interface DatosCarnet {
  fechaBaja?: string | null;
  fechaCesantia?: string | null;
  numeroEmision?: string | null;
  firmaRegional?: { jefeMedico: string; firmaDataUrl: string } | null;
  tipo: 'asegurado' | 'beneficiario';
  /** "TITULAR" o el parentesco ("HIJO/A", "CÓNYUGE"…). */
  rotulo: string;
  nombreCompleto: string;
  apellidos?: string;
  nombres?: string;
  matricula: string | null;
  documento: string | null;
  regional: string;
  grupoSanguineo: string | null;
  empresa: string | null;
  numeroPatronal: string | null;
  direccion: string | null;
  correo?: string | null;
  /** Teléfono que el operador puede confirmar para este carnet. */
  telefonoReferencia: string | null;
  /** Solo en el carnet de beneficiario. */
  titularNombre: string | null;
  titularApellidos?: string | null;
  titularNombres?: string | null;
  titularMatricula: string | null;
  emitido: string;
  valido: string;
  /** Lo que codifica el QR; null si la persona no tiene matrícula ni documento. */
  qrTexto: string | null;
  /** Lo que se rotula bajo el QR: lo mismo que un humano usaría para buscar a la persona. */
  qrEtiqueta: string | null;
  /** Foto como data URL (JPEG o PNG); null deja en blanco el marco del fondo. */
  fotoDataUrl: string | null;
}

/** Datos que no vienen de la persona y se resuelven aparte (rastro legado, foto). */
export interface ComplementosCarnet {
  telefonoEmergencia?: string | null;
  fotoDataUrl?: string | null;
}

// ── Datos ────────────────────────────────────────────────────────────

const pad = (n: number, largo = 2): string => String(n).padStart(largo, '0');

/** `2026 / 09 / 30`, como lo imprimía el carnet del sistema anterior. */
export function fechaCarnet(fecha: Date): string {
  return `${pad(fecha.getFullYear(), 4)} / ${pad(fecha.getMonth() + 1)} / ${pad(fecha.getDate())}`;
}

/** Suma años sin desbordar: el 29/02 cae el 28/02 si el año destino no es bisiesto. */
export function sumarAnios(fecha: Date, anios: number): Date {
  const d = new Date(fecha.getFullYear() + anios, fecha.getMonth(), 1);
  const ultimoDia = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(fecha.getDate(), ultimoDia));
  return d;
}

/** `3626966-1A LP`: número, complemento si lo hay, y lugar de expedición. */
export function formatearDocumento(p: Pick<Paciente, 'numeroDocumento' | 'complemento' | 'lugarExpedicion'>): string | null {
  if (!p.numeroDocumento) return null;
  const numero = p.complemento ? `${p.numeroDocumento}-${p.complemento}` : p.numeroDocumento;
  return p.lugarExpedicion ? `${numero} ${p.lugarExpedicion}` : numero;
}

/** "Nombres Primer Segundo": el orden en que se lee un nombre en un carnet. */
export function nombreParaCarnet(p: Pick<Paciente, 'nombres' | 'primerApellido' | 'segundoApellido'>): string {
  const nombre = [p.nombres, p.primerApellido, p.segundoApellido].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  return nombreSinTildes(nombre);
}

/** Identificador corto de la persona: la matrícula, o el documento si aún no tiene. */
export function identificador(p: Pick<Paciente, 'matricula' | 'numeroDocumento' | 'complemento'>): string | null {
  if (p.matricula) return p.matricula;
  if (p.numeroDocumento) return p.complemento ? `${p.numeroDocumento}-${p.complemento}` : p.numeroDocumento;
  return null;
}

/**
 * Contenido del QR según `QR_CONTENIDO`. En modo 'completo' va una línea por cada campo de
 * `QR_CAMPOS` (como el sistema anterior); las líneas sin dato se omiten en vez de imprimir "null".
 */
export function contenidoQr(
  d: Omit<DatosCarnet, 'qrTexto' | 'qrEtiqueta'>,
  modo = QR_CONTENIDO, campos: ReadonlyArray<CampoQr> = QR_CAMPOS,
): string | null {
  if (!(d.matricula ?? d.documento)) return null;
  if (modo === 'matricula') return d.matricula ?? d.documento;

  const lineas: Record<CampoQr, [string, string | null]> = {
    nombre: ['Nombre', d.nombreCompleto],
    matricula: ['Matrícula', d.matricula],
    documento: ['C.I.', d.documento],
    regional: ['Regional', d.regional],
    empresa: ['Empresa', d.empresa],
    sangre: ['T. de sangre', d.grupoSanguineo],
    direccion: ['Dirección', d.direccion],
    telefono: ['Tel. de referencia', d.telefonoReferencia],
  };
  return campos.map(c => lineas[c]).filter(([, v]) => !!v).map(([k, v]) => `${k}: ${v}`).join('\n');
}

export function telefonoReferenciaValido(valor: string): boolean {
  const digitos = valor.replace(/\D/g, '').length;
  return valor.length <= 30 && /^\+?[\d ().-]+$/.test(valor) && digitos >= 5 && digitos <= 20;
}

function armar(
  base: Pick<DatosCarnet, 'tipo' | 'rotulo' | 'titularNombre' | 'titularMatricula'>
    & Partial<Pick<DatosCarnet, 'titularApellidos' | 'titularNombres'>>,
  p: Paciente, afiliacion: Afiliacion | null, empleador: string | null, hoy: Date, c: ComplementosCarnet,
): DatosCarnet {
  const sinQr = {
    ...base,
    fechaBaja: p.fechaBajaCarnet?.slice(0,10).split('-').reverse().join('/') ?? null,
    fechaCesantia: p.fechaCesantiaCarnet?.slice(0,10).split('-').reverse().join('/') ?? null,
    nombreCompleto: nombreParaCarnet(p),
    apellidos: nombreSinTildes([p.primerApellido, p.segundoApellido].filter(Boolean).join(' ')),
    nombres: nombreSinTildes(p.nombres),
    matricula: p.matricula ?? null,
    documento: formatearDocumento(p),
    regional: afiliacion?.regional?.trim() || p.regional?.trim() || REGIONAL_POR_DEFECTO,
    grupoSanguineo: p.grupoSanguineo ?? null,
    empresa: empleador,
    numeroPatronal: afiliacion?.numeroPatronal ?? afiliacion?.empleador?.numeroPatronal ?? null,
    direccion: [p.direccion?.trim(), p.numeroDireccion?.trim() ? `N.º ${p.numeroDireccion.trim()}` : null]
      .filter(Boolean).join(' · ') || null,
    ...(p.correoContacto?.trim() ? { correo: p.correoContacto.trim() } : {}),
    telefonoReferencia: [c.telefonoEmergencia, p.telefonoMovil, p.telefono]
      .map(valor => valor?.trim() || '')
      .find(telefonoReferenciaValido) ?? null,
    emitido: fechaCarnet(hoy),
    valido: fechaCarnet(sumarAnios(hoy, VIGENCIA_ANIOS)),
    fotoDataUrl: c.fotoDataUrl ?? null,
  };
  return { ...sinQr, qrTexto: contenidoQr(sinQr), qrEtiqueta: identificador(p) };
}

export function datosCarnetTitular(
  p: Paciente, afiliacion: Afiliacion | null, hoy = new Date(), complementos: ComplementosCarnet = {},
): DatosCarnet {
  const empleador = p.empleador?.razonSocial ?? afiliacion?.empleador?.razonSocial ?? null;
  return armar({
    tipo: 'asegurado', rotulo: 'TITULAR', titularNombre: null, titularMatricula: p.matricula ?? null,
    titularApellidos: nombreSinTildes([p.primerApellido, p.segundoApellido].filter(Boolean).join(' ')),
    titularNombres: nombreSinTildes(p.nombres),
  },
    p, afiliacion, empleador, hoy, complementos);
}

/** El beneficiario no tiene empleador ni número patronal propios: son los del titular. */
export function datosCarnetBeneficiario(
  b: Paciente, titular: Paciente, afiliacionTitular: Afiliacion | null, hoy = new Date(), complementos: ComplementosCarnet = {},
): DatosCarnet {
  const parentesco = b.parentesco ? (ETIQUETA_PARENTESCO[b.parentesco] ?? b.parentesco) : 'Beneficiario';
  const empleador = titular.empleador?.razonSocial ?? afiliacionTitular?.empleador?.razonSocial ?? null;
  return armar(
    {
      tipo: 'beneficiario', rotulo: parentesco.toUpperCase(), titularNombre: nombreParaCarnet(titular),
      titularMatricula: titular.matricula ?? null,
      titularApellidos: nombreSinTildes([titular.primerApellido, titular.segundoApellido].filter(Boolean).join(' ')),
      titularNombres: nombreSinTildes(titular.nombres),
    },
    b, afiliacionTitular, empleador, hoy, complementos,
  );
}

// ── QR ───────────────────────────────────────────────────────────────

/**
 * Matriz de módulos del QR (true = oscuro). El tamaño de versión lo elige la
 * librería según el contenido. El texto se codifica en UTF-8 para que las tildes
 * de "Matrícula" o "Dirección" lleguen bien al lector.
 */
export function matrizQr(texto: string, correccion: 'L' | 'M' = QR_CORRECCION): boolean[][] {
  // La librería codifica en ISO-8859-1 por defecto y es un ajuste GLOBAL: se pone UTF-8 solo durante
  // esta llamada (síncrona) y se restaura, para no alterar los otros QR de la aplicación.
  const anterior = qrcode.stringToBytes;
  // qrcode-generator 2.x no siempre registra el alias UTF-8 en stringToBytesFuncs.
  // TextEncoder codifica correctamente tildes y otros caracteres Unicode en todos los navegadores modernos.
  qrcode.stringToBytes = (valor: string) => Array.from(new TextEncoder().encode(valor));
  try {
    const qr = qrcode(0, correccion);
    qr.addData(texto, 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    return Array.from({ length: n }, (_, f) => Array.from({ length: n }, (_, c) => qr.isDark(f, c)));
  } finally {
    qrcode.stringToBytes = anterior;
  }
}

/** Tramos horizontales contiguos de módulos oscuros: menos rectángulos y sin costuras entre vecinos. */
export function tramosQr(matriz: boolean[][]): { fila: number; col: number; largo: number }[] {
  const tramos: { fila: number; col: number; largo: number }[] = [];
  matriz.forEach((fila, f) => {
    let inicio = -1;
    fila.forEach((oscuro, c) => {
      if (oscuro && inicio < 0) inicio = c;
      if ((!oscuro || c === fila.length - 1) && inicio >= 0) {
        tramos.push({ fila: f, col: inicio, largo: (oscuro ? c + 1 : c) - inicio });
        inicio = -1;
      }
    });
  });
  return tramos;
}

