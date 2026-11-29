import { Component, OnInit } from '@angular/core';
import { combineLatest, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { firstValueFrom } from 'rxjs';
import { PermisoModuloUsuario, PermisosUsuario, Rol, Usuario, ZonaAsignable } from '../../../core/models/usuario.model';
import { AuthService } from '../../../core/services/auth.service';
import { ModuloService } from '../../../core/services/modulo.service';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { DatosNuevoUsuario, ExcepcionModulo, SeguridadService } from '../../../core/services/seguridad.service';
import { UsuarioFotoService } from '../../../core/services/usuario-foto.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { ToastService } from '../../../shared/services/toast.service';

type Vista = 'listado' | 'detalle' | 'nuevo';
type Pestana = 'datos' | 'permisos' | 'zonas';

/** Una fila de la pestaña de permisos: el módulo y si el usuario lo tendrá (según el interruptor). */
interface FilaPermiso {
  modulo: PermisoModuloUsuario;
  efectivo: boolean;
}

const MODULO_SEGURIDAD_ID = 1;
const ROL_ADMIN = 'admin';

const FORM_VACIO = {
  srs_nombre: '', srs_apellido: '', srs_email: '', srs_usuario: '',
  srs_contrasena: '', srs_rol_id: 0, srs_estado: 'activo',
  srs_cargo: '', srs_telefono: ''
};

@Component({
  standalone: false,
  selector: 'app-usuarios',
  templateUrl: './usuarios.page.html',
  styleUrls: ['./usuarios.page.scss']
})
export class UsuariosPage implements OnInit {
  usuarios: Usuario[] = [];
  roles: Rol[] = [];
  zonas: ZonaAsignable[] = [];
  filtrados: Usuario[] = [];

  terminoBusqueda = '';
  filtroRol: number | null = null;
  filtroEstado: '' | 'activo' | 'inactivo' = '';

  cargando = true;
  errorCarga = false;
  vista: Vista = 'listado';
  pestana: Pestana = 'datos';
  seleccionado: Usuario | null = null;

  form = { ...FORM_VACIO };
  zonasNuevo: number[] = [];
  guardando = false;
  subiendoFoto = false;

  busquedaZona = '';
  opcionesRol: OpcionBuscable[] = [];

  // Zonas del usuario abierto (selección que todavía puede no estar guardada)
  zonasSel: number[] = [];

  // Permisos del usuario abierto
  permisos: PermisosUsuario | null = null;
  filasPermiso: FilaPermiso[] = [];
  cargandoPermisos = false;
  errorPermisos = false;

  constructor(
    private seguridadService: SeguridadService,
    private auth: AuthService,
    private modulos: ModuloService,
    private fotos: UsuarioFotoService,
    private toastService: ToastService,
    private confirmService: ConfirmService
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  // ── Carga y filtros ──────────────────────────────────────────────────

  private cargar(abrirId?: number): void {
    combineLatest([
      this.seguridadService.listarUsuarios(),
      this.seguridadService.listarRoles(),
      // Sin zonas no se cae la pantalla: sólo no se puede asignar zonas.
      this.seguridadService.listarZonas().pipe(catchError(() => of([] as ZonaAsignable[])))
    ]).subscribe({
      next: ([usuarios, roles, zonas]) => {
        this.usuarios = usuarios;
        this.roles = roles;
        this.opcionesRol = roles.map(r => ({ valor: r.rls_id, etiqueta: r.rls_nombre, detalle: r.rls_descripcion }));
        this.zonas = zonas;
        this.cargando = false;
        this.errorCarga = false;
        this.aplicarFiltros();
        const id = abrirId ?? this.seleccionado?.srs_id;
        const actual = id ? usuarios.find(u => u.srs_id === id) ?? null : null;
        if (abrirId && actual) this.verDetalle(actual, 'zonas');
        else if (this.seleccionado) this.seleccionado = actual;
        if (this.vista === 'detalle' && !this.seleccionado) this.vista = 'listado';
      },
      error: () => {
        this.cargando = false;
        this.errorCarga = true;
      }
    });
  }

  reintentar(): void {
    this.cargando = true;
    this.cargar();
  }

  filtrar(evento: Event): void {
    this.terminoBusqueda = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase().trim() ?? '';
    this.aplicarFiltros();
  }

  aplicarFiltros(): void {
    const t = this.terminoBusqueda;
    this.filtrados = this.usuarios.filter(u =>
      (!t ||
        u.srs_usuario.toLowerCase().includes(t) || u.srs_nombre.toLowerCase().includes(t) ||
        u.srs_apellido.toLowerCase().includes(t) || u.srs_email.toLowerCase().includes(t)) &&
      (this.filtroRol === null || u.srs_rol_id === this.filtroRol) &&
      (!this.filtroEstado || u.srs_estado === this.filtroEstado)
    );
  }

  get hayFiltros(): boolean {
    return !!this.terminoBusqueda || this.filtroRol !== null || !!this.filtroEstado;
  }

  // ── Navegación ───────────────────────────────────────────────────────

  verDetalle(u: Usuario, pestana: Pestana = 'datos'): void {
    this.seleccionado = u;
    this.form = {
      srs_nombre: u.srs_nombre, srs_apellido: u.srs_apellido, srs_email: u.srs_email,
      srs_usuario: u.srs_usuario, srs_contrasena: '', srs_rol_id: u.srs_rol_id, srs_estado: u.srs_estado,
      srs_cargo: u.srs_cargo ?? '', srs_telefono: u.srs_telefono ?? ''
    };
    this.zonasSel = [...(u.srs_zonas_ids ?? [])];
    this.busquedaZona = '';
    this.permisos = null;
    this.filasPermiso = [];
    this.errorPermisos = false;
    this.vista = 'detalle';
    this.cambiarPestana(pestana);
  }

  abrirNuevo(): void {
    this.form = { ...FORM_VACIO, srs_rol_id: this.roles[0]?.rls_id ?? 0 };
    this.zonasNuevo = [];
    this.busquedaZona = '';
    this.vista = 'nuevo';
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionado = null;
  }

  cambiarPestana(pestana: Pestana): void {
    this.pestana = pestana;
    if (pestana === 'permisos' && !this.permisos && !this.cargandoPermisos) this.cargarPermisos();
  }

  // ── Datos y acceso ───────────────────────────────────────────────────

  private mensajeError(err: any, porDefecto: string): string {
    return err?.error?.error?.message ?? porDefecto;
  }

  private datosIncompletos(): boolean {
    const f = this.form;
    return !f.srs_nombre.trim() || !f.srs_apellido.trim() || !f.srs_email.trim() || !f.srs_usuario.trim() || !f.srs_rol_id;
  }

  async guardar(): Promise<void> {
    if (this.datosIncompletos()) {
      this.toastService.advertencia('Completa todos los campos requeridos');
      return;
    }
    const nueva = this.vista === 'nuevo';
    if (nueva && !this.form.srs_contrasena) {
      this.toastService.advertencia('La contraseña es requerida para un usuario nuevo');
      return;
    }
    if (this.form.srs_contrasena && this.form.srs_contrasena.length < 8) {
      this.toastService.advertencia('La contraseña debe tener al menos 8 caracteres');
      return;
    }

    this.guardando = true;
    try {
      if (nueva) {
        const datos: DatosNuevoUsuario = { ...this.form, srs_zonas_ids: this.zonasNuevo };
        const creado = await firstValueFrom(this.seguridadService.crearUsuario(datos));
        this.toastService.exito('Usuario creado');
        this.cargar(creado.srs_id);
      } else if (this.seleccionado) {
        const datos: any = { ...this.form };
        if (!datos.srs_contrasena) delete datos.srs_contrasena;
        delete datos.srs_estado; // El estado sólo cambia con «Dar de baja» / «Reactivar».
        const rolCambio = this.form.srs_rol_id !== this.seleccionado.srs_rol_id;
        await firstValueFrom(this.seguridadService.actualizarUsuario(this.seleccionado.srs_id, datos));
        this.toastService.exito('Cambios guardados');
        this.form.srs_contrasena = '';
        if (rolCambio) this.permisos = null; // los permisos dependen del rol: se vuelven a pedir
        this.cargar();
        if (this.esYo(this.seleccionado)) this.modulos.refrescarAccesos();
      }
    } catch (err) {
      this.toastService.error(this.mensajeError(err, nueva ? 'No se pudo crear el usuario' : 'No se pudo actualizar el usuario'));
    } finally {
      this.guardando = false;
    }
  }

  esYo(u: Usuario | null): boolean {
    return !!u && u.srs_id === this.auth.obtenerUsuarioActual()?.srs_id;
  }

  /** Cambia el acceso de la cuenta sin eliminar sus registros. */
  async cambiarEstado(): Promise<void> {
    const u = this.seleccionado;
    if (!u || (u.srs_estado === 'activo' && this.esYo(u))) return;
    const baja = u.srs_estado === 'activo';
    const ok = await this.confirmService.confirmar({
      titulo: baja ? 'Dar de baja' : 'Reactivar cuenta',
      mensaje: baja
        ? `¿Dar de baja a ${u.srs_nombre} ${u.srs_apellido}? Ya no podrá iniciar sesión.`
        : `¿Reactivar la cuenta de ${u.srs_nombre} ${u.srs_apellido}?`,
      textoConfirmar: baja ? 'Dar de baja' : 'Reactivar',
      peligroso: baja
    });
    if (!ok) return;
    this.guardando = true;
    try {
      await firstValueFrom(this.seguridadService.actualizarUsuario(u.srs_id, { srs_estado: baja ? 'inactivo' : 'activo' }));
      this.toastService.exito(baja ? 'Usuario dado de baja' : 'Cuenta reactivada');
      this.cargar();
    } catch (err) {
      this.toastService.error(this.mensajeError(err, 'No se pudo cambiar el estado'));
    } finally {
      this.guardando = false;
    }
  }

  /** Quien administra el sistema ve todas las zonas: asignarle zonas no cambia nada. */
  get esAdminSeleccionado(): boolean {
    return this.seleccionado?.srs_rol_codigo === ROL_ADMIN;
  }

  descripcionRol(rolId: number): string {
    return this.roles.find(r => r.rls_id === rolId)?.rls_descripcion ?? '';
  }

  // ── Foto de perfil ───────────────────────────────────────────────────

  async alElegirFoto(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = '';
    const u = this.seleccionado;
    if (!archivo || !u) return;

    const problema = this.fotos.validarArchivo(archivo);
    if (problema) {
      this.toastService.advertencia(problema);
      return;
    }
    this.subiendoFoto = true;
    try {
      const foto = await this.fotos.prepararFoto(archivo);
      const estado = await firstValueFrom(this.seguridadService.subirFoto(u.srs_id, foto));
      this.actualizarFoto(u, estado.srs_tiene_foto, estado.srs_foto_version);
      this.toastService.exito('Foto actualizada');
    } catch (err) {
      this.toastService.error(this.mensajeError(err, 'No se pudo actualizar la foto'));
    } finally {
      this.subiendoFoto = false;
    }
  }

  async quitarFoto(): Promise<void> {
    const u = this.seleccionado;
    if (!u?.srs_tiene_foto) return;
    const ok = await this.confirmService.confirmar({
      titulo: 'Quitar foto',
      mensaje: `¿Quitar la foto de perfil de ${u.srs_nombre} ${u.srs_apellido}? Se mostrarán sus iniciales.`,
      textoConfirmar: 'Quitar',
      peligroso: true
    });
    if (!ok) return;
    this.subiendoFoto = true;
    try {
      const estado = await firstValueFrom(this.seguridadService.quitarFoto(u.srs_id));
      this.actualizarFoto(u, estado.srs_tiene_foto, estado.srs_foto_version);
      this.toastService.exito('Foto quitada');
    } catch (err) {
      this.toastService.error(this.mensajeError(err, 'No se pudo quitar la foto'));
    } finally {
      this.subiendoFoto = false;
    }
  }

  /** Refleja el cambio de foto en la lista, en el detalle y, si es la propia, en la sesión. */
  private actualizarFoto(u: Usuario, tiene: boolean, version: number | null): void {
    const cambios = { srs_tiene_foto: tiene, srs_foto_version: version };
    Object.assign(u, cambios);
    if (this.esYo(u)) this.auth.actualizarUsuarioActual(cambios);
    this.fotos.invalidar(u.srs_id);
  }

  // ── Zonas de activos fijos ───────────────────────────────────────────

  /** Zonas que coinciden con el buscador (sin importar mayúsculas ni acentos). */
  get zonasVisibles(): ZonaAsignable[] {
    const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = norm(this.busquedaZona.trim());
    return q ? this.zonas.filter(z => norm(z.nombre).includes(q)) : this.zonas;
  }

  estaZonaMarcada(lista: number[], id: number): boolean {
    return lista.includes(id);
  }

  alternarZona(lista: number[], id: number, marcada: boolean): void {
    const sin = lista.filter(z => z !== id);
    lista.length = 0;
    lista.push(...(marcada ? [...sin, id] : sin));
  }

  marcarTodasZonas(lista: number[]): void {
    lista.length = 0;
    lista.push(...this.zonas.map(z => z.id));
  }

  quitarTodasZonas(lista: number[]): void {
    lista.length = 0;
  }

  get zonasModificadas(): boolean {
    const guardadas = [...(this.seleccionado?.srs_zonas_ids ?? [])].sort((a, b) => a - b);
    const actuales = [...this.zonasSel].sort((a, b) => a - b);
    return guardadas.length !== actuales.length || guardadas.some((id, i) => id !== actuales[i]);
  }

  nombresZonas(u: Usuario): string {
    const ids = u.srs_zonas_ids ?? [];
    if (!ids.length) return '';
    return ids.map(id => this.zonas.find(z => z.id === id)?.nombre ?? `#${id}`).join(', ');
  }

  async guardarZonas(): Promise<void> {
    const u = this.seleccionado;
    if (!u) return;
    this.guardando = true;
    try {
      const ids = await firstValueFrom(this.seguridadService.asignarZonas(u.srs_id, this.zonasSel));
      u.srs_zonas_ids = ids;
      this.zonasSel = [...ids];
      this.toastService.exito(ids.length ? 'Zonas asignadas' : 'Sin zonas asignadas: el usuario ve todas');
    } catch (err) {
      this.toastService.error(this.mensajeError(err, 'No se pudieron guardar las zonas'));
    } finally {
      this.guardando = false;
    }
  }

  // ── Permisos (módulos) ───────────────────────────────────────────────

  private cargarPermisos(): void {
    const u = this.seleccionado;
    if (!u) return;
    this.cargandoPermisos = true;
    this.errorPermisos = false;
    this.seguridadService.obtenerPermisos(u.srs_id).subscribe({
      next: p => {
        this.aplicarPermisos(p);
        this.cargandoPermisos = false;
      },
      error: () => {
        this.cargandoPermisos = false;
        this.errorPermisos = true;
      }
    });
  }

  reintentarPermisos(): void {
    this.cargarPermisos();
  }

  private aplicarPermisos(p: PermisosUsuario): void {
    this.permisos = p;
    this.filasPermiso = p.modulos.map(modulo => ({ modulo, efectivo: modulo.efectivo }));
  }

  /** Un administrador (o uno mismo) no puede quedarse sin el módulo Seguridad. */
  moduloBloqueado(fila: FilaPermiso): boolean {
    return fila.modulo.mdl_id === MODULO_SEGURIDAD_ID && (this.esAdminSeleccionado || this.esYo(this.seleccionado));
  }

  esExcepcion(fila: FilaPermiso): boolean {
    return fila.efectivo !== fila.modulo.del_rol;
  }

  get cantidadExcepciones(): number {
    return this.filasPermiso.filter(f => this.esExcepcion(f)).length;
  }

  get permisosModificados(): boolean {
    return this.filasPermiso.some(f => f.efectivo !== f.modulo.efectivo);
  }

  restablecerPermisos(): void {
    for (const f of this.filasPermiso) f.efectivo = f.modulo.del_rol;
  }

  async guardarPermisos(): Promise<void> {
    const u = this.seleccionado;
    if (!u) return;
    const excepciones: ExcepcionModulo[] = this.filasPermiso
      .filter(f => this.esExcepcion(f))
      .map(f => ({ moduloId: f.modulo.mdl_id, permitido: f.efectivo }));
    this.guardando = true;
    try {
      const p = await firstValueFrom(this.seguridadService.guardarPermisos(u.srs_id, excepciones));
      this.aplicarPermisos(p);
      u.srs_excepciones_modulos = excepciones.length;
      this.toastService.exito('Permisos guardados');
      if (this.esYo(u)) this.modulos.refrescarAccesos();
    } catch (err) {
      this.toastService.error(this.mensajeError(err, 'No se pudieron guardar los permisos'));
    } finally {
      this.guardando = false;
    }
  }

  // ── Presentación ─────────────────────────────────────────────────────

  nombreRol(u: Usuario): string {
    return u.srs_rol_nombre ?? this.roles.find(r => r.rls_id === u.srs_rol_id)?.rls_nombre ?? 'Sin rol';
  }

  iniciales(u: Usuario): string {
    return `${u.srs_nombre[0] ?? ''}${u.srs_apellido[0] ?? ''}`.toUpperCase();
  }
}
