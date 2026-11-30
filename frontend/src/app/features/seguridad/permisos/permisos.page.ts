import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Rol } from '../../../core/models/usuario.model';
import { Modulo } from '../../../core/models/modulo.model';
import { SeguridadService } from '../../../core/services/seguridad.service';
import { ModuloService } from '../../../core/services/modulo.service';
import { PermisosService } from '../../../core/services/permisos.service';
import { ToastService } from '../../../shared/services/toast.service';

interface FilaPermiso {
  modulo: Modulo;
  accesos: boolean[];
}

@Component({
  standalone: false,
  selector: 'app-permisos',
  templateUrl: './permisos.page.html',
  styleUrls: ['./permisos.page.scss']
})
export class PermisosPage implements OnInit {
  roles: Rol[] = [];
  filas: FilaPermiso[] = [];
  cargando = true;

  constructor(
    private seguridadService: SeguridadService,
    private moduloService: ModuloService,
    private permisosService: PermisosService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.seguridadService.listarRoles(),
      this.moduloService.obtenerModulos()
    ]).subscribe(([roles, modulos]) => {
      this.roles = roles;
      this.filas = modulos.map(m => ({
        modulo: m,
        accesos: roles.map(r => m.mdl_roles.includes(r.rls_id))
      }));
      this.cargando = false;
    });
  }

  alternar(moduloId: number, rolId: number): void {
    const ok = this.permisosService.alternarPermiso(moduloId, rolId);
    if (!ok) {
      this.toast.advertencia('El rol Administrador no puede quitarse a sí mismo el acceso a Seguridad.');
    }
  }
}
