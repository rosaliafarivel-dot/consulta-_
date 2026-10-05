import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { FarmadocService } from '../../../core/services/farmadoc.service';
import { ToastService } from '../../../shared/services/toast.service';
import { FarmadocNotificacion } from '../../../core/models/farmadoc.model';

@Component({
  standalone: false,
  selector: 'app-farmadoc-notificaciones',
  templateUrl: './notificaciones.page.html',
  styleUrls: ['./notificaciones.page.scss']
})
export class NotificacionesFarmadocPage implements OnInit {
  cargando = true;
  noLeidas = 0;
  notificaciones: FarmadocNotificacion[] = [];

  constructor(private farmadoc: FarmadocService, private toast: ToastService, private router: Router) {}

  ngOnInit(): void { this.recargar(); }

  recargar(): void {
    this.cargando = true;
    this.farmadoc.listarNotificaciones().subscribe({
      next: r => { this.noLeidas = r.no_leidas; this.notificaciones = r.notificaciones; this.cargando = false; },
      error: e => { this.cargando = false; this.toast.error(FarmadocService.mensajeError(e)); }
    });
  }

  abrir(n: FarmadocNotificacion): void {
    const ir = () => { if (n.fdn_url_destino) this.router.navigateByUrl(n.fdn_url_destino); };
    if (n.fdn_leida) { ir(); return; }
    this.farmadoc.marcarLeida(n.fdn_id).subscribe({ next: () => { n.fdn_leida = true; this.noLeidas = Math.max(0, this.noLeidas - 1); ir(); }, error: () => ir() });
  }

  marcarTodas(): void {
    this.farmadoc.marcarTodasLeidas().subscribe({
      next: () => { this.notificaciones.forEach(n => (n.fdn_leida = true)); this.noLeidas = 0; },
      error: e => this.toast.error(FarmadocService.mensajeError(e))
    });
  }
}
