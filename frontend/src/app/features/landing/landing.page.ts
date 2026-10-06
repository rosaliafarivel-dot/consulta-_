import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { Modulo } from '../../core/models/modulo.model';
import { SesionUsuario } from '../../core/models/usuario.model';
import { AuthService } from '../../core/services/auth.service';
import { ModuloService } from '../../core/services/modulo.service';
import { GrupoModulos, agruparModulos, estadoInicialAcordeon } from '../../core/utils/agrupar-modulos';
import { environment } from '../../../environments/environment';

@Component({
  standalone: false,
  selector: 'app-landing',
  templateUrl: './landing.page.html',
  styleUrls: ['./landing.page.scss']
})
export class LandingPage implements OnInit {
  sesion: SesionUsuario | null = null;
  modulos: Modulo[] = [];
  grupos: GrupoModulos[] = [];
  gruposExpandido: Record<string, boolean> = {};
  fechaActual = new Date();
  readonly esProduccion = environment.production;

  constructor(
    private authService: AuthService,
    private moduloService: ModuloService,
    private router: Router,
    private alertCtrl: AlertController
  ) {}

  ngOnInit(): void {
    this.sesion = this.authService.obtenerSesion();
    if (this.sesion) this.cargarModulos();
  }

  private cargarModulos(): void {
    const rolId = this.sesion!.usuario.srs_rol_id;
    this.moduloService.obtenerModulosPorRol(rolId).subscribe(modulos => {
      this.modulos = modulos;
      this.grupos = agruparModulos(modulos);
      this.gruposExpandido = estadoInicialAcordeon(this.grupos);
    });
  }

  alternarGrupo(nombreGrupo: string): void {
    this.gruposExpandido[nombreGrupo] = !this.gruposExpandido[nombreGrupo];
  }

  accederModulo(modulo: Modulo): void {
    this.router.navigateByUrl(modulo.mdl_ruta);
  }

  async confirmarCerrarSesion(): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Cerrar Sesión',
      message: '¿Está seguro de que desea cerrar la sesión?',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Salir',
          handler: () => {
            this.authService.cerrarSesion();
            this.router.navigateByUrl('/login', { replaceUrl: true });
          }
        }
      ]
    });
    await alert.present();
  }

  get nombreCompleto(): string {
    if (!this.sesion) return '';
    const u = this.sesion.usuario;
    return `${u.srs_nombre} ${u.srs_apellido}`.trim();
  }

  get iniciales(): string {
    const nombre = this.nombreCompleto;
    if (!nombre) return 'IN';
    return nombre.split(/\s+/).slice(0, 2).map(parte => parte[0]).join('').toUpperCase();
  }
}
