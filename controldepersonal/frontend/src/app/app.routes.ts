import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { ShellComponent } from './layout/shell.component';

export const routes: Routes = [
  { path: 'login', canMatch: [() => window.parent === window], loadComponent: () => import('./pages/login.component').then(m => m.LoginComponent) },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'home', pathMatch: 'full' },
      // Gestión de Personal
      { path: 'home', loadComponent: () => import('./pages/dashboard.component').then(m => m.DashboardComponent) },
      { path: 'empleados', loadComponent: () => import('./pages/empleados.component').then(m => m.EmpleadosComponent) },
      { path: 'empleados/:id', loadComponent: () => import('./pages/empleado-detalle.component').then(m => m.EmpleadoDetalleComponent) },
      { path: 'movimientos', loadComponent: () => import('./pages/movimientos.component').then(m => m.MovimientosComponent) },
      { path: 'file', loadComponent: () => import('./pages/file.component').then(m => m.FileComponent) },
      { path: 'contratos', loadComponent: () => import('./pages/contratos.component').then(m => m.ContratosComponent) },
      { path: 'contratos/empleado/:idEmpleado', loadComponent: () => import('./pages/contrato-detalle.component').then(m => m.ContratoDetalleComponent) },
      { path: 'adendas', loadComponent: () => import('./pages/adendas.component').then(m => m.AdendasComponent) },
      // Vacaciones y Permisos
      { path: 'vacaciones', loadComponent: () => import('./pages/vacaciones.component').then(m => m.VacacionesComponent) },
      { path: 'bajas-medicas', loadComponent: () => import('./pages/bajas-medicas.component').then(m => m.BajasMedicasComponent) },
      // Mi Portal Personal
      { path: 'mi-file', loadComponent: () => import('./pages/mi-file.component').then(m => m.MiFileComponent) },
      { path: 'mis-vacaciones', loadComponent: () => import('./pages/mis-vacaciones.component').then(m => m.MisVacacionesComponent) },
      { path: 'mis-bajas-medicas', loadComponent: () => import('./pages/mis-bajas-medicas.component').then(m => m.MisBajasMedicasComponent) },
      // Configuración y Sistema
      { path: 'usuarios', loadComponent: () => import('./pages/usuarios.component').then(m => m.UsuariosComponent) },
      { path: 'auditoria', loadComponent: () => import('./pages/auditoria.component').then(m => m.AuditoriaComponent) },
      // Mi Cuenta
      { path: 'cambiar-password', loadComponent: () => import('./pages/cambiar-password.component').then(m => m.CambiarPasswordComponent) },
    ],
  },
  { path: '**', redirectTo: 'home' },
];
