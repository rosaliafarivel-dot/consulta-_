import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { LoadingController, AlertController } from '@ionic/angular';
import { AuthService } from '../../../core/services/auth.service';
import { EstablecimientoService } from '../../../core/services/establecimiento.service';
import { ThemeService } from '../../../core/services/theme.service';
import { Establecimiento } from '../../../core/models/medico.model';
import { environment } from '../../../../environments/environment';

@Component({
  standalone: false,
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss']
})
export class LoginPage implements OnInit {
  readonly theme = inject(ThemeService);
  readonly esProduccion = environment.production;
  usuario = '';
  contrasena = '';
  mostrarContrasena = false;
  establecimientos: Establecimiento[] = [];
  establecimientoSeleccionado: number | null = null;

  constructor(
    private authService: AuthService,
    private establecimientoService: EstablecimientoService,
    private router: Router,
    private loadingCtrl: LoadingController,
    private alertCtrl: AlertController
  ) {}

  ngOnInit(): void {
    this.establecimientoService.listarEstablecimientosParaLogin().subscribe(lista => {
      this.establecimientos = lista.filter(e => e.stb_estado === 'activo');
      // Un servidor con una sola sede no requiere elegirla manualmente.
      this.establecimientoSeleccionado = this.establecimientos.length === 1
        ? this.establecimientos[0].stb_id : null;
    });
  }

  async ingresar(): Promise<void> {
    if (!this.usuario.trim() || !this.contrasena.trim() || !this.establecimientoSeleccionado) {
      await this.mostrarAlerta('Campos requeridos', 'Ingrese usuario, contraseña y seleccione un establecimiento');
      return;
    }

    const establecimiento = this.establecimientos.find(e => e.stb_id === this.establecimientoSeleccionado);

    const loading = await this.loadingCtrl.create({ message: 'Verificando credenciales...' });
    await loading.present();

    this.authService.iniciarSesion(this.usuario, this.contrasena, establecimiento).subscribe({
      next: async () => {
        await loading.dismiss();
        await this.router.navigateByUrl('/landing', { replaceUrl: true });
      },
      error: async (error) => {
        await loading.dismiss();
        await this.mostrarAlerta('Acceso denegado', error?.error?.error?.message || 'Usuario o contraseña incorrectos');
      }
    });
  }

  alternarContrasena(): void {
    this.mostrarContrasena = !this.mostrarContrasena;
  }

  private async mostrarAlerta(titulo: string, mensaje: string): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: titulo,
      message: mensaje,
      buttons: ['Aceptar']
    });
    await alert.present();
  }
}
