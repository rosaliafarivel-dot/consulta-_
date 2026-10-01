import { Component, OnInit } from '@angular/core';
import { Empresa } from '../../../core/models/asegurado.model';
import { AseguradoService } from '../../../core/services/asegurado.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-empresas',
  templateUrl: './empresas.page.html',
  styleUrls: ['./empresas.page.scss']
})
export class EmpresasPage implements OnInit {
  empresas: Empresa[] = [];
  filtradas: Empresa[] = [];
  cargando = true;
  terminoBusqueda = '';
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionada: Empresa | null = null;
  guardado = false;

  form: Partial<Empresa> = this.formVacio();

  readonly sectores = ['Salud', 'Educación', 'Construcción', 'Comercio', 'Industria', 'Servicios', 'Minería', 'Agricultura', 'Otro'];

  guardando = false;

  constructor(private aseguradoService: AseguradoService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.aseguradoService.listarEmpresas().subscribe(lista => {
      this.empresas = lista;
      this.filtradas = lista;
      this.cargando = false;
    });
  }

  filtrar(evento: Event): void {
    const t = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.terminoBusqueda = t;
    if (t.length < 4) {
      this.filtradas = [...this.empresas];
      return;
    }
    this.filtradas = this.empresas.filter(e =>
      e.mpr_razon_social.toLowerCase().includes(t) ||
      e.mpr_nit.includes(t)
    );
  }

  verDetalle(e: Empresa): void {
    this.seleccionada = e;
    this.form = { ...e };
    this.guardado = false;
    this.vista = 'detalle';
  }

  abrirNuevo(): void {
    this.form = this.formVacio();
    this.guardado = false;
    this.vista = 'nuevo';
  }

  guardar(): void {
    if (!this.form.mpr_razon_social || !this.form.mpr_nit) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    this.guardando = true;
    if (this.seleccionada) {
      this.aseguradoService.actualizarEmpresa(this.seleccionada.mpr_id, this.form).subscribe({
        next: actualizada => {
          this.guardando = false;
          this.seleccionada = actualizada;
          this.form = { ...actualizada };
          this.cargar();
          this.guardado = true;
          this.toastService.exito('Empresa actualizada correctamente');
        },
        error: err => {
          this.guardando = false;
          this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar la empresa');
        }
      });
    } else {
      this.aseguradoService.crearEmpresa(this.form).subscribe({
        next: () => {
          this.guardando = false;
          this.guardado = true;
          this.cargar();
          this.toastService.exito('Empresa registrada correctamente');
        },
        error: err => {
          this.guardando = false;
          this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la empresa');
        }
      });
    }
  }
  volver(): void { this.vista = 'listado'; this.seleccionada = null; this.guardado = false; }

  hoy(): string {
    return new Date().toISOString().split('T')[0];
  }

  private formVacio(): Partial<Empresa> {
    return { mpr_razon_social: '', mpr_nit: '', mpr_direccion: '', mpr_telefono: '', mpr_sector: 'Servicios', mpr_fecha_afiliacion: this.hoy(), mpr_estado: 'activo' };
  }
}
