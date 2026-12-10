import { Component, OnInit } from '@angular/core';
import {
  AccesoApi, ApiToken, ApiTokenService, CatalogoApiTokens, DatosEmision, TipoApiToken
} from '../../../core/services/api-token.service';
import { PadronService } from '../../../core/services/padron.service';
import { Empresa } from '../../../core/models/persona.model';
import { ToastService } from '../../../shared/services/toast.service';

/**
 * Emisión y revocación de los tokens de la API de interoperabilidad.
 *
 * El token en claro existe UNA sola vez, en la respuesta de emitir o rotar: lo
 * que queda guardado es el hash. Por eso la pantalla lo muestra en un panel
 * aparte que el operador tiene que cerrar a mano, en vez de en un aviso que se
 * desvanece solo.
 */
@Component({
  standalone: false,
  selector: 'app-tokens',
  templateUrl: './tokens.page.html',
  styleUrls: ['./tokens.page.scss']
})
export class TokensPage implements OnInit {
  cargando = true;
  guardando = false;
  procesando: number | null = null;

  tokens: ApiToken[] = [];
  catalogo: CatalogoApiTokens | null = null;
  empresas: Empresa[] = [];

  /** Sólo los activos, salvo que se pida ver todo. */
  mostrarRevocados = false;

  formAbierto = false;
  form: {
    consumidor: string;
    perfil: string;
    tipo: TipoApiToken;
    empresaId: number | null;
    scopes: string[];
    expiraEn: string | null;
    notas: string;
  } = this.formVacio();

  /** El token recién emitido, para copiarlo. Null cuando no hay nada que mostrar. */
  recienEmitido: ApiToken | null = null;

  constructor(
    private apiTokenService: ApiTokenService,
    private padronService: PadronService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  private formVacio() {
    return {
      consumidor: '', perfil: '', tipo: 'institucional' as TipoApiToken,
      empresaId: null as number | null, scopes: [] as string[],
      expiraEn: null as string | null, notas: ''
    };
  }

  private cargar(): void {
    this.cargando = true;
    this.apiTokenService.catalogo().subscribe({
      next: catalogo => { this.catalogo = catalogo; this.cargarTokens(); },
      error: err => this.fallo(err, 'No se pudo cargar el catálogo de permisos')
    });
  }

  private cargarTokens(): void {
    this.apiTokenService.listar().subscribe({
      next: tokens => { this.tokens = tokens; this.cargarEmpresas(); },
      error: err => this.fallo(err, 'No se pudieron cargar los tokens')
    });
  }

  private cargarEmpresas(): void {
    this.padronService.listarEmpresas().subscribe({
      next: empresas => { this.empresas = empresas; this.cargando = false; },
      error: err => this.fallo(err, 'No se pudo cargar la lista de empresas')
    });
  }

  private fallo(err: unknown, porDefecto: string): void {
    this.cargando = false;
    this.guardando = false;
    this.procesando = null;
    const mensaje = (err as { error?: { error?: { message?: string } } })?.error?.error?.message;
    this.toastService.error(mensaje ?? porDefecto);
  }

  get tokensVisibles(): ApiToken[] {
    return this.mostrarRevocados ? this.tokens : this.tokens.filter(t => t.atk_estado === 'activo');
  }

  descripcionScope(codigo: string): string {
    return this.catalogo?.scopes.find(s => s.codigo === codigo)?.descripcion ?? codigo;
  }

  // ── Emisión ───────────────────────────────────────────────────────

  abrirFormulario(): void {
    this.form = this.formVacio();
    this.formAbierto = true;
  }

  cerrarFormulario(): void {
    this.formAbierto = false;
  }

  /** Al elegir un perfil se proponen sus scopes; después se pueden recortar. */
  perfilElegido(): void {
    const perfil = this.catalogo?.perfiles.find(p => p.codigo === this.form.perfil);
    if (!perfil) return;
    this.form.tipo = perfil.tipo;
    this.form.scopes = [...perfil.scopes];
    if (perfil.tipo !== 'empresa') this.form.empresaId = null;
  }

  alternarScope(codigo: string): void {
    this.form.scopes = this.form.scopes.includes(codigo)
      ? this.form.scopes.filter(s => s !== codigo)
      : [...this.form.scopes, codigo];
  }

  get formValido(): boolean {
    if (!this.form.consumidor.trim()) return false;
    if (this.form.scopes.length === 0) return false;
    // Un token de empresa SIN empresa es el caso que el backend rechaza con 403:
    // no tendría a qué acotarse. Se corta antes de llegar ahí.
    if (this.form.tipo === 'empresa' && !this.form.empresaId) return false;
    return true;
  }

  emitir(): void {
    if (!this.formValido) return;
    this.guardando = true;

    const datos: DatosEmision = {
      atk_consumidor: this.form.consumidor.trim(),
      atk_tipo: this.form.tipo,
      atk_scopes: this.form.scopes,
      atk_expira_en: this.form.expiraEn || null,
      atk_notas: this.form.notas.trim() || null
    };
    if (this.form.tipo === 'empresa') datos.atk_empresa_id = this.form.empresaId;

    this.apiTokenService.emitir(datos).subscribe({
      next: token => {
        this.guardando = false;
        this.formAbierto = false;
        this.recienEmitido = token;
        this.tokens = [token, ...this.tokens];
        this.toastService.exito('Token emitido');
      },
      error: err => this.fallo(err, 'No se pudo emitir el token')
    });
  }

  // ── Revocar y rotar ───────────────────────────────────────────────

  revocar(token: ApiToken): void {
    this.procesando = token.atk_id;
    this.apiTokenService.revocar(token.atk_id).subscribe({
      next: actualizado => {
        this.procesando = null;
        this.tokens = this.tokens.map(t => t.atk_id === actualizado.atk_id ? actualizado : t);
        this.toastService.exito('Token revocado: deja de servir de inmediato');
      },
      error: err => this.fallo(err, 'No se pudo revocar el token')
    });
  }

  rotar(token: ApiToken): void {
    this.procesando = token.atk_id;
    this.apiTokenService.rotar(token.atk_id).subscribe({
      next: nuevo => {
        this.procesando = null;
        this.recienEmitido = nuevo;
        // El anterior quedó revocado del lado del servidor: se recarga la lista
        // en vez de adivinar su nuevo estado acá.
        this.cargarTokens();
        this.toastService.exito('Token rotado. El anterior quedó revocado');
      },
      error: err => this.fallo(err, 'No se pudo rotar el token')
    });
  }

  // ── El token recién emitido ───────────────────────────────────────

  copiar(): void {
    const texto = this.recienEmitido?.atk_token;
    if (!texto) return;
    navigator.clipboard.writeText(texto).then(
      () => this.toastService.exito('Token copiado al portapapeles'),
      () => this.toastService.error('No se pudo copiar: seleccionelo y cópielo a mano')
    );
  }

  cerrarRecienEmitido(): void {
    this.recienEmitido = null;
  }
}
