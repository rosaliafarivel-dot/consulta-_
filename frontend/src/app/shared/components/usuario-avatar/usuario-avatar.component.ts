import { Component, Input, OnChanges, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { UsuarioFotoService } from '../../../core/services/usuario-foto.service';

/**
 * Avatar de un usuario: su foto de perfil si la tiene y, si no, sus iniciales.
 * `version` (srs_foto_version) hace que se vuelva a bajar cuando la foto cambia.
 */
@Component({
  standalone: false,
  selector: 'app-usuario-avatar',
  template: `
    <span class="avatar" [style.width.px]="tamano" [style.height.px]="tamano" [style.fontSize.px]="tamano * 0.38">
      <img *ngIf="url" class="avatar__img" [src]="url" alt="" />
      <span *ngIf="!url" class="avatar__iniciales" aria-hidden="true">{{ iniciales }}</span>
    </span>
  `,
  styles: [`
    :host { display: inline-flex; flex: 0 0 auto; }
    .avatar {
      display: inline-flex; align-items: center; justify-content: center;
      border-radius: 50%; overflow: hidden;
      background: var(--brand-primary); color: var(--text-on-brand, #fff);
      font-weight: var(--fw-bold);
    }
    .avatar__img { width: 100%; height: 100%; object-fit: cover; display: block; }
  `]
})
export class UsuarioAvatarComponent implements OnInit, OnChanges, OnDestroy {
  @Input() usuarioId: number | null = null;
  @Input() iniciales = '?';
  @Input() tieneFoto: boolean | null | undefined = false;
  @Input() version: number | null | undefined = null;
  @Input() tamano = 40;

  url: string | null = null;
  private pedido?: Subscription;
  private avisos?: Subscription;

  constructor(private fotos: UsuarioFotoService) {}

  ngOnInit(): void {
    // Si la foto cambia en otro lado (p. ej. el propio usuario la sube), se vuelve a pedir.
    this.avisos = this.fotos.cambios$.subscribe(id => {
      if (id === this.usuarioId) this.cargar();
    });
  }

  ngOnChanges(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    this.pedido?.unsubscribe();
    this.avisos?.unsubscribe();
  }

  private cargar(): void {
    this.pedido?.unsubscribe();
    this.url = null;
    if (!this.tieneFoto || !this.usuarioId) return;
    this.pedido = this.fotos.obtenerUrl(this.usuarioId, this.version ?? null).subscribe(url => (this.url = url));
  }
}
