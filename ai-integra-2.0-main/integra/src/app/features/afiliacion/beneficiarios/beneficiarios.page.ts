import { Component, OnInit } from '@angular/core';
import { Asegurado, Beneficiario } from '../../../core/models/asegurado.model';
import { AseguradoService } from '../../../core/services/asegurado.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-beneficiarios',
  templateUrl: './beneficiarios.page.html',
  styleUrls: ['./beneficiarios.page.scss']
})
export class BeneficiariosPage implements OnInit {
  beneficiarios: Beneficiario[] = [];
  filtrados: Beneficiario[] = [];
  cargando = false;
  cargado = false;
  modoUltimos = false;
  terminoBusqueda = '';
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionado: Beneficiario | null = null;
  guardado = false;

  form: Partial<Beneficiario> = this.formVacio();

  readonly relaciones = [
    { value: 'conyuge', label: 'Cónyuge' },
    { value: 'hijo', label: 'Hijo/a' },
    { value: 'dependiente', label: 'Dependiente' }
  ];

  guardando = false;
  ciTitular = '';
  titularEncontrado: Asegurado | null = null;

  constructor(private aseguradoService: AseguradoService, private toastService: ToastService) {}

  ngOnInit(): void {}

  private cargar(): void {
    this.cargando = true;
    this.aseguradoService.listarBeneficiarios().subscribe(lista => {
      this.beneficiarios = lista;
      this.filtrados = lista;
      this.cargando = false;
      this.cargado = true;
    });
  }

  buscarTitular(): void {
    if (!this.ciTitular.trim()) { this.titularEncontrado = null; return; }
    this.aseguradoService.buscarPorCi(this.ciTitular.trim()).subscribe(a => {
      this.titularEncontrado = a ?? null;
      this.form.bnf_asegurado_id = a?.sgr_id ?? 0;
    });
  }

  /** Trae la lista completa (si aún no se cargó) y muestra solo los 10 registros más recientes por id. */
  verUltimos10(): void {
    this.modoUltimos = true;
    this.terminoBusqueda = '';
    if (this.cargado) {
      this.aplicarUltimos10();
      return;
    }
    this.cargando = true;
    this.aseguradoService.listarBeneficiarios().subscribe(lista => {
      this.beneficiarios = lista;
      this.cargando = false;
      this.cargado = true;
      this.aplicarUltimos10();
    });
  }

  private aplicarUltimos10(): void {
    this.filtrados = [...this.beneficiarios].sort((a, b) => b.bnf_id - a.bnf_id).slice(0, 10);
  }

  filtrar(evento: Event): void {
    this.modoUltimos = false;
    const t = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.terminoBusqueda = t;
    if (t.length < 4) {
      this.filtrados = this.cargado ? [...this.beneficiarios] : [];
      return;
    }
    if (!this.cargado) {
      this.aseguradoService.listarBeneficiarios().subscribe(lista => {
        this.beneficiarios = lista;
        this.cargado = true;
        this.aplicarFiltro(t);
      });
      return;
    }
    this.aplicarFiltro(t);
  }

  private aplicarFiltro(t: string): void {
    this.filtrados = this.beneficiarios.filter(b =>
      b.bnf_nombre.toLowerCase().includes(t) ||
      b.bnf_apellido_paterno.toLowerCase().includes(t) ||
      b.bnf_ci.includes(t)
    );
  }

  verDetalle(b: Beneficiario): void {
    this.seleccionado = b;
    this.form = { ...b };
    this.guardado = false;
    this.vista = 'detalle';
  }

  abrirNuevo(): void {
    this.form = this.formVacio();
    this.guardado = false;
    this.ciTitular = '';
    this.titularEncontrado = null;
    this.vista = 'nuevo';
  }

  guardar(): void {
    this.guardando = true;
    if (this.seleccionado) {
      this.aseguradoService.actualizarBeneficiario(this.seleccionado.bnf_id, this.form).subscribe({
        next: actualizado => {
          this.guardando = false;
          this.seleccionado = actualizado;
          this.form = { ...actualizado };
          if (this.cargado) this.cargar();
          this.guardado = true;
          this.toastService.exito('Beneficiario actualizado correctamente');
        },
        error: err => {
          this.guardando = false;
          this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el beneficiario');
        }
      });
    } else {
      this.aseguradoService.crearBeneficiario(this.form).subscribe({
        next: () => {
          this.guardando = false;
          this.guardado = true;
          if (this.cargado) this.cargar();
          this.toastService.exito('Beneficiario registrado correctamente');
        },
        error: err => {
          this.guardando = false;
          this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el beneficiario');
        }
      });
    }
  }
  volver(): void {
    this.vista = 'listado';
    this.seleccionado = null;
    this.guardado = false;
    this.ciTitular = '';
    this.titularEncontrado = null;
  }

  hoy(): string {
    return new Date().toISOString().split('T')[0];
  }

  iconoRelacion(relacion: string): string {
    return ({ conyuge: 'heart-outline', hijo: 'people-outline', dependiente: 'person-outline' } as any)[relacion] ?? 'person-outline';
  }

  etiquetaRelacion(relacion: string): string {
    return ({ conyuge: 'Cónyuge', hijo: 'Hijo/a', dependiente: 'Dependiente' } as any)[relacion] ?? relacion;
  }

  private formVacio(): Partial<Beneficiario> {
    return { bnf_ci: '', bnf_ci_complemento: '', bnf_ci_expedicion: 'LP', bnf_nombre: '', bnf_apellido_paterno: '', bnf_apellido_materno: '', bnf_fecha_nacimiento: '', bnf_genero: 'M', bnf_relacion_familiar: 'hijo', bnf_fecha_afiliacion: this.hoy(), bnf_estado: 'activo', bnf_asegurado_id: 0 };
  }
}
