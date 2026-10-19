import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { AlmacenesPage } from './almacenes.page';
import { GestionPage } from './gestion/gestion.page';
import { IngresosPage } from './ingresos/ingresos.page';
import { RemisionesPage } from './remisiones/remisiones.page';
import { ReportesAlmacenesPage } from './reportes/reportes.page';

const routes: Routes = [
  {
    path: '',
    component: AlmacenesPage,
    children: [
      { path: 'gestion',    component: GestionPage },
      { path: 'ingresos',   component: IngresosPage },
      { path: 'remisiones', component: RemisionesPage },
      { path: 'reportes',   component: ReportesAlmacenesPage },
      { path: '',           redirectTo: 'gestion', pathMatch: 'full' },
      { path: '**',         redirectTo: 'gestion' }
    ]
  }
];

@NgModule({
  declarations: [AlmacenesPage, GestionPage, IngresosPage, RemisionesPage, ReportesAlmacenesPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class AlmacenesModule {}
