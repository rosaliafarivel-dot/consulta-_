import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subject, Subscription, of } from 'rxjs';
import { catchError, debounceTime, map, switchMap, tap } from 'rxjs/operators';
import { AlertController, ToastController } from '@ionic/angular';
import { PadronService } from '../../../core/services/padron.service';
import { Paciente, Parentesco, RelacionFamiliar } from '../../../core/models/persona.model';
import {
  ETIQUETA_DOCUMENTO, ETIQUETA_PARENTESCO, ETIQUETA_RELACION, ICONO_PARENTESCO,
  PARENTESCOS, TIPOS_DOCUMENTO, TONO_RELACION,
} from '../estados-afiliacion';
import { TonoEstado } from '../../../shared/components/status-chip/status-chip.component';

/**
 * Relaciones familiares titular ↔ beneficiario.
 *
 * Sustituye a la pantalla de "beneficiarios", que duplicaba los datos de la
 * persona. Ahora el beneficiario es una Persona del padrón y esta pantalla sólo
 * administra el VÍNCULO: parentesco, vigencia, documento que lo acredita y
 * estado. Terminar un vínculo lo cierra con fecha; nunca lo borra.
 */
@Component({
  standalone: false,
  selector: 'app-relaciones',
  templateUrl: './relaciones.page.html',
  styleUrls: ['./relaciones.page.scss']
})
export class RelacionesPage implements OnInit, OnDestroy {
  readonly parentescos = PARENTESCOS;
  readonly tiposDocumento = TIPOS_DOCUMENTO;

  relaciones: RelacionFamiliar[] = [];
  pagina = 1;
  readonly porPagina = 50;
  totalRelaciones = 0;
  totalPaginas = 0;
  private relacionesCompletasFallback: RelacionFamiliar[] | null = null;
  cargando = false;
  filtroEstado = '';
  readonly estados = [
    { valor: '', etiqueta: 'Todos' },
    { valor: 'VALIDADA', etiqueta: 'Acreditados' },
    { valor: 'PENDIENTE', etiqueta: 'Sin acreditar' },
    { valor: 'OBSERVADA', etiqueta: 'Observados' },
    { valor: 'TERMINADA', etiqueta: 'Terminados' },
  ];

  // Alta
  mostrandoAlta = false;
  docTitular = '';
  docBeneficiario = '';
  tipoDocumentoBeneficiario = 'CI';
  titular: Paciente | null = null;
  beneficiario: Paciente | null = null;

  // Lista de titulares con filtro en vivo
  titulares: Paciente[] = [];
  listaTitularesAbierta = false;
  cargandoTitulares = false;
  private readonly terminoTitular$ = new Subject<string>();
  private subTitulares?: Subscription;
  private cierreListaTitulares?: ReturnType<typeof setTimeout>;

  // El beneficiario usa el mismo patrón que el titular: cinco resultados al
  // abrir y búsqueda gradual por nombre o por CUALQUIER tipo de documento.
  beneficiarios: Paciente[] = [];
  listaBeneficiariosAbierta = false;
  cargandoBeneficiarios = false;
  private readonly terminoBeneficiario$ = new Subject<string>();
  private subBeneficiarios?: Subscription;
  private cierreListaBeneficiarios?: ReturnType<typeof setTimeout>;
  parentesco: Parentesco | '' = '';
  discapacidad = false;
  numeroCertificadoDiscapacidad = '';
  resolucionProcedencia = '';
  fechaInicio = new Date().toISOString().slice(0, 10);
  guardando = false;

  constructor(
    private padron: PadronService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController
  ) {}

  ngOnInit(): void {
    // Cada pulsación se espera 250 ms; si llega otra, la petición anterior se
    // descarta (switchMap), así una respuesta lenta nunca pisa a una más nueva.
    this.subTitulares = this.terminoTitular$.pipe(
      debounceTime(250),
      tap(() => (this.cargandoTitulares = true)),
      switchMap(q => this.padron.buscarPacientes({ q: q || undefined, rol: 'TITULAR', paraVinculo: true, limit: 5 }).pipe(
        map(pagina => pagina.items),
        catchError(() => of([] as Paciente[]))
      ))
    ).subscribe(items => {
      this.titulares = items;
      this.cargandoTitulares = false;
    });

    this.subBeneficiarios = this.terminoBeneficiario$.pipe(
      debounceTime(250),
      tap(() => (this.cargandoBeneficiarios = true)),
      switchMap(q => this.padron.buscarPacientes({ q: q || undefined, limit: 5 }).pipe(
        map(pagina => pagina.items),
        catchError(() => of([] as Paciente[]))
      ))
    ).subscribe(items => {
      this.beneficiarios = items;
      this.cargandoBeneficiarios = false;
    });

    this.cargar();
  }

