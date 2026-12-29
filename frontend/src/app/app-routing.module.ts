import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { AuthGuard } from './core/guards/auth.guard';
import { ModuloGuard } from './core/guards/modulo.guard';
import { AppShellComponent } from './shell/components/app-shell/app-shell.component';

const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  {
    path: 'login',
    loadChildren: () => import('./features/auth/login/login.module').then(m => m.LoginModule)
  },
  {
    path: 'verificar/documento/:uuid',
    data: { paletaPortal: true },
    loadChildren: () => import('./features/cotizaciones/verificar-documento/verificar-documento.module').then(m => m.VerificarDocumentoModule)
  },
  // Todas las rutas autenticadas viven dentro del shell global.
  {
    path: '',
    component: AppShellComponent,
    canActivate: [AuthGuard],
    canActivateChild: [ModuloGuard],
    children: [
      { path: 'landing', loadChildren: () => import('./features/landing/landing.module').then(m => m.LandingModule) },
      { path: 'perfil', loadChildren: () => import('./features/perfil/perfil.module').then(m => m.PerfilModule) },
      { path: 'seguridad', loadChildren: () => import('./features/seguridad/seguridad.module').then(m => m.SeguridadModule) },
      { path: 'afiliacion', loadChildren: () => import('./features/afiliacion/afiliacion.module').then(m => m.AfiliacionModule) },
      { path: 'vigencia-derechos', loadChildren: () => import('./features/vigencia-derechos/vigencia-derechos.module').then(m => m.VigenciaDerechosModule) },
      { path: 'subsidios', loadChildren: () => import('./features/subsidios/subsidios.module').then(m => m.SubsidiosModule) },
      { path: 'fichaje', loadChildren: () => import('./features/fichaje/fichaje.module').then(m => m.FichajeModule) },
      { path: 'reserva-fichas', loadChildren: () => import('./features/reserva-fichas/reserva-fichas.module').then(m => m.ReservaFichasModule) },
      { path: 'consulta-externa', loadChildren: () => import('./features/consulta-externa/consulta-externa.module').then(m => m.ConsultaExternaModule) },
      { path: 'farmacia', loadChildren: () => import('./features/farmacia/farmacia.module').then(m => m.FarmaciaModule) },
      { path: 'cafeteria', loadChildren: () => import('./features/cafeteria/cafeteria.module').then(m => m.CafeteriaModule) },
      // Farmadoc ahora vive dentro de Farmacia; se mantienen estas rutas para enlaces y notificaciones antiguos.
      { path: 'farmadoc/historial/:id', redirectTo: 'farmacia/historial/:id' },
      { path: 'farmadoc/:seccion', redirectTo: 'farmacia/:seccion' },
      { path: 'farmadoc', redirectTo: 'farmacia/inicio', pathMatch: 'full' },
      { path: 'vehiculos', loadChildren: () => import('./features/vehiculos/vehiculos.module').then(m => m.VehiculosModule) },
      { path: 'activos', loadChildren: () => import('./features/activos/activos.module').then(m => m.ActivosModule) },
      { path: 'examenes-diagnostico/laboratorio', loadChildren: () => import('./features/laboratorio/laboratorio.module').then(m => m.LaboratorioModule) },
      { path: 'examenes-diagnostico/imagenologia', loadChildren: () => import('./features/imagenologia/imagenologia.module').then(m => m.ImagenologiaModule) },
      { path: 'examenes-diagnostico', redirectTo: 'examenes-diagnostico/laboratorio', pathMatch: 'full' },
      { path: 'emergencias', loadChildren: () => import('./features/emergencias/emergencias.module').then(m => m.EmergenciasModule) },
      { path: 'internacion', loadChildren: () => import('./features/internacion/internacion.module').then(m => m.InternacionModule) },
      { path: 'quirurgico', loadChildren: () => import('./features/quirurgico/quirurgico.module').then(m => m.QuirurgicoModule) },
      { path: 'uti', loadChildren: () => import('./features/uti/uti.module').then(m => m.UtiModule) },
      { path: 'historia-clinica', loadChildren: () => import('./features/historia-clinica/historia-clinica.module').then(m => m.HistoriaClinicaModule) },
      { path: 'asuss', loadChildren: () => import('./features/asuss/asuss.module').then(m => m.AsussModule) },
      { path: 'almacenes', loadChildren: () => import('./features/almacenes/almacenes.module').then(m => m.AlmacenesModule) },
      { path: 'almacen-medicamentos', loadChildren: () => import('./features/almacen-medicamentos/almacen-medicamentos.module').then(m => m.AlmacenMedicamentosModule) },
      { path: 'almacenes-prueba', loadChildren: () => import('./features/almacenes-prueba/almacenes-prueba.module').then(m => m.AlmacenesPruebaModule) },
      { path: 'medicina-trabajo', loadChildren: () => import('./features/medicina-trabajo/medicina-trabajo.module').then(m => m.MedicinaTrabajoModule) },
      { path: 'cotizaciones', loadChildren: () => import('./features/cotizaciones/cotizaciones.module').then(m => m.CotizacionesModule) },
      { path: 'inventario-institucional', loadChildren: () => import('./features/inventario-institucional/inventario-institucional.module').then(m => m.InventarioInstitucionalModule) },
      { path: 'personal-salud', loadChildren: () => import('./features/personal-salud/personal-salud.module').then(m => m.PersonalSaludModule) },
      { path: 'rrhh', loadChildren: () => import('./features/rrhh/rrhh.module').then(m => m.RrhhModule) },
      { path: 'control-personal', redirectTo: 'rrhh/control-personal', pathMatch: 'full' },
      { path: 'ambulancias', redirectTo: '/vehiculos/rastreo', pathMatch: 'prefix' },
      { path: 'trabajo-social', loadChildren: () => import('./features/trabajo-social/trabajo-social.module').then(m => m.TrabajoSocialModule) },
      // Rutas antiguas de Interoperabilidad redirigen al módulo independiente.
      { path: 'configurar/interoperabilidad/:seccion', redirectTo: '/interoperabilidad/:seccion' },
      { path: 'configurar/interoperabilidad', redirectTo: '/interoperabilidad', pathMatch: 'full' },
      { path: 'interoperabilidad', loadChildren: () => import('./features/interoperabilidad/interoperabilidad.module').then(m => m.InteroperabilidadModule) },
      { path: 'configurar', loadChildren: () => import('./features/configurar/configurar.module').then(m => m.ConfigurarModule) },
      { path: 'vacunacion', loadChildren: () => import('./features/vacunacion/vacunacion.module').then(m => m.VacunacionModule) },
      { path: 'banco-sangre', loadChildren: () => import('./features/banco-sangre/banco-sangre.module').then(m => m.BancoSangreModule) },
      { path: 'epidemiologia', loadChildren: () => import('./features/epidemiologia/epidemiologia.module').then(m => m.EpidemiologiaModule) },
      { path: 'enfermeria', loadChildren: () => import('./features/enfermeria/enfermeria.module').then(m => m.EnfermeriaModule) }
    ]
  },
  { path: '**', redirectTo: 'login' }
];

@NgModule({
  imports: [RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules })],
  exports: [RouterModule]
})
export class AppRoutingModule {}
