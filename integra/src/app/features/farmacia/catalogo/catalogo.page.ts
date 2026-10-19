import { Component, OnInit } from '@angular/core';
import { Medicamento } from '../../../core/models/farmacia.model';
import { FarmaciaService } from '../../../core/services/farmacia.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-catalogo',
  templateUrl: './catalogo.page.html',
  styleUrls: ['./catalogo.page.scss']
})
export class CatalogoPage implements OnInit {
  medicamentos: Medicamento[] = [];
  filtrados: Medicamento[] = [];
  cargando = true;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionado: Medicamento | null = null;
  guardado = false;

  form: Partial<Medicamento> = this.formVacio();

  readonly formas = ['tableta', 'cápsula', 'ampolla', 'aerosol', 'solución', 'jarabe', 'crema', 'supositorio', 'parche', 'otro'];
  readonly vias = ['oral', 'intravenosa', 'intramuscular', 'subcutánea', 'inhalada', 'tópica', 'rectal', 'sublingual'];

  guardando = false;

  constructor(private farmaciaService: FarmaciaService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.farmaciaService.listarMedicamentos().subscribe(lista => {
      this.medicamentos = lista;
      this.filtrados = lista;
      this.cargando = false;
    });
  }

  filtrar(evento: Event): void {
    const t = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.filtrados = this.medicamentos.filter(m =>
      m.mdm_nombre_comercial.toLowerCase().includes(t) ||
      m.mdm_principio_activo.toLowerCase().includes(t) ||
      m.mdm_grupo_terapeutico.toLowerCase().includes(t)
    );
  }

  verDetalle(m: Medicamento): void {
    this.seleccionado = m;
    this.form = { ...m };
    this.guardado = false;
    this.vista = 'detalle';
  }

  abrirNuevo(): void {
    this.form = this.formVacio();
    this.guardado = false;
    this.vista = 'nuevo';
  }

  guardar(): void {
    if (!this.form.mdm_codigo || !this.form.mdm_nombre_comercial || !this.form.mdm_principio_activo) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    this.guardando = true;
    const accion = this.seleccionado
      ? this.farmaciaService.actualizarMedicamento(this.seleccionado.mdm_id, this.form)
      : this.farmaciaService.crearMedicamento(this.form);
    accion.subscribe({
      next: () => {
        this.guardando = false;
        this.guardado = true;
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar el medicamento');
      }
    });
  }
  volver(): void { this.vista = 'listado'; this.seleccionado = null; this.guardado = false; }

  colorForma(forma: string): string {
    const c: Record<string, string> = { tableta: 'primary', cápsula: 'secondary', ampolla: 'danger', aerosol: 'tertiary', solución: 'success' };
    return c[forma] ?? 'medium';
  }

  private formVacio(): Partial<Medicamento> {
    return { mdm_codigo: '', mdm_nombre_comercial: '', mdm_principio_activo: '', mdm_concentracion: '', mdm_forma_farmaceutica: 'tableta', mdm_via_administracion: 'oral', mdm_grupo_terapeutico: '', mdm_estado: 'activo' };
  }
}
