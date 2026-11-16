import { Component, OnInit } from '@angular/core';
import { InternacionService, SolicitudAlta } from '../../../core/services/internacion.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-altas',
  templateUrl: './altas.page.html',
  styleUrls: ['./altas.page.scss']
})
export class AltasPage implements OnInit {
  solicitudes: SolicitudAlta[] = [];
  seleccionada: SolicitudAlta | null = null;
  cargando = true;
  filtro = '';
  pagina = 1;
  readonly porPagina = 10;
  procesada = false;

  form = {
    epicrisis: '',
    diagnosticoEgreso: '',
    tipoAlta: 'alta_medica' as string,
    condicionEgreso: 'mejorado' as string,
    indicaciones: ''
  };

  readonly tiposAlta = [
    { valor: 'alta_medica', etiqueta: 'Alta médica' },
    { valor: 'alta_voluntaria', etiqueta: 'Alta voluntaria' },
    { valor: 'traslado', etiqueta: 'Traslado a otro centro' }
  ];

  readonly condicionesEgreso = ['mejorado', 'estable', 'sin cambios', 'deteriorado'];

  procesando = false;

  constructor(private internacionService: InternacionService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.internacionService.listarSolicitudesAlta().subscribe(lista => {
      this.solicitudes = lista;
      this.cargando = false;
    });
  }

  procesar(s: SolicitudAlta): void {
    this.seleccionada = s;
    this.procesada = false;
  }

  confirmarAlta(): void {
    if (!this.seleccionada) return;
    this.procesando = true;
    this.internacionService.procesarAlta(this.seleccionada.id, this.form).subscribe({
      next: actualizada => {
        this.procesando = false;
        this.procesada = true;
        this.seleccionada!.estadoAlta = actualizada.estadoAlta;
        this.toastService.exito('Alta procesada: cama liberada correctamente');
      },
      error: err => {
        this.procesando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo procesar el alta');
      }
    });
  }

  volver(): void {
    if (this.procesada) this.pagina = 1;
    this.seleccionada = null;
    this.procesada = false;
    this.form = { epicrisis: '', diagnosticoEgreso: '', tipoAlta: 'alta_medica', condicionEgreso: 'mejorado', indicaciones: '' };
    this.internacionService.listarSolicitudesAlta().subscribe(lista => this.solicitudes = lista);
  }
}
