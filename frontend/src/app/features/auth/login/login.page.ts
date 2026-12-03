import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { LoadingController, AlertController } from '@ionic/angular';
import { AuthService } from '../../../core/services/auth.service';
import { EstablecimientoService } from '../../../core/services/establecimiento.service';
import { Establecimiento } from '../../../core/models/medico.model';
import { esSedeLaPaz } from '../../../core/utils/regional-lapaz';
import { environment } from '../../../../environments/environment';

@Component({
  standalone: false,
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss']
})
export class LoginPage implements OnInit {
  readonly esProduccion = environment.production;
  usuario = '';
  contrasena = '';
  mostrarContrasena = false;
  establecimientos: Establecimiento[] = [];
  establecimientoSeleccionado: number | null = null;
  servidorSeleccionado: number | string | null = null;
  sedesLaPaz: Establecimiento[] = [];
  otrosServidores: Establecimiento[] = [];
  readonly opcionLaPaz = 'la-paz';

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
      this.sedesLaPaz = this.establecimientos.filter(esSedeLaPaz);
      this.otrosServidores = this.establecimientos.filter(sede => !esSedeLaPaz(sede));
      if (this.establecimientos.length === 1) {
        this.elegirServidor(this.sedesLaPaz.length ? this.opcionLaPaz : this.establecimientos[0].stb_id);
      }
    });
  }

  elegirServidor(opcion: number | string): void {
    this.servidorSeleccionado = opcion;
    this.establecimientoSeleccionado = opcion === this.opcionLaPaz
      ? (this.sedesLaPaz.length === 1 ? this.sedesLaPaz[0].stb_id : null)
      : Number(opcion);
  }

  async ingresar(): Promise<void> {
    const establecimientoId = Number(this.establecimientoSeleccionado);
    const establecimiento = this.establecimientos.find(e => Number(e.stb_id) === establecimientoId);

    if (!this.usuario.trim() || !this.contrasena.trim() || !establecimiento) {
      await this.mostrarAlerta('Campos requeridos', 'Ingrese usuario, contraseña y seleccione un establecimiento');
      return;
    }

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
