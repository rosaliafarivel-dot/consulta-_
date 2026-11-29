import { Component, OnInit } from '@angular/core';
import { FarmaciaService } from '../../../core/services/farmacia.service';

@Component({
  standalone: false,
  selector: 'app-farmacia-reportes',
  templateUrl: './reportes.page.html',
  styleUrls: ['./reportes.page.scss']
})
export class ReportesFarmaciaPage implements OnInit {
  cargando = true;
  reporte: any = null;

  constructor(private farmaciaService: FarmaciaService) {}

  ngOnInit(): void {
    this.farmaciaService.obtenerReporte().subscribe(data => {
      this.reporte = data;
      this.cargando = false;
    });
  }
}
