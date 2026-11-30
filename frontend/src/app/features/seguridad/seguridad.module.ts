import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { AdminGuard } from '../../core/guards/admin.guard';
import { SeguridadPage } from './seguridad.page';
import { DashboardPage } from './dashboard/dashboard.page';
import { UsuariosPage } from './usuarios/usuarios.page';
import { RolesPage } from './roles/roles.page';
import { PermisosPage } from './permisos/permisos.page';

const routes: Routes = [
  {
    path: '',
    component: SeguridadPage,
    canActivate: [AdminGuard],
    children: [
      { path: 'dashboard', component: DashboardPage },
      { path: 'usuarios', component: UsuariosPage },
      { path: 'roles', component: RolesPage },
      { path: 'permisos', component: PermisosPage },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**', redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [SeguridadPage, DashboardPage, UsuariosPage, RolesPage, PermisosPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class SeguridadModule {}
