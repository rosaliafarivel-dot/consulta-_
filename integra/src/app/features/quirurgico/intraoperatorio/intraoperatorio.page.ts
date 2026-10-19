import { Component, OnInit } from '@angular/core';
import { QuirurgicoService, CirugiaProgram } from '../../../core/services/quirurgico.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({ standalone: false, selector: 'app-intraoperatorio', templateUrl: './intraoperatorio.page.html', styleUrls: ['./intraoperatorio.page.scss'] })
export class IntraoperatorioPage implements OnInit {
  programadas: CirugiaProgram[] = [];
  seleccionada: CirugiaProgram | null = null;
  vista: 'listado' | 'registro' = 'listado';
  cargando = true;
  guardado = false;
  guardando = false;

  form = { hallazgos: '', tecnica: '', incidentes: '', anestesia: 'general', duracion_real: '' };

  constructor(private qService: QuirurgicoService, private toastService: ToastService) {}
  ngOnInit(): void { this.cargar(); }

  private cargar(): void {
    this.qService.listarProgramacion().subscribe(l => { this.programadas = l.filter(c => c.estado === 'en_proceso'); this.cargando = false; });
  }

  seleccionar(c: CirugiaProgram): void {
    this.seleccionada = c;
    this.vista = 'registro';
    this.guardado = false;
    this.form = {
      hallazgos: c.notaHallazgos ?? '',
      tecnica: c.notaTecnica ?? '',
      incidentes: c.notaIncidentes ?? '',
      anestesia: c.notaAnestesia ?? 'general',
      duracion_real: c.notaDuracionMin != null ? String(c.notaDuracionMin) : ''
    };
  }

  guardar(): void {
    if (!this.seleccionada) return;
    this.guardando = true;
    this.qService.registrarNotaOperatoria(this.seleccionada.id, {
      hallazgos: this.form.hallazgos,
      tecnica: this.form.tecnica,
      incidentes: this.form.incidentes,
      anestesia: this.form.anestesia,
      duracionReal: this.form.duracion_real
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.guardado = true;
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar el registro intraoperatorio');
      }
    });
  }
}