  ngOnDestroy(): void {
    this.subTitulares?.unsubscribe();
    this.subBeneficiarios?.unsubscribe();
    clearTimeout(this.cierreListaTitulares);
    clearTimeout(this.cierreListaBeneficiarios);
  }

  aplicarEstado(estado: string): void {
    this.filtroEstado = estado;
    this.pagina = 1;
    this.relacionesCompletasFallback = null;
    this.cargar();
  }

  cambiarPagina(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas || pagina === this.pagina) return;
    this.pagina = pagina;
    if (this.relacionesCompletasFallback) {
      this.mostrarPaginaFallback();
      return;
    }
    this.cargar();
  }

  cargar(): void {
    if (this.relacionesCompletasFallback) {
      this.mostrarPaginaFallback();
      return;
    }
    this.cargando = true;
    this.padron.listarRelaciones({ estado: this.filtroEstado || undefined, pagina: this.pagina, porPagina: this.porPagina }).subscribe({
      next: respuesta => {
        if (Array.isArray(respuesta)) {
          // Compatibilidad con API anterior mientras se actualiza el servidor.
          this.relacionesCompletasFallback = respuesta;
          this.totalRelaciones = respuesta.length;
          this.totalPaginas = Math.ceil(respuesta.length / this.porPagina);
          this.mostrarPaginaFallback();
        } else {
          this.relaciones = respuesta.data;
          this.totalRelaciones = respuesta.paginacion.total;
          this.totalPaginas = respuesta.paginacion.totalPaginas;
          this.pagina = respuesta.paginacion.pagina;
        }
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.avisar('No se pudieron cargar las relaciones');
      }
    });
  }

  private mostrarPaginaFallback(): void {
    const inicio = (this.pagina - 1) * this.porPagina;
    this.relaciones = (this.relacionesCompletasFallback ?? []).slice(inicio, inicio + this.porPagina);
  }

  private recargarLista(): void {
    this.relacionesCompletasFallback = null;
    this.cargar();
  }

  // ── Alta ──────────────────────────────────────────────────────────

  abrirAlta(): void {
    this.mostrandoAlta = true;
    this.docTitular = '';
    this.docBeneficiario = '';
    this.tipoDocumentoBeneficiario = 'CI';
    this.titular = null;
    this.titulares = [];
    this.listaTitularesAbierta = false;
    this.beneficiario = null;
    this.beneficiarios = [];
    this.listaBeneficiariosAbierta = false;
    this.parentesco = '';
    this.discapacidad = false;
    this.numeroCertificadoDiscapacidad = '';
    this.resolucionProcedencia = '';
    this.fechaInicio = new Date().toISOString().slice(0, 10);
  }

  // ── Lista de titulares (filtra mientras se escribe) ───────────────

  /** Al enfocar el campo se muestran los primeros titulares, aunque esté vacío. */
  abrirListaTitulares(): void {
    clearTimeout(this.cierreListaTitulares);
    this.listaTitularesAbierta = true;
    this.terminoTitular$.next(this.docTitular.trim());
  }

  /** Pequeña espera para que el clic en una fila llegue antes de cerrar la lista. */
  cerrarListaTitulares(): void {
    this.cierreListaTitulares = setTimeout(() => (this.listaTitularesAbierta = false), 200);
  }

  alEscribirTitular(evento: Event): void {
    const valor = String((evento as CustomEvent).detail?.value ?? '');
    // Si cambia el texto, el titular ya elegido deja de corresponder.
    if (this.titular && valor.trim() !== (this.titular.numeroDocumento ?? '')) this.titular = null;
    this.listaTitularesAbierta = true;
    this.terminoTitular$.next(valor.trim());
  }

  elegirTitular(p: Paciente): void {
    clearTimeout(this.cierreListaTitulares);
    if (p.rol !== 'TITULAR' || p.derechos.estadoAfiliacion !== 'ACTIVA') {
      this.avisar(`${p.nombreCompleto} fue encontrado, pero no tiene una afiliación vigente como titular.`);
      return;
    }
    this.titular = p;
    this.docTitular = p.numeroDocumento ?? '';
    this.listaTitularesAbierta = false;
  }

  trackPorId(_: number, p: Paciente): number { return p.id; }

  abrirListaBeneficiarios(): void {
    clearTimeout(this.cierreListaBeneficiarios);
    this.listaBeneficiariosAbierta = true;
    this.terminoBeneficiario$.next(this.docBeneficiario.trim());
  }

  cerrarListaBeneficiarios(): void {
    this.cierreListaBeneficiarios = setTimeout(() => (this.listaBeneficiariosAbierta = false), 200);
  }

  alEscribirBeneficiario(evento: Event): void {
    const valor = String((evento as CustomEvent).detail?.value ?? '');
    if (this.beneficiario && valor.trim() !== (this.beneficiario.numeroDocumento ?? '')) this.beneficiario = null;
    this.listaBeneficiariosAbierta = true;
    this.terminoBeneficiario$.next(valor.trim());
  }

  elegirBeneficiario(p: Paciente): void {
    clearTimeout(this.cierreListaBeneficiarios);
    this.beneficiario = p;
    this.docBeneficiario = p.numeroDocumento ?? '';
    this.tipoDocumentoBeneficiario = p.tipoDocumento;
    this.listaBeneficiariosAbierta = false;
  }

  buscarBeneficiario(): void {
    const doc = this.docBeneficiario.trim();
    if (!doc) return;
    this.padron.buscarPorDocumentoTipo(doc, this.tipoDocumentoBeneficiario).subscribe({
      next: p => {
        this.beneficiario = p ?? null;
        if (!p) this.avisar(`No existe una persona con ese ${this.etiquetaTipoDocumento(this.tipoDocumentoBeneficiario).toLowerCase()}. Regístrela primero en el padrón.`);
      },
      error: () => this.avisar('Error al buscar el beneficiario')
    });
  }

  get altaValida(): boolean {
    return !!(this.titular && this.beneficiario && this.parentesco && this.fechaInicio
      && this.titular.id !== this.beneficiario.id);
  }

  guardar(): void {
    if (!this.altaValida || this.guardando) return;
    this.guardando = true;
    this.padron.crearRelacion({
      titularPersonaId: this.titular!.id,
      beneficiarioPersonaId: this.beneficiario!.id,
      parentesco: this.parentesco,
      discapacidad: this.discapacidad,
      numeroCertificadoDiscapacidad: this.numeroCertificadoDiscapacidad,
      resolucionProcedencia: this.resolucionProcedencia,
      fechaInicio: this.fechaInicio
    }).subscribe({
      next: r => {
        this.guardando = false;
        this.mostrandoAlta = false;
        this.avisar(r.estado === 'PENDIENTE'
          ? 'Vínculo creado como PENDIENTE: falta el documento que lo acredita'
          : 'Vínculo registrado');
        this.recargarLista();
      },
      error: err => {
        this.guardando = false;
        this.avisar(err?.error?.error?.message ?? 'No se pudo crear el vínculo');
      }
    });
  }

  // ── Acciones ──────────────────────────────────────────────────────

  async terminar(r: RelacionFamiliar): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Terminar vínculo',
      message: `Se cerrará el vínculo de ${r.beneficiarioNombre} con ${r.titularNombre}. El registro se conserva en el historial.`,
      inputs: [
        { name: 'fechaFin', type: 'date', value: new Date().toISOString().slice(0, 10) },
        { name: 'motivo', type: 'text', placeholder: 'Motivo (obligatorio)' }
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Terminar',
          role: 'destructive',
          handler: (datos: { fechaFin: string; motivo: string }) => {
            if (!datos.motivo?.trim()) {
              this.avisar('El motivo es obligatorio');
              return false;
            }
            this.padron.terminarRelacion(r.id, datos.motivo, datos.fechaFin).subscribe({
              next: () => { this.avisar('Vínculo terminado'); this.recargarLista(); },
              error: err => this.avisar(err?.error?.error?.message ?? 'No se pudo terminar el vínculo')
            });
            return true;
          }
        }
      ]
    });
    await alert.present();
  }

  async observar(r: RelacionFamiliar): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Observar vínculo',
      inputs: [{ name: 'observacion', type: 'text', placeholder: 'Qué falta o qué no coincide' }],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Observar',
          handler: (datos: { observacion: string }) => {
            this.padron.cambiarEstadoRelacion(r.id, {
              estado: 'OBSERVADA',
              observacion: datos.observacion
            }).subscribe({
              next: () => { this.avisar('Vínculo observado'); this.recargarLista(); },
              error: err => this.avisar(err?.error?.error?.message ?? 'No se pudo observar el vínculo')
            });
          }
        }
      ]
    });
    await alert.present();
  }

  async acreditar(r: RelacionFamiliar): Promise<void> {
    const { tipoDocumento, numeroDocumento } = this.respaldoPara(r);
    const alert = await this.alertCtrl.create({
      header: 'Acreditar vínculo',
      message: `Se registrará ${this.etiquetaDocumento(tipoDocumento).toLowerCase()} para acreditar a ${r.beneficiarioNombre}.`,
      inputs: [
        { name: 'numeroDocumento', type: 'text', value: numeroDocumento, placeholder: 'Número del documento (obligatorio)' },
        { name: 'entidadEmisora', type: 'text', placeholder: 'Entidad emisora (opcional)' },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Acreditar',
          handler: (datos: { numeroDocumento: string; entidadEmisora: string }) => {
            if (!datos.numeroDocumento?.trim()) {
              this.avisar('Ingrese el número del documento de respaldo');
              return false;
            }
            this.padron.acreditarRelacion(r.id, {
              tipoDocumento,
              numeroDocumento: datos.numeroDocumento,
              entidadEmisora: datos.entidadEmisora,
            }).subscribe({
              next: () => { this.avisar('Vínculo acreditado correctamente'); this.recargarLista(); },
              error: err => this.avisar(err?.error?.error?.message ?? 'No se pudo acreditar el vínculo')
            });
            return true;
          }
        }
      ]
    });
    await alert.present();
  }

  // ── Presentación ──────────────────────────────────────────────────

  /** Mismo criterio que el padrón: sólo se marca lo que requiere acción. */
  requiereAtencion(r: RelacionFamiliar): boolean {
    return r.estado !== 'VALIDADA';
  }

  etiquetaDocumento(tipo: string): string {
    return ETIQUETA_DOCUMENTO[tipo] ?? tipo.replace(/_/g, ' ').toLowerCase();
  }

  etiquetaTipoDocumento(tipo: string): string {
    return this.tiposDocumento.find(t => t.valor === tipo)?.etiqueta ?? tipo;
  }

  puedeAcreditar(r: RelacionFamiliar): boolean {
    return r.vigente && r.estado !== 'VALIDADA';
  }

  private respaldoPara(r: RelacionFamiliar): { tipoDocumento: string; numeroDocumento: string } {
    if (r.parentesco === 'HIJO') {
      const original = r.beneficiarioTipoDocumento?.trim().toUpperCase();
      const tipo = original === 'CE' ? 'CIE' : (original === 'CN' || original === 'CERTIFICADO_NACIMIENTO') ? 'CERT_NAC' : original;
      const numero = r.beneficiarioNumeroDocumento?.trim();
      if (numero && (tipo === 'CI' || tipo === 'PAS' || tipo === 'CIE')) {
        return { tipoDocumento: tipo, numeroDocumento: numero };
      }
      return { tipoDocumento: 'CERTIFICADO_NACIMIENTO', numeroDocumento: tipo === 'CERT_NAC' ? numero ?? '' : '' };
    }

    switch (r.parentesco) {
      case 'PADRE':
      case 'MADRE':
        return { tipoDocumento: 'CERTIFICADO_NACIMIENTO', numeroDocumento: '' };
      case 'CONYUGE':
        return { tipoDocumento: 'CERTIFICADO_MATRIMONIO', numeroDocumento: '' };
      default:
        return { tipoDocumento: 'SENTENCIA_JUDICIAL', numeroDocumento: '' };
    }
  }

  tono(r: RelacionFamiliar): TonoEstado { return TONO_RELACION[r.estado]; }
  texto(r: RelacionFamiliar): string { return ETIQUETA_RELACION[r.estado]; }
  etiquetaParentesco(p: Parentesco): string { return ETIQUETA_PARENTESCO[p]; }
  iconoParentesco(p: Parentesco): string { return ICONO_PARENTESCO[p]; }

  private async avisar(mensaje: string): Promise<void> {
    const toast = await this.toastCtrl.create({ message: mensaje, duration: 3000, position: 'bottom' });
    await toast.present();
  }
}
