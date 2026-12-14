import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-control-personal',
  templateUrl: './control-personal.page.html',
  styleUrls: ['./control-personal.page.scss'],
  standalone: false,
})
export class ControlPersonalPage implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('cpFrame') cpFrame?: ElementRef<HTMLIFrameElement>;

  private readonly origin = 'http://localhost:4200';
  readonly controlPersonalUrlRaw = this.origin;
  controlPersonalUrl: SafeResourceUrl;

  private currentRuta = 'home';
  private initialLoaded = false;
  private routeSub?: Subscription;
  private themeObserver?: MutationObserver;

  cpLoggedIn = false;
  cpUsuario = '';
  cpRol = '';
  cpRegional = '';
  cpIsGestor = false;
  cpRegionalId: number | null = null;
  cpRegionales: Array<{ id: number; nombre: string }> = [];

  private readonly messageListener = (event: MessageEvent) => {
    if (event.origin !== this.origin) return;
    const data = event.data;
    if (!data || data.type !== 'cp-state') return;

    this.cpLoggedIn = Boolean(data.loggedIn);
    if (this.cpLoggedIn) {
      this.cpUsuario = data.usuario || '';
      this.cpRol = data.rol || '';
      this.cpRegional = data.regional || '';
      this.cpIsGestor = Boolean(data.isGestor);
      this.cpRegionalId = data.regionalId != null ? Number(data.regionalId) : null;
      this.cpRegionales = Array.isArray(data.regionales) ? data.regionales : [];
    } else {
      this.cpUsuario = '';
      this.cpRol = '';
      this.cpRegional = '';
      this.cpIsGestor = false;
      this.cpRegionalId = null;
      this.cpRegionales = [];
    }
  };

  constructor(
    private sanitizer: DomSanitizer,
    private route: ActivatedRoute
  ) {
    const rutaInicial = this.sanitizeRuta(this.route.snapshot.queryParamMap.get('ruta'));
    this.currentRuta = rutaInicial;
    const url = `${this.origin}/${rutaInicial}?embed=1&theme=${this.getCurrentTheme()}`;
    this.controlPersonalUrl = this.sanitizer.bypassSecurityTrustResourceUrl(url);
  }

  ngOnInit(): void {
    window.addEventListener('message', this.messageListener);
    this.routeSub = this.route.queryParamMap.subscribe((params) => {
      const ruta = this.sanitizeRuta(params.get('ruta'));
      this.currentRuta = ruta;
      if (this.initialLoaded) {
        this.postToFrame({ type: 'integra-nav', ruta });
      }
    });
  }

  ngAfterViewInit(): void {
    this.themeObserver = new MutationObserver(() => {
      this.postToFrame({ type: 'integra-theme', theme: this.getCurrentTheme() });
    });
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    this.themeObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['class'],
    });
  }

  ngOnDestroy(): void {
    window.removeEventListener('message', this.messageListener);
    this.routeSub?.unsubscribe();
    this.themeObserver?.disconnect();
  }

  onFrameLoad(): void {
    this.initialLoaded = true;
    this.postToFrame({ type: 'integra-theme', theme: this.getCurrentTheme() });
    this.postToFrame({ type: 'integra-request-state' });
  }

  cerrarSesionCp(): void {
    this.postToFrame({ type: 'integra-logout' });
  }

  irCambiarPassword(): void {
    this.postToFrame({ type: 'integra-nav', ruta: 'cambiar-password' });
  }

  onRegionalChange(event: Event): void {
    const value = Number((event.target as HTMLSelectElement).value);
    if (!Number.isNaN(value) && value > 0) {
      this.cpRegionalId = value;
      this.postToFrame({ type: 'integra-regional', regionalId: value });
    }
  }

  recargarFrame(): void {
    const el = this.cpFrame?.nativeElement;
    if (el) {
      el.src = `${this.origin}/${this.currentRuta}?embed=1&theme=${this.getCurrentTheme()}`;
    }
  }

  private getCurrentTheme(): 'dark' | 'light' {
    const isDark =
      document.documentElement.classList.contains('ion-palette-dark') ||
      document.body.classList.contains('ion-palette-dark');
    return isDark ? 'dark' : 'light';
  }

  private sanitizeRuta(raw: string | null): string {
    const clean = (raw || 'home').replace(/^\/+/, '').trim();
    return clean || 'home';
  }

  private postToFrame(payload: Record<string, unknown>): void {
    const win = this.cpFrame?.nativeElement?.contentWindow;
    if (win) {
      win.postMessage(payload, this.origin);
    }
  }
}
