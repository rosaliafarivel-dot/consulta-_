import { Component, OnInit } from '@angular/core';
import { QuirurgicoService, PacientePostop } from '../../../core/services/quirurgico.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({ standalone: false, selector: 'app-postoperatorio', templateUrl: './postoperatorio.page.html', styleUrls: ['./postoperatorio.page.scss'] })
export class PostoperatorioPage implements OnInit {
  pacientes: PacientePostop[] = [];
  cargando = true;
  procesandoAlta: number | null = null;

  constructor(private qService: QuirurgicoService, private toastService: ToastService) {}
  ngOnInit(): void { this.cargar(); }

  private cargar(): void {
    this.qService.listarPostoperatorio().subscribe(l => { this.pacientes = l; this.cargando = false; });
  }

  darDeAlta(p: PacientePostop): void {
    this.procesandoAlta = p.id;
    this.qService.darAltaPostoperatorio(p.id).subscribe({
      next: actualizado => {
        this.procesandoAlta = null;
        const i = this.pacientes.findIndex(x => x.id === actualizado.id);
        if (i >= 0) this.pacientes[i] = actualizado;
        this.toastService.exito('Paciente dado de alta');
      },
      error: err => {
        this.procesandoAlta = null;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo dar de alta al paciente');
      }
    });
  }

  colorEstado(e: string): string { return ({ recuperacion: 'warning', estable: 'success', alta_post: 'primary' } as any)[e] ?? 'medium'; }
  etiquetaEstado(e: string): string { return ({ recuperacion: 'En recuperación', estable: 'Estable', alta_post: 'Lista para alta' } as any)[e] ?? e; }
  alertaSpo2(v: number): boolean { return v < 95; }
}
