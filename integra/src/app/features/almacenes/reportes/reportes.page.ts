import { Component, OnInit } from '@angular/core';
import { AlmacenService } from '../../../core/services/almacen.service';

@Component({
  standalone: false,
  selector: 'app-almacenes-reportes',
  templateUrl: './reportes.page.html',
  styleUrls: ['./reportes.page.scss']
})
export class ReportesAlmacenesPage implements OnInit {
  cargando = true;
  reporte: any = null;

  constructor(private almacenService: AlmacenService) {}

  ngOnInit(): void {
    this.almacenService.obtenerReporte().subscribe(data => {
      this.reporte = data;
      this.cargando = false;
    });
  }
}
