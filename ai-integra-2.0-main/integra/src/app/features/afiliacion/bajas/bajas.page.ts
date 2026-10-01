import { Component, OnInit } from '@angular/core';
import {
  Baja, CatalogoBajas, CausalBaja, Paciente, VencimientoEdad, Vencimientos,
} from '../../../core/models/persona.model';
import { PadronService } from '../../../core/services/padron.service';
import { ToastService } from '../../../shared/services/toast.service';

type Vista = 'listado' | 'nueva' | 'detalle' | 'vencimientos';

/**
 * Bajas: la desvinculación de un titular o la exclusión de un beneficiario.
 *
 * La pantalla tiene tres caras: el registro del trámite con sus requisitos, el
 * historial de lo tramitado, y la bandeja de hijos que superaron el límite de
 * edad — que lista, pero no da de baja a nadie sola.
 */
@Component({
  standalone: false,
  selector: 'app-bajas',
  templateUrl: './bajas.page.html',
  styleUrls: ['./bajas.page.scss'],
})
export class BajasPage implements OnInit {
  vista: Vista = 'listado';
  cargando = false;
  guardando = false;

  catalogo: CatalogoBajas | null = null;
  bajas: Baja[] = [];
  seleccionada: Baja | null = null;
  vencimientos: Vencimientos = { vencidos: [], porVencer: [] };

  filtroEstado = '';
  filtroTipo = '';
  termino = '';

  // ── Formulario de alta ──────────────────────────────────────────────
  persona: Paciente | null = null;
  resultados: Paciente[] = [];
  buscando = false;
  terminoPersona = '';

  causal = '';
  causalDetalle = '';
  fechaHechoGenerador = this.hoy();
  fechaPresentacion = this.hoy();
  mesesCotizados: number | null = null;
  observacion = '';
  /** Tipos de documento marcados como presentados, con su número si lo tiene. */
  presentados: Record<string, { marcado: boolean; numero: string }> = {};

  constructor(private padron: PadronService, private toast: ToastService) {}

  ngOnInit(): void {
    this.padron.catalogoBajas().subscribe({
      next: c => { this.catalogo = c; },
      error: () => this.toast.error('No se pudo cargar el catálogo de bajas'),
    });
    this.cargar();
  }

  hoy(): string {
    return new Date().toISOString().slice(0, 10);
  }

  // ── Listado ─────────────────────────────────────────────────────────

  cargar(): void {
    this.cargando = true;
    this.padron.listarBajas({
      estado: this.filtroEstado, tipo: this.filtroTipo, q: this.termino,
    }).subscribe({
      next: lista => { this.bajas = lista; this.cargando = false; },
      error: () => { this.cargando = false; this.toast.error('No se pudieron cargar las bajas'); },
    });
  }

  filtrar(evento: Event): void {
    this.termino = (evento.target as HTMLIonSearchbarElement).value ?? '';
    this.cargar();
  }

  verDetalle(b: Baja): void {
    this.seleccionada = b;
    this.vista = 'detalle';
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionada = null;
  }

  // ── Bandeja de vencimientos ─────────────────────────────────────────

  verVencimientos(): void {
    this.vista = 'vencimientos';
    this.cargando = true;
    this.padron.vencimientosPorEdad().subscribe({
      next: v => { this.vencimientos = v; this.cargando = false; },
      error: () => { this.cargando = false; this.toast.error('No se pudieron cargar los vencimientos'); },
    });
  }

  /** Desde la bandeja se pasa al formulario con la causal ya elegida. */
  darDeBajaPorEdad(v: VencimientoEdad): void {
    this.nuevaBaja();
    this.persona = {
      id: v.beneficiarioPersonaId, nombreCompleto: v.beneficiario,
      numeroDocumento: v.numeroDocumento,
    } as Paciente;
    this.causal = 'LIMITE_EDAD';
    this.fechaHechoGenerador = v.fechaLimite;
    this.observacion = `Cumplió el límite de edad el ${v.fechaLimite}`;
    this.alCambiarCausal();
  }

  prorrogar(v: VencimientoEdad): void {
    const hasta = prompt(
      `Certificado de estudios de ${v.beneficiario}.\n`
      + `¿Hasta qué fecha se extiende el beneficio? (AAAA-MM-DD)`,
      this.hoy(),
    );
    if (!hasta) return;
    this.padron.prorrogarPorEstudios(v.rlf_id, hasta).subscribe({
      next: () => { this.toast.exito('Prórroga registrada'); this.verVencimientos(); },
      error: err => this.toast.error(this.mensaje(err)),
    });
  }

  // ── Alta ────────────────────────────────────────────────────────────

  nuevaBaja(): void {
    this.vista = 'nueva';
    this.persona = null;
    this.resultados = [];
    this.terminoPersona = '';
    this.causal = '';
    this.causalDetalle = '';
    this.fechaHechoGenerador = this.hoy();
    this.fechaPresentacion = this.hoy();
    this.mesesCotizados = null;
    this.observacion = '';
    this.presentados = {};
  }

