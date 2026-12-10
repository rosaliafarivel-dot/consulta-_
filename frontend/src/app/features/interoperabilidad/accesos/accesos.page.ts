import { Component, OnInit } from '@angular/core';
import { AccesoApi, ApiToken, ApiTokenService } from '../../../core/services/api-token.service';
import { ToastService } from '../../../shared/services/toast.service';

/**
 * Bitácora de la API de interoperabilidad.
 *
 * Muestra también los rechazos (401, 403, 429), no sólo las llamadas que
 * salieron bien: un token probando rutas que no le tocan es justamente lo que
 * hay que poder ver.
 */
@Component({
  standalone: false,
  selector: 'app-accesos',
  templateUrl: './accesos.page.html',
  styleUrls: ['./accesos.page.scss']
})
export class AccesosPage implements OnInit {
  cargando = true;
  accesos: AccesoApi[] = [];
  tokens: ApiToken[] = [];

  filtro: { tokenId: number | null; soloRechazos: boolean; desde: string | null; hasta: string | null } = {
    tokenId: null, soloRechazos: false, desde: null, hasta: null
  };

  constructor(private apiTokenService: ApiTokenService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.apiTokenService.listar().subscribe({
      next: tokens => { this.tokens = tokens; this.cargar(); },
      error: () => this.cargar()   // la bitácora se puede ver aunque falle el listado
    });
  }

  cargar(): void {
    this.cargando = true;
    this.apiTokenService.accesos({
      tokenId: this.filtro.tokenId ?? undefined,
      desde: this.filtro.desde ?? undefined,
      hasta: this.filtro.hasta ?? undefined
    }).subscribe({
      next: accesos => { this.accesos = accesos; this.cargando = false; },
      error: err => {
        this.cargando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo cargar la bitácora');
      }
    });
  }

  limpiar(): void {
    this.filtro = { tokenId: null, soloRechazos: false, desde: null, hasta: null };
    this.cargar();
  }

  /**
   * El filtro de rechazos se resuelve acá y no en el servidor porque "rechazo"
   * son varios status (401, 403, 429) y el endpoint filtra por uno solo.
   */
  get visibles(): AccesoApi[] {
    return this.filtro.soloRechazos ? this.accesos.filter(a => a.aac_status >= 400) : this.accesos;
  }

  claseStatus(status: number): string {
    if (status < 300) return 'estado-enviado';
    if (status < 500) return 'estado-pendiente';
    return 'estado-fallido';
  }
}
