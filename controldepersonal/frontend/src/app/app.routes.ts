import { Routes } from '@angular/router';
import { authGuard } from './core/auth.guard';
import { ShellComponent } from './layout/shell.component';
import { LoginComponent } from './pages/login.component';
import { DashboardComponent } from './pages/dashboard.component';
import { EmpleadosComponent } from './pages/empleados.component';
import { EmpleadoDetalleComponent } from './pages/empleado-detalle.component';
import { MovimientosComponent } from './pages/movimientos.component';
import { FileComponent } from './pages/file.component';
import { ContratosComponent } from './pages/contratos.component';
import { ContratoDetalleComponent } from './pages/contrato-detalle.component';
import { AdendasComponent } from './pages/adendas.component';
import { VacacionesComponent } from './pages/vacaciones.component';
import { BajasMedicasComponent } from './pages/bajas-medicas.component';
import { UsuariosComponent } from './pages/usuarios.component';
import { AuditoriaComponent } from './pages/auditoria.component';
import { CambiarPasswordComponent } from './pages/cambiar-password.component';
import { MiFileComponent } from './pages/mi-file.component';
import { MisVacacionesComponent } from './pages/mis-vacaciones.component';
import { MisBajasMedicasComponent } from './pages/mis-bajas-medicas.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', redirectTo: 'home', pathMatch: 'full' },
      // Gestión de Personal
      { path: 'home', component: DashboardComponent },
      { path: 'empleados', component: EmpleadosComponent },
      { path: 'empleados/:id', component: EmpleadoDetalleComponent },
      { path: 'movimientos', component: MovimientosComponent },
      { path: 'file', component: FileComponent },
      { path: 'contratos', component: ContratosComponent },
      { path: 'contratos/empleado/:idEmpleado', component: ContratoDetalleComponent },
      { path: 'adendas', component: AdendasComponent },
      // Vacaciones y Permisos
      { path: 'vacaciones', component: VacacionesComponent },
      { path: 'bajas-medicas', component: BajasMedicasComponent },
      // Mi Portal Personal
      { path: 'mi-file', component: MiFileComponent },
      { path: 'mis-vacaciones', component: MisVacacionesComponent },
      { path: 'mis-bajas-medicas', component: MisBajasMedicasComponent },
      // Configuración y Sistema
      { path: 'usuarios', component: UsuariosComponent },
      { path: 'auditoria', component: AuditoriaComponent },
      // Mi Cuenta
      { path: 'cambiar-password', component: CambiarPasswordComponent },
    ],
  },
  { path: '**', redirectTo: 'home' },
];
