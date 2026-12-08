import { ChangeDetectorRef, Component, OnInit, ViewChild, inject } from '@angular/core';
import { ThemeService } from '../../../core/services/theme.service';
import { Router } from '@angular/router';
import { AlertController, IonSelect, LoadingController } from '@ionic/angular';
import { AuthService } from '../../../core/services/auth.service';
import { EstablecimientoService } from '../../../core/services/establecimiento.service';
import { Establecimiento } from '../../../core/models/medico.model';
import { environment } from '../../../../environments/environment';

@Component({
  standalone: false,
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss']
})
export class LoginPage implements OnInit {
  readonly tema = inject(ThemeService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly authService = inject(AuthService);
  private readonly establecimientoService = inject(EstablecimientoService);
  private readonly router = inject(Router);
  private readonly loadingCtrl = inject(LoadingController);
  private readonly alertCtrl = inject(AlertController);

  @ViewChild('selectorSede') selectorSede?: IonSelect;

  readonly esProduccion = environment.production;
  usuario = '';
  contrasena = '';
  mostrarContrasena = false;
  establecimientos: Establecimiento[] = [];
  establecimientoSeleccionado: number | null = null;
  cargandoEstablecimientos = true;
  errorEstablecimientos = false;

  ngOnInit(): void {
    this.cargandoEstablecimientos = true;
    this.errorEstablecimientos = false;
    this.establecimientoService.listarEstablecimientosParaLogin().subscribe({
      next: lista => {
        this.establecimientos = lista.filter(e => e.stb_estado === 'activo');
        // Un servidor con una sola sede no requiere elegirla manualmente.
        this.establecimientoSeleccionado = this.establecimientos.length === 1
          ? this.establecimientos[0].stb_id : null;
        this.cargandoEstablecimientos = false;
      },
      error: () => {
        this.establecimientos = [];
        this.establecimientoSeleccionado = null;
        this.cargandoEstablecimientos = false;
        this.errorEstablecimientos = true;
      }
    });
  }

  seleccionarEstablecimientoDesdeMapa(establecimientoId: number): void {
    const existe = this.establecimientos.some(e => e.stb_id === establecimientoId && e.stb_estado === 'activo');
    if (!existe) return;
    this.establecimientoSeleccionado = establecimientoId;
    if (this.selectorSede) {
      this.selectorSede.value = establecimientoId;
    }
    this.cdr.detectChanges();
  }

  get establecimientoActual(): Establecimiento | undefined {
    if (this.establecimientoSeleccionado === null) return undefined;
    return this.establecimientos.find(e => e.stb_id === this.establecimientoSeleccionado);
  }

  get etiquetaEstablecimientoSeleccionado(): string | undefined {
    const est = this.establecimientoActual;
    return est ? `${est.stb_nombre} — ${est.stb_ciudad}` : undefined;
  }

  async ingresar(): Promise<void> {
    if (!this.usuario.trim() || !this.contrasena.trim() || !this.establecimientoSeleccionado) {
      await this.mostrarAlerta('Campos requeridos', 'Ingrese usuario, contraseña y seleccione un establecimiento');
      return;
    }

    const establecimiento = this.establecimientoActual;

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
