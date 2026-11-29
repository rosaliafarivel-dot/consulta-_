import { Component, OnDestroy, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { Subscription, switchMap, timer } from 'rxjs';
import { CatalogoIncapacidad, Incapacidad, IncapacidadesService } from '../../../core/services/incapacidades.service';
import { PadronService } from '../../../core/services/padron.service';
import { Paciente } from '../../../core/models/persona.model';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-incapacidades',
  templateUrl: './incapacidades.page.html',
  styleUrls: ['./incapacidades.page.scss'],
})
export class IncapacidadesPage implements OnInit, OnDestroy {
  lista: Incapacidad[] = [];
  catalogo: CatalogoIncapacidad | null = null;
  cargando = true;
  errorListado = false;
  errorCatalogo = false;
  nueva = false;
  guardando = false;
  accionEnCurso = false;

  readonly porPagina = 10;
  pagina = 1;
  filtroTexto = '';
  filtroEstado = '';

  terminoPaciente = '';
  pacientes: Paciente[] = [];
  persona: Paciente | null = null;
  estadoBusqueda: 'inicial' | 'buscando' | 'listo' | 'error' = 'inicial';
  private consultaPaciente?: Subscription;

  form = this.formularioVacio();

  constructor(
    private api: IncapacidadesService,
    private padron: PadronService,
    private toast: ToastService,
    private alertas: AlertController,
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.cargarCatalogo();
  }

  ngOnDestroy(): void {
    this.consultaPaciente?.unsubscribe();
  }

  cargarCatalogo(): void {
    this.errorCatalogo = false;
    this.api.catalogo().subscribe({
      next: catalogo => { this.catalogo = catalogo; },
      error: () => { this.errorCatalogo = true; },
    });
  }

  cargar(): void {
    this.cargando = true;
    this.errorListado = false;
    this.api.listar().subscribe({
      next: lista => {
        this.lista = lista;
        this.pagina = Math.min(this.pagina, Math.max(1, Math.ceil(this.filtradas.length / this.porPagina)));
        this.cargando = false;
      },
      error: () => { this.cargando = false; this.errorListado = true; },
    });
  }

  get estados(): string[] {
    const estados = new Set(this.lista.map(item => item.estado));
    if (this.filtroEstado) estados.add(this.filtroEstado);
    return [...estados].sort();
  }

  get filtradas(): Incapacidad[] {
    const termino = this.filtroTexto.trim().toLowerCase();
    return this.lista.filter(item =>
      (!this.filtroEstado || item.estado === this.filtroEstado) &&
      [item.numeroCertificado, item.asegurado?.nombreCompleto, item.asegurado?.documento, item.asegurado?.matricula]
        .some(valor => valor?.toLowerCase().includes(termino))
    );
  }

  get periodoInvalido(): boolean {
    return !!this.form.fechaInicio && !!this.form.fechaFin && this.form.fechaFin < this.form.fechaInicio;
  }

  abrirFormulario(): void {
    this.form = this.formularioVacio();
    this.nueva = true;
  }

  cerrarFormulario(): void {
    if (this.guardando) return;
    this.limpiarPaciente();
    this.nueva = false;
  }

  buscarPaciente(termino: string): void {
    this.consultaPaciente?.unsubscribe();
    this.terminoPaciente = termino;
    this.pacientes = [];
    this.estadoBusqueda = 'buscando';
    this.consultaPaciente = timer(250).pipe(
      switchMap(() => this.padron.buscarPacientes({ q: termino.trim() || undefined, limit: 5 }))
    ).subscribe({
      next: resultado => {
        this.pacientes = resultado.items.slice(0, 5);
        this.estadoBusqueda = 'listo';
      },
      error: () => { this.estadoBusqueda = 'error'; },
    });
  }

  elegir(paciente: Paciente): void {
    this.limpiarPaciente();
    this.persona = paciente;
  }

  limpiarPaciente(): void {
    this.consultaPaciente?.unsubscribe();
    this.persona = null;
    this.pacientes = [];
    this.terminoPaciente = '';
    this.estadoBusqueda = 'inicial';
  }

  guardar(): void {
    if (this.guardando) return;
    if (!this.persona) {
      this.toast.advertencia('Selecciona al asegurado');
      return;
    }
    if (!this.form.medicoId || !this.form.tipoContingenciaId || !this.form.fechaInicio || !this.form.fechaFin) return;
    if (this.periodoInvalido) return;

    this.guardando = true;
    this.api.crear({
      ...this.form,
      personaId: this.persona.id,
      medicoId: Number(this.form.medicoId),
      tipoContingenciaId: Number(this.form.tipoContingenciaId),
      empresaId: this.form.empresaId ? Number(this.form.empresaId) : null,
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.cerrarFormulario();
        this.filtroTexto = '';
        this.filtroEstado = '';
        this.pagina = 1;
        this.toast.exito('Certificado registrado en borrador');
        this.cargar();
      },
      error: e => {
        this.guardando = false;
        this.toast.error(e?.error?.error?.message ?? 'No se pudo registrar el certificado');
      },
    });
  }

  async ejecutar(item: Incapacidad, accion: string): Promise<void> {
    if (this.accionEnCurso) return;
    if (!['observar', 'subsanar', 'anular'].includes(accion)) {
      this.aplicarAccion(item, accion);
      return;
    }

    const alerta = await this.alertas.create({
      header: `${this.etiqueta(accion)} certificado`,
      message: item.numeroCertificado,
      inputs: [{ name: 'motivo', type: 'textarea', placeholder: 'Motivo', attributes: { 'aria-label': 'Motivo' } }],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Confirmar',
          handler: (datos: { motivo?: string }) => {
            const motivo = datos.motivo?.trim();
            if (!motivo) {
              this.toast.advertencia('Indica el motivo para continuar');
              return false;
            }
            this.aplicarAccion(item, accion, motivo);
            return true;
          },
        },
      ],
    });
    await alerta.present();
  }

  etiqueta(accion: string): string {
    const etiquetas: Record<string, string> = {
      emitir: 'Emitir', presentar: 'Presentar', recibir: 'Recibir', validar: 'Validar',
      observar: 'Observar', subsanar: 'Subsanar', aprobar: 'Aprobar', registrar: 'Registrar',
      comunicar: 'Comunicar', anular: 'Anular',
    };
    return etiquetas[accion] ?? accion;
  }

  etiquetaEstado(estado: string): string {
    const texto = estado.toLowerCase().replace(/_/g, ' ');
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  private aplicarAccion(item: Incapacidad, accion: string, motivo = ''): void {
    if (this.accionEnCurso) return;
    this.accionEnCurso = true;
    this.api.accion(item.id, accion, motivo).subscribe({
      next: () => {
        this.accionEnCurso = false;
        this.toast.exito('Estado actualizado');
        this.cargar();
      },
      error: e => {
        this.accionEnCurso = false;
        this.toast.error(e?.error?.error?.message ?? 'No se pudo actualizar el estado');
      },
    });
  }

  private formularioVacio() {
    const hoy = new Date();
    const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    return {
      medicoId: null as number | null,
      tipoContingenciaId: null as number | null,
      empresaId: null as number | null,
      fechaInicio: fecha,
      fechaFin: fecha,
      diagnosticoTexto: '',
      observacion: '',
    };
  }
}
