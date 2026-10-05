import { Component, ElementRef, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription, interval } from 'rxjs';
import { CafeteriaService } from '../../../core/services/cafeteria.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CafNotificacion } from '../../../core/models/cafeteria.model';

/**
 * Campana de notificaciones de la cafetería (pedidos nuevos, stock bajo).
 * Consulta solo un contador cada 30 s (y solo con la pestaña visible); la lista
 * se carga al abrir el panel. Las alertas son por rol, no por usuario.
 */
@Component({
  standalone: false,
  selector: 'app-notificaciones-caf',
  templateUrl: './notificaciones.component.html',
  styleUrls: ['./notificaciones.component.scss']
})
export class NotificacionesCafComponent implements OnInit, OnDestroy {
  private static readonly INTERVALO_MS = 30000;

  abierto = false;
  cargando = false;
  noLeidas = 0;
  lista: CafNotificacion[] = [];
  private refresco?: Subscription;

  constructor(
    private cafService: CafeteriaService,
    private toast: ToastService,
    private router: Router,
    private host: ElementRef<HTMLElement>
  ) {}

  ngOnInit(): void {
    this.actualizarContador();
    this.refresco = interval(NotificacionesCafComponent.INTERVALO_MS).subscribe(() => {
      if (typeof document !== 'undefined' && document.hidden) { return; }
      this.actualizarContador();
      if (this.abierto) { this.cargarLista(false); }
    });
  }

  ngOnDestroy(): void { this.refresco?.unsubscribe(); }

  /** Cierra el panel al hacer clic fuera de la campana. */
  @HostListener('document:click', ['$event'])
  alHacerClic(ev: Event): void {
    if (this.abierto && !this.host.nativeElement.contains(ev.target as Node)) { this.abierto = false; }
  }

  @HostListener('document:keydown.escape')
  alEscape(): void { this.abierto = false; }

  get insignia(): string { return this.noLeidas > 99 ? '99+' : String(this.noLeidas); }

  private actualizarContador(): void {
    // Silencioso: un fallo de red momentáneo no debe llenar la pantalla de errores.
    this.cafService.contarNotificaciones().subscribe({ next: r => this.noLeidas = r.no_leidas, error: () => {} });
  }

  alternar(): void {
    this.abierto = !this.abierto;
    if (this.abierto) { this.cargarLista(true); }
  }

  private cargarLista(mostrarCarga: boolean): void {
    if (mostrarCarga) { this.cargando = true; }
    this.cafService.listarNotificaciones().subscribe({
      next: l => { this.lista = l; this.noLeidas = l.length; this.cargando = false; },
      error: () => { this.cargando = false; if (mostrarCarga) { this.toast.error('No se pudieron cargar las notificaciones'); } }
    });
  }

  icono(tipo: string): string {
    const iconos: Record<string, string> = {
      pedido_nuevo: 'restaurant-outline', stock_bajo: 'warning-outline',
      pedido_listo: 'checkmark-done-outline', pedido_cancelado: 'close-circle-outline'
    };
    return iconos[tipo] ?? 'notifications-outline';
  }

  /**
   * Pantalla a la que lleva cada alerta (null = solo se marca como leída).
   * «Listo» y «cancelado» no llevan a Pedidos: esos pedidos ya salieron de la cola.
   */
  private destino(tipo: string): string | null {
    return tipo === 'pedido_nuevo' ? '/cafeteria/pedidos' : tipo === 'stock_bajo' ? '/cafeteria/inventario' : null;
  }

  hace(fecha: string): string {
    const min = Math.floor((Date.now() - new Date(fecha).getTime()) / 60000);
    if (min < 1) { return 'ahora'; }
    if (min < 60) { return `hace ${min} min`; }
    const h = Math.floor(min / 60);
    return h < 24 ? `hace ${h} h` : `hace ${Math.floor(h / 24)} d`;
  }

  abrirNotificacion(n: CafNotificacion): void {
    this.cafService.marcarNotificacionLeida(n.ntc_id).subscribe({
      next: () => {
        this.lista = this.lista.filter(x => x.ntc_id !== n.ntc_id);
        this.noLeidas = Math.max(0, this.noLeidas - 1);
      },
      error: () => this.toast.error('No se pudo marcar como leída')
    });
    const ruta = this.destino(n.ntc_tipo);
    if (ruta) { this.abierto = false; this.router.navigateByUrl(ruta); }
  }

  marcarTodas(): void {
    this.cafService.marcarNotificacionesLeidas().subscribe({
      next: () => { this.lista = []; this.noLeidas = 0; },
      error: () => this.toast.error('No se pudieron marcar como leídas')
    });
  }
}
