import { Component, OnInit } from '@angular/core';
import {
  ApiTokenService, CatalogoEndpoints, EndpointInterop
} from '../../../core/services/api-token.service';
import { ToastService } from '../../../shared/services/toast.service';

interface GrupoEndpoints {
  nombre: string;
  endpoints: EndpointInterop[];
}

/**
 * Referencia de la API de interoperabilidad: qué endpoints hay, qué parámetros
 * toman, qué devuelven y con qué permiso.
 *
 * El catálogo lo arma el backend al lado de las rutas, y una prueba lo compara
 * contra el router real. Acá no se repite nada: si se escribieran los endpoints
 * en el cliente habría dos verdades, y la del cliente envejecería primero.
 */
@Component({
  standalone: false,
  selector: 'app-endpoints',
  templateUrl: './endpoints.page.html',
  styleUrls: ['./endpoints.page.scss']
})
export class EndpointsPage implements OnInit {
  cargando = true;
  catalogo: CatalogoEndpoints | null = null;
  grupos: GrupoEndpoints[] = [];

  /** Qué endpoint está desplegado. Uno por vez: la referencia se lee de a uno. */
  abierto: string | null = null;
  /** Qué pestaña del endpoint abierto se está viendo. */
  vista: 'respuesta' | 'curl' = 'respuesta';

  filtro = '';

  constructor(private apiTokenService: ApiTokenService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.apiTokenService.endpoints().subscribe({
      next: catalogo => {
        this.catalogo = catalogo;
        this.grupos = this.agrupar(catalogo.endpoints);
        this.cargando = false;
      },
      error: err => {
        this.cargando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo cargar la referencia de la API');
      }
    });
  }

  /** Agrupa conservando el orden en que vinieron, que es el del catálogo. */
  private agrupar(endpoints: EndpointInterop[]): GrupoEndpoints[] {
    const grupos: GrupoEndpoints[] = [];
    for (const e of endpoints) {
      let grupo = grupos.find(g => g.nombre === e.grupo);
      if (!grupo) { grupo = { nombre: e.grupo, endpoints: [] }; grupos.push(grupo); }
      grupo.endpoints.push(e);
    }
    return grupos;
  }

  get gruposVisibles(): GrupoEndpoints[] {
    const busqueda = this.filtro.trim().toLowerCase();
    if (!busqueda) return this.grupos;
    return this.grupos
      .map(g => ({
        nombre: g.nombre,
        endpoints: g.endpoints.filter(e =>
          e.ruta.toLowerCase().includes(busqueda)
          || e.resumen.toLowerCase().includes(busqueda)
          || (e.scope ?? '').toLowerCase().includes(busqueda))
      }))
      .filter(g => g.endpoints.length > 0);
  }

  clave(e: EndpointInterop): string {
    return `${e.metodo} ${e.ruta}`;
  }

  alternar(e: EndpointInterop): void {
    const k = this.clave(e);
    this.abierto = this.abierto === k ? null : k;
    this.vista = 'respuesta';
  }

  estaAbierto(e: EndpointInterop): boolean {
    return this.abierto === this.clave(e);
  }

  parametrosDe(e: EndpointInterop, en: 'ruta' | 'query'): EndpointInterop['parametros'] {
    return e.parametros.filter(p => p.en === en);
  }

  /** Dos espacios de sangría: cabe más en pantalla y se sigue leyendo. */
  comoJson(valor: unknown): string {
    return JSON.stringify(valor, null, 2);
  }

  rutaCompleta(e: EndpointInterop): string {
    return `${this.catalogo?.base ?? ''}${e.ruta}`;
  }

  copiar(texto: string, queEs: string): void {
    navigator.clipboard.writeText(texto).then(
      () => this.toastService.exito(`${queEs} copiado`),
      () => this.toastService.error('No se pudo copiar: selecciónelo y cópielo a mano')
    );
  }
}
