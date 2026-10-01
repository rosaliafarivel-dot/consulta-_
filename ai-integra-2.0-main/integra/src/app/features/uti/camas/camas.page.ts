import { Component, OnInit } from '@angular/core';
import { UtiService, CamaUti, EquipoUti } from '../../../core/services/uti.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({ standalone: false, selector: 'app-camas-uti', templateUrl: './camas.page.html', styleUrls: ['./camas.page.scss'] })
export class CamasUtiPage implements OnInit {
  camas: CamaUti[] = [];
  filtradas: CamaUti[] = [];
  equipos: EquipoUti[] = [];
  cargando = true;
  terminoBusqueda = '';
  filtroEstado = 'todas';

  vista: 'listado' | 'detalle' | 'editar' | 'nuevo' = 'listado';
  subvista: 'mapa' | 'lista' = 'mapa';
  seleccionada: CamaUti | null = null;
  guardado = false;
  guardadoEditar = false;
  confirmandoEliminar = false;

  readonly sectores = ['Adultos', 'Neonatal', 'Pediátrico', 'Coronario'];
  readonly estadosCama: CamaUti['estado'][] = ['disponible', 'ocupada', 'aislamiento', 'mantenimiento'];
  readonly filtrosEstado = ['todas', 'disponible', 'ocupada', 'aislamiento', 'mantenimiento'];

  form = { numero: '', sector: 'Adultos', estado: 'disponible' as CamaUti['estado'] };
  formEditar = {
    numero: '', sector: '', estado: 'disponible' as CamaUti['estado'],
    paciente: '', ci: '', diagnostico: '', medico: '', diasInternado: 0,
    pa: '-', spo2: 0, fc: 0, temp: 0, fr: 0
  };

  guardando = false;

  constructor(private utiService: UtiService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.cargar();
    this.utiService.listarEquipos().subscribe(l => this.equipos = l);
  }

  private cargar(): void {
    this.utiService.listarCamas().subscribe(l => {
      this.camas = l;
      this.aplicarFiltros();
      this.cargando = false;
    });
  }

  equiposDeCama(numero: string): EquipoUti[] {
    return this.equipos.filter(e => e.cama === numero && !e.eliminado);
  }

  aplicarFiltros(): void {
    let lista = this.camas.filter(c => !c.eliminado);
    if (this.filtroEstado !== 'todas') lista = lista.filter(c => c.estado === this.filtroEstado);
    const t = this.terminoBusqueda.toLowerCase();
    if (t.length >= 4) lista = lista.filter(c =>
      c.numero.toLowerCase().includes(t) ||
      (c.paciente ?? '').toLowerCase().includes(t) ||
      c.sector.toLowerCase().includes(t)
    );
    this.filtradas = lista;
  }

  cambiarFiltro(e: string): void { this.filtroEstado = e; this.aplicarFiltros(); }

