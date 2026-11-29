import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FarmadocService } from '../../../core/services/farmadoc.service';
import { ToastService } from '../../../shared/services/toast.service';
import { DetalleMovimiento, Historial } from '../../../core/models/farmadoc.model';
import { aniosDisponibles, ESTADO_MOV, fechaCorta, OPCIONES_MES, periodo } from '../farmadoc.util';

@Component({
  standalone: false,
  selector: 'app-farmadoc-historial',
  templateUrl: './historial.page.html',
  styleUrls: ['./historial.page.scss']
})
export class HistorialPage implements OnInit {
  readonly meses = OPCIONES_MES;
  readonly anios = aniosDisponibles();
  readonly estados = ESTADO_MOV;
  readonly fechaCorta = fechaCorta;
  readonly periodo = periodo;

  cargando = true;
  historial: Historial | null = null;
  detalle: DetalleMovimiento | null = null;

  anio = new Date().getFullYear();
  mes: number | null = null;
  sucursalId: number | null = null;

  constructor(
    private farmadoc: FarmadocService,
    private toast: ToastService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    // /farmacia/historial/:id abre directamente el detalle (enlaces desde notificaciones).
    this.route.paramMap.subscribe(p => {
      const id = Number(p.get('id'));
      if (id > 0) this.abrirDetalle(id); else { this.detalle = null; this.recargar(); }
    });
  }

  recargar(): void {
    this.cargando = true;
    this.farmadoc.historial({ anio: this.anio, mes: this.mes, sucursalId: this.sucursalId }).subscribe({
      next: h => {
        this.historial = h;
        if (h.sucursal) this.sucursalId = h.sucursal.fds_id;
        this.cargando = false;
      },
      error: e => { this.cargando = false; this.toast.error(FarmadocService.mensajeError(e)); }
    });
  }

  abrirDetalle(id: number): void {
    this.cargando = true;
    this.farmadoc.detalle(id).subscribe({
      next: d => { this.detalle = d; this.cargando = false; },
      error: e => { this.cargando = false; this.toast.error(FarmadocService.mensajeError(e)); this.router.navigate(['/farmacia/historial']); }
    });
  }

  volver(): void { this.router.navigate(['/farmacia/historial']); }
}
