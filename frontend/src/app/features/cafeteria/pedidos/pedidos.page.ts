import { Component, OnDestroy, OnInit } from '@angular/core';
import { interval, Subscription } from 'rxjs';
import { CafeteriaService } from '../../../core/services/cafeteria.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CafEstadoVenta, CafVenta } from '../../../core/models/cafeteria.model';

/** Cola de cocina (portada de dashboardCocina.php / listarPendientes.php). */
@Component({
  standalone: false,
  selector: 'app-pedidos-caf',
  templateUrl: './pedidos.page.html',
  styleUrls: ['./pedidos.page.scss']
})
export class PedidosCafPage implements OnInit, OnDestroy {
  cargando = true;
  pedidos: CafVenta[] = [];
  private refresco?: Subscription;

  constructor(private cafService: CafeteriaService, private toast: ToastService) {}

  ngOnInit(): void {
    this.recargar();
    // Sustituye el polling manual del PHP; 15 s es suficiente para una cocina.
    this.refresco = interval(15000).subscribe(() => this.recargar(false));
  }

  ngOnDestroy(): void { this.refresco?.unsubscribe(); }

  recargar(mostrarCarga = true): void {
    if (mostrarCarga) this.cargando = true;
    this.cafService.listarPendientes().subscribe({
      next: p => { this.pedidos = p; this.cargando = false; },
      error: () => { this.cargando = false; if (mostrarCarga) this.toast.error('No se pudieron cargar los pedidos'); }
    });
  }

  mover(p: CafVenta, estado: CafEstadoVenta): void {
    this.cafService.cambiarEstado(p.vnt_id, estado).subscribe({
      next: () => { this.toast.exito(estado === 'cancelado' ? 'Pedido cancelado, stock devuelto' : 'Pedido actualizado'); this.recargar(false); },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo actualizar el pedido')
    });
  }
}
