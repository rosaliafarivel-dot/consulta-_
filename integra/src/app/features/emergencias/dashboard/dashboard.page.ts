import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { combineLatest } from 'rxjs';
import { EmergenciaService, PacienteTriaje, PacienteObservacion, RecursoEmergencia } from '../../../core/services/emergencia.service';

const ORDEN_NIVEL: Record<string, number> = { I: 0, II: 1, III: 2, IV: 3, V: 4 };

@Component({
  standalone: false,
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss']
})
export class DashboardPage implements OnInit {
  cargando = true;
  triaje: PacienteTriaje[] = [];
  observacion: PacienteObservacion[] = [];
  recursos: RecursoEmergencia[] = [];

  constructor(private emergenciaService: EmergenciaService, private router: Router) {}

  ngOnInit(): void {
    combineLatest([
      this.emergenciaService.listarTriaje(),
      this.emergenciaService.listarObservacion(),
      this.emergenciaService.listarRecursos(),
    ]).subscribe(([triaje, observacion, recursos]) => {
      this.triaje = triaje;
      this.observacion = observacion;
      this.recursos = recursos;
      this.cargando = false;
    });
  }

  get enEspera(): number { return this.triaje.filter(p => p.estado === 'espera').length; }
  get enAtencion(): number { return this.triaje.filter(p => p.estado === 'en_atencion').length; }
  get enObservacionActivos(): PacienteObservacion[] { return this.observacion.filter(o => !o.dadoDeAlta); }
  get urgentes(): number { return this.triaje.filter(p => p.urgente && (p.estado === 'espera' || p.estado === 'en_atencion')).length; }

  /** Pacientes de triaje aún activos (esperando o en atención), priorizados por urgencia real: primero los marcados urgente, luego por nivel de triaje (I es el más grave), luego por hora de ingreso. */
  get worklistTriaje(): PacienteTriaje[] {
    return this.triaje
      .filter(p => p.estado === 'espera' || p.estado === 'en_atencion')
      .sort((a, b) => {
        if (a.urgente !== b.urgente) return a.urgente ? -1 : 1;
        const nivelA = ORDEN_NIVEL[a.nivel] ?? 9;
        const nivelB = ORDEN_NIVEL[b.nivel] ?? 9;
        if (nivelA !== nivelB) return nivelA - nivelB;
        return a.horaIngreso.localeCompare(b.horaIngreso);
      });
  }

  get recursosCriticos(): RecursoEmergencia[] {
    return this.recursos.filter(r => r.total > 0 && r.disponible / r.total < 0.3);
  }

  colorNivel(color: string): string {
    const m: Record<string, string> = { rojo: 'danger', naranja: 'warning', amarillo: 'medium', verde: 'success', azul: 'primary' };
    return m[color] ?? 'medium';
  }

  colorEstado(estado: string): string {
    const m: Record<string, string> = { espera: 'warning', en_atencion: 'primary', observacion: 'tertiary', derivado: 'medium', alta: 'success' };
    return m[estado] ?? 'medium';
  }

  colorEstadoObs(estado: string): string {
    const m: Record<string, string> = { estable: 'success', critico: 'danger', mejorando: 'primary' };
    return m[estado] ?? 'medium';
  }

  irA(ruta: string): void {
    this.router.navigate([ruta]);
  }
}