  filtrar(ev: Event): void {
    this.terminoBusqueda = (ev.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.aplicarFiltros();
  }

  verDetalle(c: CamaUti): void {
    this.seleccionada = c;
    this.guardadoEditar = false;
    this.confirmandoEliminar = false;
    this.vista = 'detalle';
  }

  abrirEditar(): void {
    if (!this.seleccionada) return;
    const c = this.seleccionada;
    this.formEditar = {
      numero: c.numero, sector: c.sector, estado: c.estado,
      paciente: c.paciente ?? '', ci: c.ci ?? '',
      diagnostico: c.diagnostico ?? '', medico: c.medico ?? '',
      diasInternado: c.diasInternado,
      pa: c.pa, spo2: c.spo2, fc: c.fc, temp: c.temp, fr: c.fr
    };
    this.guardadoEditar = false;
    this.vista = 'editar';
  }

  guardarEditar(): void {
    if (!this.seleccionada) return;
    const estabaOcupada = this.seleccionada.estado === 'ocupada' || this.seleccionada.estado === 'aislamiento';
    const quedaOcupada = this.formEditar.estado === 'ocupada' || this.formEditar.estado === 'aislamiento';
    this.guardando = true;

    // La ocupación/liberación real de la cama pasa por los endpoints dedicados
    // (admitir/alta), que son los que mantienen coherente el estado en el backend.
    if (!estabaOcupada && quedaOcupada) {
      if (!this.formEditar.paciente || !this.formEditar.ci) {
        this.guardando = false;
        this.toastService.advertencia('Paciente y CI son requeridos para admitir');
        return;
      }
      this.utiService.admitirPaciente(this.seleccionada.id, {
        paciente: this.formEditar.paciente, ci: this.formEditar.ci,
        diagnostico: this.formEditar.diagnostico, medico: this.formEditar.medico
      }).subscribe({
        next: actualizada => this.finalizarGuardado(actualizada),
        error: err => this.errorGuardado(err)
      });
    } else if (estabaOcupada && !quedaOcupada) {
      this.utiService.darDeAlta(this.seleccionada.id).subscribe({
        next: actualizada => this.finalizarGuardado(actualizada),
        error: err => this.errorGuardado(err)
      });
    } else {
      // Cambios cosméticos (número/sector) sin transición de ocupación.
      this.utiService.actualizarDatos(this.seleccionada.id, {
        numero: this.formEditar.numero, sector: this.formEditar.sector
      }).subscribe({
        next: actualizada => this.finalizarGuardado(actualizada),
        error: err => this.errorGuardado(err)
      });
    }
  }

  private finalizarGuardado(actualizada: CamaUti): void {
    this.guardando = false;
    this.seleccionada = actualizada;
    this.guardadoEditar = true;
    this.cargar();
    this.vista = 'detalle';
    this.toastService.exito('Cama de UTI actualizada correctamente');
  }

  private errorGuardado(err: any): void {
    this.guardando = false;
    this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar la cama');
  }

  cancelarEditar(): void { this.vista = 'detalle'; }

  abrirNuevo(): void {
    this.form = { numero: '', sector: 'Adultos', estado: 'disponible' };
    this.guardado = false;
    this.vista = 'nuevo';
  }

  guardarNuevo(): void {
    this.guardando = true;
    this.utiService.crearCama({ numero: this.form.numero, sector: this.form.sector, estado: this.form.estado }).subscribe({
      next: () => {
        this.guardando = false;
        this.guardado = true;
        this.cargar();
        this.toastService.exito('Cama de UTI creada');
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo crear la cama');
      }
    });
  }

  softDelete(): void {
    if (!this.seleccionada) return;
    this.guardando = true;
    this.utiService.eliminarCama(this.seleccionada.id).subscribe({
      next: () => {
        this.guardando = false;
        this.confirmandoEliminar = false;
        this.cargar();
        this.toastService.exito('Cama de UTI eliminada');
        this.volver();
      },
      error: err => {
        this.guardando = false;
        this.confirmandoEliminar = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo eliminar la cama');
      }
    });
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionada = null;
    this.guardado = false;
    this.guardadoEditar = false;
    this.confirmandoEliminar = false;
  }

  formValido(): boolean { return !!this.form.numero.trim(); }
  formEditarValido(): boolean { return !!this.formEditar.numero.trim(); }

  ocupadas(): number { return this.filtradas.filter(c => c.estado === 'ocupada' || c.estado === 'aislamiento').length; }
  disponibles(): number { return this.filtradas.filter(c => c.estado === 'disponible').length; }
  alertaSpo2(v: number): boolean { return v > 0 && v < 94; }

  colorEstado(e: string): string { return ({ disponible: 'success', ocupada: 'danger', aislamiento: 'warning', mantenimiento: 'medium' } as any)[e] ?? 'medium'; }
  etiquetaEstado(e: string): string { return ({ todas: 'Todas', disponible: 'Disponible', ocupada: 'Ocupada', aislamiento: 'Aislamiento', mantenimiento: 'Mantenimiento' } as any)[e] ?? e; }

  /** Agrupa las camas filtradas por sector (Adultos/Neonatal/Pediátrico/Coronario) — distribución real de la unidad, para el "Mapa de camas". */
  gruposSector(): { sector: string; camas: CamaUti[] }[] {
    const porSector = new Map<string, CamaUti[]>();
    for (const c of this.filtradas) {
      if (!porSector.has(c.sector)) porSector.set(c.sector, []);
      porSector.get(c.sector)!.push(c);
    }
    return Array.from(porSector.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([sector, camas]) => ({ sector, camas: camas.sort((a, b) => a.numero.localeCompare(b.numero, undefined, { numeric: true })) }));
  }
}
