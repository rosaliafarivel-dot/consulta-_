import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-control-personal',
  templateUrl: './control-personal.page.html',
  styleUrls: ['./control-personal.page.scss'],
  standalone: false,
})
export class ControlPersonalPage implements OnInit, OnDestroy {
  @ViewChild('cpFrame') frame?: ElementRef<HTMLIFrameElement>;
  readonly opciones = [
    ['home', 'Resumen'], ['empleados', 'Personal'], ['file', 'File y contrataciones'],
    ['contratos', 'Contratos'], ['adendas', 'Adendas'], ['vacaciones', 'Vacaciones y licencias'],
    ['bajas-medicas', 'Bajas médicas'], ['usuarios', 'Usuarios'], ['auditoria', 'Auditoría'],
  ];
  ruta = 'home';
  url?: SafeResourceUrl;
  regional = '';
  error = '';
  cargando = true;
  private consulta?: Subscription;
  private observador?: MutationObserver;
  private espera?: ReturnType<typeof setTimeout>;

  constructor(private sanitizer: DomSanitizer, private route: ActivatedRoute) {}

  ngOnInit(): void {
    window.addEventListener('message', this.mensaje);
    this.observador = new MutationObserver(() => this.enviar({ type: 'integra-theme', theme: this.tema() }));
    for (const nodo of [document.body, document.documentElement]) {
      this.observador.observe(nodo, { attributes: true, attributeFilter: ['class'] });
    }
    this.consulta = this.route.queryParamMap.subscribe(params => {
      this.ruta = this.opciones.find(([ruta]) => ruta === params.get('ruta'))?.[0] || 'home';
      if (!this.url || this.error || this.cargando) this.abrir();
      else this.enviar({ type: 'integra-nav', ruta: this.ruta });
    });
  }

  seleccionar(ruta: string): void {
    if (!this.cargando && !this.error && this.route.snapshot.queryParamMap.get('ruta') === ruta) {
      this.enviar({ type: 'integra-nav', ruta });
    }
  }

  abrir(): void {
    clearTimeout(this.espera);
    this.error = '';
    this.cargando = true;
    this.regional = '';
    sessionStorage.setItem('cp_integra', '1');
    this.url = this.sanitizer.bypassSecurityTrustResourceUrl(
      '/personal-app/' + this.ruta + '?embed=1&theme=' + this.tema()
    );
    this.espera = setTimeout(() => {
      this.error = 'No respondió el servicio de Control de personal. Compruebe que esté iniciado.';
      this.url = undefined;
      this.cargando = false;
    }, 20000);
  }

  private mensaje = (evento: MessageEvent) => {
    if (evento.origin !== location.origin || evento.source !== this.frame?.nativeElement.contentWindow) return;
    const datos = evento.data;
    if (datos?.type === 'cp-ruta') {
      this.ruta = this.opciones.find(([ruta]) => ruta === datos.ruta)?.[0] || this.ruta;
      return;
    }
    if (datos?.type === 'cp-error') {
      this.error = datos.mensaje || 'No se pudo abrir Control de personal.';
      this.url = undefined;
    } else if (datos?.type === 'cp-state' && datos.loggedIn) {
      this.regional = datos.regional;
    } else return;
    clearTimeout(this.espera);
    this.cargando = false;
  };

  private enviar(datos: object): void {
    this.frame?.nativeElement.contentWindow?.postMessage(datos, location.origin);
  }

  private tema(): string {
    return document.querySelector('.ion-palette-dark') ? 'dark' : 'light';
  }

  ngOnDestroy(): void {
    clearTimeout(this.espera);
    window.removeEventListener('message', this.mensaje);
    this.consulta?.unsubscribe();
    this.observador?.disconnect();
  }
}
