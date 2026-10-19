import { Component, OnInit } from '@angular/core';
import { BancoSangreService, DonanteSangre, TipoSangre } from '../../../core/services/banco-sangre.service';
import { GRUPOS_SANGUINEOS } from '../../../core/utils/sangre.util';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  ci: '',
  nombre: '',
  tipoSangre: 'O+' as TipoSangre,
  telefono: ''
};

@Component({
  standalone: false,
  selector: 'app-banco-sangre-donantes',
  templateUrl: './donantes.page.html',
  styleUrls: ['./donantes.page.scss']
})
export class DonantesPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nuevo' = 'listado';

  readonly tiposSangre = GRUPOS_SANGUINEOS;

  donantes: DonanteSangre[] = [];
  terminoBusqueda = '';
  filasFiltradas: DonanteSangre[] = [];

  form = { ...FORM_VACIO };

  constructor(
    private bancoSangreService: BancoSangreService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.cargando = true;
    this.bancoSangreService.listarDonantes().subscribe({
      next: lista => {
        this.donantes = lista;
        this.aplicarFiltro();
        this.cargando = false;
      },
      error: () => {
        this.toastService.error('No se pudo cargar la lista de donantes');
        this.cargando = false;
      }
    });
  }

  filtrar(evento: Event): void {
    this.terminoBusqueda = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.aplicarFiltro();
  }

  private aplicarFiltro(): void {
    const t = this.terminoBusqueda;
    this.filasFiltradas = this.donantes.filter(d =>
      !t || d.dsg_nombre.toLowerCase().includes(t) || d.dsg_ci.toLowerCase().includes(t)
    );
  }

  abrirNuevo(): void {
    this.form = { ...FORM_VACIO };
    this.vista = 'nuevo';
  }

  guardar(): void {
    if (!this.form.ci.trim() || !this.form.nombre.trim() || !this.form.tipoSangre) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    this.guardando = true;
    this.bancoSangreService.crearDonante({
      ci: this.form.ci.trim(),
      nombre: this.form.nombre.trim(),
      tipoSangre: this.form.tipoSangre,
      telefono: this.form.telefono.trim() || null
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Donante registrado correctamente');
        this.cargar();
        this.cancelar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar al donante');
      }
    });
  }

  cancelar(): void {
    this.vista = 'listado';
  }
}
