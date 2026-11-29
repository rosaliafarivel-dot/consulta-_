import { Component, OnInit } from '@angular/core';
import { UtiService, MonitoreoUti } from '../../../core/services/uti.service';

@Component({ standalone: false, selector: 'app-monitoreo-uti', templateUrl: './monitoreo.page.html', styleUrls: ['./monitoreo.page.scss'] })
export class MonitoreoUtiPage implements OnInit {
  pacientes: MonitoreoUti[] = [];
  cargando = true;

  constructor(private utiService: UtiService) {}
  ngOnInit(): void { this.utiService.listarMonitoreo().subscribe(l => { this.pacientes = l; this.cargando = false; }); }

  colorSpo2(v: number): string { return v >= 95 ? 'success' : v >= 90 ? 'warning' : 'danger'; }
  colorFc(v: number): string { return v >= 60 && v <= 100 ? 'success' : 'warning'; }
  colorTemp(v: number): string { return v >= 37.5 ? 'warning' : 'success'; }
  totalAlertas(): number { return this.pacientes.reduce((acc, p) => acc + p.alertas.length, 0); }
}
