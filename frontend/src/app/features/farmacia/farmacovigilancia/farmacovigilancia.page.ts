import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { FarmaciaService } from '../../../core/services/farmacia.service';
import { ReaccionAdversa, Medicamento } from '../../../core/models/farmacia.model';
import { DeepseekService } from '../../../core/services/deepseek.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-farmacovigilancia',
  templateUrl: './farmacovigilancia.page.html',
  styleUrls: ['./farmacovigilancia.page.scss']
})
export class FarmacovigilanciaPage implements OnInit {

  reportes: ReaccionAdversa[] = [];
  filtrados: ReaccionAdversa[] = [];
  medicamentos: Medicamento[] = [];
  cargando = true;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionado: ReaccionAdversa | null = null;
  guardado = false;
  filtroEstado: string = 'todos';
  terminoBusqueda = '';

  formEdicion = { rva_estado: '' as ReaccionAdversa['rva_estado'], rva_notas_seguimiento: '' };
  form: Partial<ReaccionAdversa> & { rva_gravedad: ReaccionAdversa['rva_gravedad'] } = {
    rva_paciente: '',
    rva_medicamento_id: undefined,
    rva_reaccion: '',
    rva_gravedad: 'leve',
    rva_descripcion: ''
  };

  readonly gravedades = [
    { value: 'leve',     label: 'Leve — No requiere suspensión', color: 'success' },
    { value: 'moderada', label: 'Moderada — Requiere manejo',    color: 'warning' },
    { value: 'grave',    label: 'Grave — Riesgo vital',          color: 'danger'  },
  ];

  readonly estados = ['todos', 'reportado', 'investigando', 'cerrado'];

  procesandoVoz = false;
  camposFaltantesVoz: string[] = [];

