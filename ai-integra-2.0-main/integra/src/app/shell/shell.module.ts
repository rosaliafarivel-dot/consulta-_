import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

import { SharedModule } from '../shared/shared.module';

import { AppShellComponent } from './components/app-shell/app-shell.component';
import { AppBarComponent } from './components/app-bar/app-bar.component';
import { NavRailComponent } from './components/nav-rail/nav-rail.component';
import { ModuleNavComponent } from './components/module-nav/module-nav.component';
import { ModuleTabBarComponent } from './components/module-tab-bar/module-tab-bar.component';
import { GlobalPatientSearchComponent } from './components/global-patient-search/global-patient-search.component';
import { BreadcrumbsComponent } from './components/breadcrumbs/breadcrumbs.component';

/**
 * Cascarón (shell) responsivo global de Integra: barra superior, riel de
 * módulos (tablet/escritorio) o tabs de módulo con scroll horizontal
 * (teléfono), banda de paciente, migas y navegación de sección.
 * AppModule usa AppShellComponent como layout raíz en el enrutado.
 */
@NgModule({
  declarations: [
    AppShellComponent,
    AppBarComponent,
    NavRailComponent,
    ModuleNavComponent,
    ModuleTabBarComponent,
    GlobalPatientSearchComponent,
    BreadcrumbsComponent
  ],
  imports: [
    CommonModule,
    SharedModule,
    RouterModule
  ],
  exports: [
    AppShellComponent
  ]
})
export class ShellModule {}
