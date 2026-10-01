import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HistoriaClinicaService, ResumenHistoria } from '../../../core/services/historia-clinica.service';

@Component({ standalone: false, selector: 'app-ver-hc', templateUrl: './ver.page.html', styleUrls: ['./ver.page.scss'] })
export class VerHcPage implements OnInit {
  historia: ResumenHistoria | null = null;
  cargando = true;
  seccionActiva = 'datos';
  /** true cuando el id de la URL falta o es inválido: no se carga ningún dato en ese caso. */
  errorIdInvalido = false;

  readonly secciones = [
    { id: 'datos', label: 'Datos', icon: 'person-outline' },
    { id: 'consultas', label: 'Consultas', icon: 'medical-outline' },
    { id: 'internaciones', label: 'Internaciones', icon: 'bed-outline' },
    { id: 'prescripciones', label: 'Prescripciones', icon: 'document-text-outline' },
    { id: 'resultados', label: 'Lab/Imagen', icon: 'flask-outline' },
    { id: 'social', label: 'Trabajo Social', icon: 'people-circle-outline' }
  ];

  constructor(private route: ActivatedRoute, private hcService: HistoriaClinicaService) {}

  ngOnInit(): void {
    const idParam = this.route.snapshot.queryParamMap.get('id');
    const id = Number(idParam);

    // Un id ausente o inválido en la URL ya no cae por defecto al asegurado #1 —
    // eso abriría silenciosamente la historia clínica de otro paciente ante un
    // enlace malformado o incompleto. En su lugar se muestra un error explícito
    // y no se carga ningún dato.
    if (!idParam || !Number.isFinite(id) || id <= 0) {
      this.errorIdInvalido = true;
      this.cargando = false;
      return;
    }

    this.hcService.obtenerResumenHistoria(id).subscribe({
      next: h => { this.historia = h; this.cargando = false; },
      error: () => { this.historia = null; this.cargando = false; }
    });
  }

  nombreCompleto(): string {
    if (!this.historia) return '';
    const a = this.historia.asegurado;
    return `${a.sgr_apellido_paterno} ${a.sgr_apellido_materno}, ${a.sgr_nombre}`;
  }

  colorEstado(e: string): string { return ({ activo: 'success', suspendido: 'warning', baja: 'danger' } as any)[e] ?? 'medium'; }

  calcularEdad(f: string): number {
    const hoy = new Date(), nac = new Date(f);
    let edad = hoy.getFullYear() - nac.getFullYear();
    if (hoy.getMonth() < nac.getMonth() || (hoy.getMonth() === nac.getMonth() && hoy.getDate() < nac.getDate())) edad--;
    return edad;
  }
}
