import { Directive, OnDestroy, OnInit, inject } from '@angular/core';
import { Subscription, distinctUntilChanged, filter, map } from 'rxjs';
import { ConfirmService } from '../../shared/services/confirm.service';
import { ToastService } from '../../shared/services/toast.service';
import { AlmacenesPruebaService, ContextoAlp } from './almacenes-prueba.service';

/** Base de las pantallas: carga al entrar y cada vez que cambia la gestión, y unifica guardar, avisar y recargar. */
@Directive()
export abstract class PaginaAlp implements OnInit, OnDestroy {
  protected readonly api = inject(AlmacenesPruebaService);
  protected readonly toast = inject(ToastService);
  protected readonly confirmar = inject(ConfirmService);
  private suscripcion?: Subscription;
  private pedido = 0;

  cargando = true;
  guardando = false;
  error = '';

  get ctx(): ContextoAlp { return this.api.contexto as ContextoAlp; }
  /** Puede registrar cambios de inventario en la gestión elegida. */
  get opera(): boolean { return this.ctx.permisos.operar && this.ctx.editable; }

  protected abstract traer(): Promise<() => void>;

  ngOnInit(): void {
    this.suscripcion = this.api.contexto$.pipe(filter(Boolean), map(c => c.gestion), distinctUntilChanged()).subscribe(() => this.cargar());
  }

  ngOnDestroy(): void { this.suscripcion?.unsubscribe(); this.pedido++; }

  /** Solo se aplica la respuesta del último pedido, aunque lleguen desordenadas. */
  async cargar(): Promise<void> {
    const actual = ++this.pedido;
    this.cargando = true;
    this.error = '';
    try {
      const aplicar = await this.traer();
      if (actual === this.pedido) aplicar();
    } catch (err) {
      if (actual === this.pedido) this.error = this.api.mensajeDe(err);
    } finally {
      if (actual === this.pedido) this.cargando = false;
    }
  }

  protected async guardar(operacion: () => Promise<unknown>, exito: string): Promise<boolean> {
    if (this.guardando) return false;
    this.guardando = true;
    try {
      const respuesta = await operacion() as { mensaje?: string } | undefined;
      this.toast.exito(respuesta?.mensaje ?? exito);
      await Promise.all([this.cargar(), this.api.refrescar()]);
      return true;
    } catch (err) {
      this.api.avisarError(err);
      return false;
    } finally {
      this.guardando = false;
    }
  }
}