  constructor(
    private farmaciaService: FarmaciaService,
    private deepseekService: DeepseekService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.farmaciaService.listarReaccionesAdversas(),
      this.farmaciaService.listarMedicamentos()
    ]).subscribe(([reacciones, meds]) => {
      this.reportes = reacciones;
      this.medicamentos = meds;
      this.aplicarFiltros();
      this.cargando = false;
    });
  }

  aplicarFiltros(): void {
    let lista = [...this.reportes];
    if (this.filtroEstado !== 'todos') {
      lista = lista.filter(r => r.rva_estado === this.filtroEstado);
    }
    if (this.terminoBusqueda.trim()) {
      const t = this.terminoBusqueda.toLowerCase();
      lista = lista.filter(r =>
        r.rva_paciente.toLowerCase().includes(t) ||
        this.nombreMedicamento(r.rva_medicamento_id).toLowerCase().includes(t) ||
        r.rva_reaccion.toLowerCase().includes(t)
      );
    }
    this.filtrados = lista;
  }

  filtrar(event: any): void {
    this.terminoBusqueda = event.detail.value ?? '';
    this.aplicarFiltros();
  }

  cambiarFiltroEstado(estado: string): void {
    this.filtroEstado = estado;
    this.aplicarFiltros();
  }

  verDetalle(r: ReaccionAdversa): void {
    this.seleccionado = r;
    this.formEdicion = { rva_estado: r.rva_estado, rva_notas_seguimiento: r.rva_notas_seguimiento };
    this.vista = 'detalle';
  }

  guardandoEdicion = false;

  guardarCambios(): void {
    if (!this.seleccionado) return;
    this.guardandoEdicion = true;
    this.farmaciaService.actualizarSeguimientoReaccion(this.seleccionado.rva_id, {
      estado: this.formEdicion.rva_estado,
      notasSeguimiento: this.formEdicion.rva_notas_seguimiento
    }).subscribe({
      next: () => {
        this.guardandoEdicion = false;
        this.toastService.exito('Seguimiento actualizado correctamente');
        this.farmaciaService.listarReaccionesAdversas().subscribe(lista => {
          this.reportes = lista;
          this.aplicarFiltros();
        });
        this.volver();
      },
      error: err => {
        this.guardandoEdicion = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el seguimiento');
      }
    });
  }

  abrirNuevo(): void {
    this.form = { rva_paciente: '', rva_medicamento_id: undefined, rva_reaccion: '', rva_gravedad: 'leve', rva_descripcion: '' };
    this.guardado = false;
    this.camposFaltantesVoz = [];
    this.vista = 'nuevo';
  }

  onErrorVoz(msg: string): void {
    this.toastService.error(msg);
  }

  procesarTranscripcionReaccion(texto: string): void {
    this.procesandoVoz = true;

    this.deepseekService.extraerReaccionAdversa(texto, this.medicamentos, {
      paciente: this.form.rva_paciente,
      medicamentoId: this.form.rva_medicamento_id ?? null,
      reaccion: this.form.rva_reaccion,
      gravedad: this.form.rva_gravedad,
      descripcion: this.form.rva_descripcion
    }).subscribe({
      next: extraccion => {
        this.procesandoVoz = false;

        if (extraccion.paciente && !this.form.rva_paciente) {
          this.form.rva_paciente = extraccion.paciente;
        }
        if (extraccion.medicamentoId != null && !this.form.rva_medicamento_id) {
          this.form.rva_medicamento_id = extraccion.medicamentoId;
        }
        if (extraccion.reaccion && !this.form.rva_reaccion) {
          this.form.rva_reaccion = extraccion.reaccion;
        }
        if (extraccion.gravedad) {
          this.form.rva_gravedad = extraccion.gravedad as ReaccionAdversa['rva_gravedad'];
        }
        if (extraccion.descripcion && !this.form.rva_descripcion) {
          this.form.rva_descripcion = extraccion.descripcion;
        }

        this.camposFaltantesVoz = extraccion.camposFaltantes ?? [];
        if (this.camposFaltantesVoz.length === 0) {
          this.toastService.exito('Formulario completado por voz');
        } else {
          this.toastService.advertencia(`Faltan datos: ${this.camposFaltantesVoz.join(', ')}. Puedes seguir dictando.`);
        }
      },
      error: (err: Error) => {
        this.procesandoVoz = false;
        this.toastService.error(err.message ?? 'Error al procesar con DeepSeek');
      }
    });
  }

  enviandoReporte = false;

  enviarReporte(): void {
    if (!this.formValido()) return;
    this.enviandoReporte = true;
    this.farmaciaService.crearReaccionAdversa({
      paciente: this.form.rva_paciente!,
      medicamentoId: this.form.rva_medicamento_id!,
      reaccion: this.form.rva_reaccion!,
      gravedad: this.form.rva_gravedad,
      descripcion: this.form.rva_descripcion ?? ''
    }).subscribe({
      next: nuevo => {
        this.enviandoReporte = false;
        this.reportes = [nuevo, ...this.reportes];
        this.aplicarFiltros();
        this.guardado = true;
      },
      error: err => {
        this.enviandoReporte = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el reporte');
      }
    });
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionado = null;
    this.guardado = false;
    this.aplicarFiltros();
  }

  nombreMedicamento(id: number): string {
    const m = this.medicamentos.find(x => x.mdm_id === id);
    return m ? m.mdm_nombre_comercial : `Med #${id}`;
  }

  codigoMedicamento(id: number): string {
    const m = this.medicamentos.find(x => x.mdm_id === id);
    return m ? m.mdm_codigo : '';
  }

  colorGravedad(g: string): string {
    return ({ leve: 'success', moderada: 'warning', grave: 'danger' } as any)[g] ?? 'medium';
  }

  colorEstado(e: string): string {
    return ({ reportado: 'primary', investigando: 'warning', cerrado: 'medium' } as any)[e] ?? 'medium';
  }

  graves(): number { return this.reportes.filter(r => r.rva_gravedad === 'grave').length; }
  investigando(): number { return this.reportes.filter(r => r.rva_estado === 'investigando').length; }

  formValido(): boolean {
    return !!(this.form.rva_paciente && this.form.rva_medicamento_id && this.form.rva_reaccion);
  }
}