  buscarPersona(evento: Event): void {
    const t = (evento.target as HTMLIonSearchbarElement).value ?? '';
    this.terminoPersona = t;
    if (t.trim().length < 3) { this.resultados = []; return; }
    this.buscando = true;
    this.padron.buscar(t).subscribe({
      next: r => { this.resultados = r; this.buscando = false; },
      error: () => { this.buscando = false; },
    });
  }

  elegirPersona(p: Paciente): void {
    this.persona = p;
    this.resultados = [];
    this.terminoPersona = '';
  }

  get causalElegida(): CausalBaja | null {
    return this.catalogo?.causales.find(c => c.valor === this.causal) ?? null;
  }

  /** Cambiar de causal cambia los documentos que se piden: se reinicia la lista. */
  alCambiarCausal(): void {
    this.presentados = {};
    (this.causalElegida?.documentos ?? []).forEach(tipo => {
      this.presentados[tipo] = { marcado: false, numero: '' };
    });
    if (!this.causalElegida?.exigeDetalle) this.causalDetalle = '';
  }

  esObligatorio(tipo: string): boolean {
    return (this.causalElegida?.obligatorios ?? []).includes(tipo);
  }

  /** Obligatorios que todavía no se marcaron; el servidor los vuelve a comprobar. */
  get faltantes(): string[] {
    return (this.causalElegida?.obligatorios ?? [])
      .filter(t => !this.presentados[t]?.marcado);
  }

  get esDeTitular(): boolean {
    return this.causalElegida?.tipo === 'TITULAR';
  }

  /** Si los meses declarados alcanzan, se anuncia la cesantía antes de guardar. */
  get habraCesantia(): boolean {
    if (!this.esDeTitular || !this.catalogo || this.mesesCotizados === null) return false;
    return Number(this.mesesCotizados) >= this.catalogo.mesesCotizadosMinimos;
  }

  get diasDesdeElHecho(): number {
    const ms = new Date(this.fechaPresentacion).getTime() - new Date(this.fechaHechoGenerador).getTime();
    return Math.round(ms / 86400000);
  }

  get fueraDePlazo(): boolean {
    return !!this.catalogo && this.esDeTitular && this.diasDesdeElHecho > this.catalogo.plazoReporteDias;
  }

  get formValido(): boolean {
    return !!this.persona && !!this.causal && !!this.fechaHechoGenerador
      && !this.faltantes.length
      && (!this.causalElegida?.exigeDetalle || !!this.causalDetalle.trim());
  }

  registrar(): void {
    if (!this.formValido) {
      this.toast.advertencia('Faltan datos o documentos obligatorios');
      return;
    }
    this.guardando = true;
    this.padron.crearBaja({
      personaId: this.persona!.id,
      causal: this.causal,
      causalDetalle: this.causalDetalle || null,
      fechaHechoGenerador: this.fechaHechoGenerador,
      fechaPresentacion: this.fechaPresentacion,
      mesesCotizados: this.mesesCotizados,
      observacion: this.observacion || null,
      documentos: Object.entries(this.presentados)
        .filter(([, v]) => v.marcado)
        .map(([tipoDocumento, v]) => ({ tipoDocumento, numeroDocumento: v.numero || null })),
    }).subscribe({
      next: baja => {
        this.guardando = false;
        this.toast.exito(baja.beneficiariosArrastrados
          ? `Baja registrada; ${baja.beneficiariosArrastrados} beneficiario(s) dados de baja con ella`
          : 'Baja registrada');
        this.seleccionada = baja;
        this.vista = 'detalle';
        this.cargar();
      },
      error: err => { this.guardando = false; this.toast.error(this.mensaje(err)); },
    });
  }

  anular(b: Baja): void {
    const motivo = prompt('¿Por qué se anula esta baja? Se reabre la afiliación y, si arrastró beneficiarios, también sus vínculos.');
    if (!motivo?.trim()) return;
    this.padron.anularBaja(b.baj_id, motivo).subscribe({
      next: actualizada => {
        this.toast.exito('Baja anulada');
        this.seleccionada = actualizada;
        this.cargar();
      },
      error: err => this.toast.error(this.mensaje(err)),
    });
  }

  /** `AVC_04` no se le muestra a nadie tal cual. */
  etiquetaDocumento(tipo: string): string {
    const especiales: Record<string, string> = {
      AVC_04: 'Formulario AVC-04', CI_TITULAR: 'Cédula de identidad',
      CARNET_ASEGURADO: 'Carnet de asegurado', ULTIMA_BOLETA_PAGO: 'Última boleta de pago',
      CARTA_RENUNCIA: 'Carta de renuncia aceptada', MEMORANDUM_DESPIDO: 'Memorándum de despido',
      FINIQUITO: 'Finiquito visado', CERTIFICADO_DEFUNCION: 'Certificado de defunción',
      SENTENCIA_DIVORCIO: 'Sentencia de divorcio', CERTIFICADO_ESTUDIOS: 'Certificado de estudios',
    };
    return especiales[tipo] ?? tipo.replace(/_/g, ' ').toLowerCase();
  }

  private mensaje(err: unknown): string {
    return (err as { error?: { error?: { message?: string } } })?.error?.error?.message
      ?? 'No se pudo completar la operación';
  }
}
