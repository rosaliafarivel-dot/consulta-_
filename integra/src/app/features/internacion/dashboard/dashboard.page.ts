import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { InternacionService, PacienteInternado, SolicitudAlta } from '../../../core/services/internacion.service';

interface IndicadoresInternacion {
  camasTotal: number;
  camasDisponibles: number;
  camasOcupadas: number;
  camasMantenimiento: number;
  tasaOcupacion: number;
  pacientesActivos: number;
  promedioDiasEstancia: number;
  pacientesLargaEstancia: number;
  solicitudesAltaPendientes: number;
}

interface FilaServicio {
  servicio: string;
  pacientes: number;
}

@Component({
  standalone: false,
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss']
})
export class DashboardPage implements OnInit {
  cargando = true;
  indicadores: IndicadoresInternacion | null = null;
  porServicio: FilaServicio[] = [];

  constructor(private internacionSrv: InternacionService) {}

  ngOnInit(): void {
    combineLatest({
      camas: this.internacionSrv.resumenOcupacion(),
      pacientes: this.internacionSrv.listarPacientesInternados(),
      solicitudesAlta: this.internacionSrv.listarSolicitudesAlta()
    }).subscribe(({ camas, pacientes, solicitudesAlta }) => {
      const activos = pacientes.filter((p: PacienteInternado) => p.estado === 'activa' || p.estado === 'pendiente_alta');
      const totalDias = activos.reduce((suma, p) => suma + p.diasInternado, 0);

      this.indicadores = {
        camasTotal: camas.total,
        camasDisponibles: camas.disponibles,
        camasOcupadas: camas.ocupadas,
        camasMantenimiento: camas.mantenimiento,
        tasaOcupacion: camas.total > 0 ? camas.ocupadas / camas.total : 0,
        pacientesActivos: activos.length,
        promedioDiasEstancia: activos.length > 0 ? Math.round((totalDias / activos.length) * 10) / 10 : 0,
        pacientesLargaEstancia: activos.filter(p => p.diasInternado >= 7).length,
        solicitudesAltaPendientes: solicitudesAlta.filter((s: SolicitudAlta) => s.estadoAlta === 'pendiente').length
      };

      const mapa = new Map<string, number>();
      for (const p of activos) {
        mapa.set(p.servicio, (mapa.get(p.servicio) ?? 0) + 1);
      }
      this.porServicio = [...mapa.entries()]
        .map(([servicio, pacientes]) => ({ servicio, pacientes }))
        .sort((a, b) => b.pacientes - a.pacientes);

      this.cargando = false;
    });
  }
}
