import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { MedicoService } from '../../../core/services/medico.service';
import { AusenciaService } from '../../../core/services/ausencia.service';
import { Medico } from '../../../core/models/medico.model';
import { Ausencia as AusenciaBase, TipoAusencia } from '../../../core/models/ausencia.model';
import { ToastService } from '../../../shared/services/toast.service';

type Ausencia = AusenciaBase & { medico_nombre?: string };

@Component({
  standalone: false,
  selector: 'app-ausencias',
  templateUrl: './ausencias.page.html',
  styleUrls: ['./ausencias.page.scss']
})
export class AusenciasPage implements OnInit {
  ausencias: Ausencia[] = [];
  filtrados: Ausencia[] = [];
  readonly porPagina = 10;
  pagina = 1;

  get filasPagina(): Ausencia[] {
    const inicio = (this.pagina - 1) * this.porPagina;
    return this.filtrados.slice(inicio, inicio + this.porPagina);
  }
  medicos: Medico[] = [];
  cargando = true;
  vista: 'listado' | 'detalle' | 'nuevo' | 'editar' = 'listado';
  seleccionado: Ausencia | null = null;
  guardado = false;
  guardando = false;
  terminoBusqueda = '';
  filtroTipo = '';
  /** Filtro por fecha, parametrizable — por defecto el día de hoy: solo muestra ausencias
   * vigentes desde esa fecha en adelante (aus_fecha_hasta >= fechaFiltro). */
  fechaFiltro: string = this.hoy();

  form: Partial<Ausencia> = {};

  constructor(
    private medicoService: MedicoService,
    private ausenciaService: AusenciaService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.medicoService.listarMedicos(),
      this.ausenciaService.listarAusencias()
    ]).subscribe(([medicos, ausencias]) => {
      this.medicos = medicos;
      this.ausencias = ausencias.map(a => ({ ...a, medico_nombre: this.nombreMedico(a.aus_medico_id) }));
      this.filtrados = [...this.ausencias];
      // Refresca la selección con la copia actualizada tras crear/editar/eliminar,
      // para que el detalle abierto no quede mostrando datos obsoletos.
      if (this.seleccionado) {
        this.seleccionado = this.ausencias.find(a => a.aus_id === this.seleccionado!.aus_id) ?? this.seleccionado;
      }
      this.filtrar();
      this.cargando = false;
    });
  }

  filtrar(evento?: Event): void {
    this.pagina = 1;
    if (evento) {
      this.terminoBusqueda = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    }
    this.filtrados = this.ausencias.filter(a => {
      const porTexto = !this.terminoBusqueda || (a.medico_nombre?.toLowerCase().includes(this.terminoBusqueda) ?? true);
      const porTipo = !this.filtroTipo || a.aus_tipo === this.filtroTipo;
      // Vigente desde la fecha de filtro en adelante (oculta por defecto las ausencias
      // ya finalizadas antes de hoy, sin perder la posibilidad de ver el histórico
      // moviendo el filtro hacia atrás).
      const porFecha = !this.fechaFiltro || a.aus_fecha_hasta >= this.fechaFiltro;
      return porTexto && porTipo && porFecha;
    });
  }

  hoy(): string {
    return new Date().toISOString().split('T')[0];
  }

  abrirNuevo(): void {
    this.form = { aus_medico_id: this.medicos[0]?.mdc_id ?? 0, aus_fecha_desde: '', aus_fecha_hasta: '', aus_motivo: '', aus_tipo: 'permiso' };
    this.guardado = false;
    this.vista = 'nuevo';
  }

  verDetalle(a: Ausencia): void {
    this.seleccionado = a;
    this.form = { ...a };
    this.guardado = false;
    this.vista = 'detalle';
  }

  editar(): void {
    if (this.seleccionado) {
      this.form = { ...this.seleccionado };
      this.vista = 'editar';
    }
  }

  eliminar(): void {
    if (this.seleccionado) {
      this.ausenciaService.eliminar(this.seleccionado.aus_id).subscribe({
        next: () => this.volver(),
        error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo eliminar la ausencia')
      });
    }
  }

  guardar(): void {
    if (this.guardando) return;
    if (this.form.aus_fecha_hasta! < this.form.aus_fecha_desde!) { this.toastService.error('La fecha final no puede ser anterior a la inicial'); return; }
    this.guardando = true;
    const datos = {
      aus_medico_id: this.form.aus_medico_id!,
      aus_fecha_desde: this.form.aus_fecha_desde!,
      aus_fecha_hasta: this.form.aus_fecha_hasta!,
      aus_motivo: this.form.aus_motivo ?? '',
      aus_tipo: this.form.aus_tipo as TipoAusencia
    };
    const operacion = this.vista === 'editar' && this.seleccionado
      ? this.ausenciaService.actualizar(this.seleccionado.aus_id, { aus_fecha_hasta: datos.aus_fecha_hasta, aus_tipo: datos.aus_tipo, aus_motivo: datos.aus_motivo })
      : this.ausenciaService.crear(datos);
    operacion.subscribe({
      next: () => { this.guardando = false; this.guardado = true; },
      error: err => { this.guardando = false; this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar la ausencia'); }
    });
  }

  volver(): void { this.vista = 'listado'; this.seleccionado = null; this.guardado = false; }

  nombreMedico(medicoId: number): string {
    const m = this.medicos.find(x => x.mdc_id === medicoId);
    return m ? `Dr. ${m.mdc_apellido_paterno}, ${m.mdc_nombre}` : '-';
  }

  colorTipo(tipo: string): string {
    return ({ permiso: 'warning', enfermedad: 'danger', capacitacion: 'primary', otro: 'medium' } as any)[tipo] ?? 'medium';
  }
}
