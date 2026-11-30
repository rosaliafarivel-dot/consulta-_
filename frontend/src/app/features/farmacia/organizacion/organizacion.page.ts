import { Component, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { FarmadocService } from '../../../core/services/farmadoc.service';
import { ToastService } from '../../../shared/services/toast.service';
import {
  ACCIONES_PERMISO, FarmadocDepartamento, FarmadocSucursal, MODULOS_FARMADOC, RolFarmadoc
} from '../../../core/models/farmadoc.model';

type Pestana = 'departamentos' | 'sucursales' | 'permisos';

@Component({
  standalone: false,
  selector: 'app-farmadoc-organizacion',
  templateUrl: './organizacion.page.html',
  styleUrls: ['./organizacion.page.scss']
})
export class OrganizacionPage implements OnInit {
  readonly modulos = MODULOS_FARMADOC;
  readonly acciones = ACCIONES_PERMISO;

  pestana: Pestana = 'departamentos';
  cargando = true;
  guardando = false;
  departamentos: FarmadocDepartamento[] = [];
  sucursales: FarmadocSucursal[] = [];
  roles: RolFarmadoc[] = [];
  rolPermisosId: number | null = null;

  // formularios
  formDep: { id: number | null; nombre: string; descripcion: string; sucursalNombre: string; sucursalDireccion: string } | null = null;
  formSuc: { id: number | null; nombre: string; direccion: string; departamentoId: number | null } | null = null;

  constructor(private farmadoc: FarmadocService, private toast: ToastService, private alertas: AlertController) {}

  ngOnInit(): void { this.recargar(); }

  get rolSeleccionado(): RolFarmadoc | undefined { return this.roles.find(r => r.rls_id === this.rolPermisosId); }
  get departamentosActivos(): FarmadocDepartamento[] { return this.departamentos.filter(d => d.fdd_activo); }

  recargar(): void {
    this.cargando = true;
    let pendientes = 3;
    const fin = () => { if (--pendientes === 0) this.cargando = false; };
    const fallo = (e: any) => { this.toast.error(FarmadocService.mensajeError(e)); fin(); };
    this.farmadoc.listarDepartamentos().subscribe({ next: d => { this.departamentos = d; fin(); }, error: fallo });
    this.farmadoc.listarSucursales().subscribe({ next: s => { this.sucursales = s; fin(); }, error: fallo });
    this.farmadoc.listarRoles().subscribe({
      next: r => { this.roles = r; if (!this.rolPermisosId && r.length) this.rolPermisosId = r[0].rls_id; fin(); },
      error: () => fin() // sin permiso de 'organizacion' no se ve la pestaña de roles, pero el resto funciona
    });
  }

  private resultado<T>(ok: string) {
    return {
      next: (_: T) => { this.guardando = false; this.formDep = null; this.formSuc = null; this.toast.exito(ok); this.recargar(); },
      error: (e: any) => { this.guardando = false; this.toast.error(FarmadocService.mensajeError(e)); this.recargar(); }
    };
  }

  // ── Departamentos ───────────────────────────────────────────────
  nuevoDep(): void { this.formDep = { id: null, nombre: '', descripcion: '', sucursalNombre: '', sucursalDireccion: '' }; }
  editarDep(d: FarmadocDepartamento): void { this.formDep = { id: d.fdd_id, nombre: d.fdd_nombre, descripcion: d.fdd_descripcion ?? '', sucursalNombre: '', sucursalDireccion: '' }; }
  guardarDep(): void {
    const f = this.formDep; if (!f) return;
    this.guardando = true;
    const base = { fdd_nombre: f.nombre, fdd_descripcion: f.descripcion };
    (f.id
      ? this.farmadoc.editarDepartamento(f.id, base)
      : this.farmadoc.crearDepartamento({ ...base, sucursal_inicial: { fds_nombre: f.sucursalNombre, fds_direccion: f.sucursalDireccion } })
    ).subscribe(this.resultado('Departamento guardado.'));
  }
  async cambiarEstadoDep(d: FarmadocDepartamento): Promise<void> {
    if (d.fdd_activo && !(await this.confirmar('Dar de baja', `¿Dar de baja el departamento ${d.fdd_nombre}?`))) return;
    this.farmadoc.estadoDepartamento(d.fdd_id, !d.fdd_activo).subscribe(this.resultado(d.fdd_activo ? 'Departamento dado de baja.' : 'Departamento reactivado.'));
  }

  // ── Sucursales ──────────────────────────────────────────────────
  nuevaSuc(): void { this.formSuc = { id: null, nombre: '', direccion: '', departamentoId: null }; }
  editarSuc(s: FarmadocSucursal): void { this.formSuc = { id: s.fds_id, nombre: s.fds_nombre, direccion: s.fds_direccion ?? '', departamentoId: s.fds_departamento_id }; }
  guardarSuc(): void {
    const f = this.formSuc; if (!f) return;
    this.guardando = true;
    const datos = { fds_nombre: f.nombre, fds_direccion: f.direccion, fds_departamento_id: Number(f.departamentoId) };
    (f.id ? this.farmadoc.editarSucursal(f.id, datos) : this.farmadoc.crearSucursal(datos)).subscribe(this.resultado('Sucursal guardada.'));
  }
  async cambiarEstadoSuc(s: FarmadocSucursal): Promise<void> {
    if (s.fds_activo && !(await this.confirmar('Desactivar', `¿Desactivar la sucursal ${s.fds_nombre}?`))) return;
    this.farmadoc.estadoSucursal(s.fds_id, !s.fds_activo).subscribe(this.resultado(s.fds_activo ? 'Sucursal desactivada.' : 'Sucursal reactivada.'));
  }

  // ── Permisos por rol ────────────────────────────────────────────
  guardarPermisos(): void {
    const rol = this.rolSeleccionado; if (!rol || rol.solo_lectura) return;
    this.guardando = true;
    this.farmadoc.guardarPermisos(rol.rls_id, rol.permisos).subscribe({
      next: r => { this.guardando = false; rol.permisos = r.permisos; this.toast.exito('Permisos guardados.'); },
      error: e => { this.guardando = false; this.toast.error(FarmadocService.mensajeError(e)); }
    });
  }

  private async confirmar(header: string, message: string): Promise<boolean> {
    const a = await this.alertas.create({ header, message, buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: 'Confirmar', role: 'confirm' }] });
    await a.present();
    return (await a.onDidDismiss()).role === 'confirm';
  }
}
