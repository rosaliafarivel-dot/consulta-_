import { Directive, OnDestroy, OnInit, inject } from '@angular/core';
import { ToastService } from '../../shared/services/toast.service';
import { ContextoMdt, MedicinaTrabajoService } from './medicina-trabajo.service';

/** Base de las pantallas: carga al entrar y unifica guardar, avisar y recargar. */
@Directive()
export abstract class PaginaMdt implements OnInit, OnDestroy {
  protected readonly api = inject(MedicinaTrabajoService);
  protected readonly toast = inject(ToastService);
  private pedido = 0;

  cargando = true;
  guardando = false;
  error = '';

  get ctx(): ContextoMdt { return this.api.contexto as ContextoMdt; }

  protected abstract traer(): Promise<() => void>;

  ngOnInit(): void { this.cargar(); }
  ngOnDestroy(): void { this.pedido++; }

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

  /** Devuelve la respuesta, o null si no se pudo guardar. */
  protected async guardar<T>(operacion: () => Promise<T>, exito: string): Promise<T | null> {
    if (this.guardando) return null;
    this.guardando = true;
    try {
      const respuesta = await operacion();
      this.toast.exito(exito);
      return respuesta;
    } catch (err) {
      this.api.avisarError(err);
      return null;
    } finally {
      this.guardando = false;
    }
  }
}
