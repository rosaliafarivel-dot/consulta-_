import { Component, OnInit } from '@angular/core';
import { EmergenciaService, PacienteTriaje } from '../../../core/services/emergencia.service';
import { ClinicoService } from '../../../core/services/clinico.service';
import { Diagnostico, opcionesDiagnostico } from '../../../core/models/clinico.model';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-atencion-emergencia',
  templateUrl: './atencion.page.html',
  styleUrls: ['./atencion.page.scss']
})
export class AtencionEmergenciaPage implements OnInit {
  pacientesActivos: PacienteTriaje[] = [];
  diagnosticos: Diagnostico[] = [];
  diagnosticosOpc: ReturnType<typeof opcionesDiagnostico> = [];
  pacienteSeleccionado: PacienteTriaje | null = null;
  cargando = true;
  guardado = false;
  guardando = false;
  filtro = '';
  pagina = 1;
  readonly porPagina = 10;

  form = {
    motivo: '',
    procedimientos: '',
    diagnosticoId: null as number | null,
    estadoEgreso: '' as string,
    observaciones: ''
  };

  readonly estadosEgreso = [
    { valor: 'alta', etiqueta: 'Alta médica' },
    { valor: 'internacion', etiqueta: 'Internación' },
    { valor: 'cirugia', etiqueta: 'Quirúrgico' },
    { valor: 'uti', etiqueta: 'UTI' },
    { valor: 'traslado', etiqueta: 'Traslado' }
  ];

  constructor(
    private emergenciaService: EmergenciaService,
    private clinicoService: ClinicoService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.emergenciaService.listarTriaje().subscribe(lista => {
      this.pacientesActivos = lista.filter(p => p.estado === 'en_atencion');
      this.cargando = false;
    });
    this.clinicoService.listarDiagnosticos().subscribe(d => { this.diagnosticos = d; this.diagnosticosOpc = opcionesDiagnostico(d); });
  }

  seleccionar(p: PacienteTriaje): void {
    this.pacienteSeleccionado = p;
    this.form = {
      motivo: p.motivo,
      procedimientos: p.procedimientos ?? '',
      diagnosticoId: p.diagnosticoId ?? null,
      estadoEgreso: p.estadoEgreso ?? '',
      observaciones: p.observaciones ?? ''
    };
    this.guardado = false;
  }

  guardar(): void {
    if (!this.pacienteSeleccionado || this.guardando) return;
    this.guardando = true;
    this.emergenciaService.registrarAtencion(this.pacienteSeleccionado.id, {
      motivo: this.form.motivo,
      procedimientos: this.form.procedimientos,
      diagnosticoId: this.form.diagnosticoId,
      estadoEgreso: this.form.estadoEgreso,
      observaciones: this.form.observaciones
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.guardado = true;
        this.pagina = 1;
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la atención');
      }
    });
  }

  volver(): void {
    this.pacienteSeleccionado = null;
    this.guardado = false;
  }

}
