import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { ActivosPage } from './activos.page';
import { ResumenActivosPage } from './resumen/resumen.page';
import { InventarioPage } from './inventario/inventario.page';
import { AsignacionMultiplePage } from './asignacion/asignacion.page';
import { SalidasActivosPage } from './salidas/salidas.page';
import { BajasActivosPage } from './bajas/bajas.page';
import { CustodiosPage } from './custodios/custodios.page';
import { CatalogosActivosPage } from './catalogos/catalogos.page';
import { MisActivosPage } from './mis-activos/mis-activos.page';
import { ActivosGestionGuard, ActivosInicioGuard } from './activos.guard';

const routes: Routes = [
  {
    path: '',
    component: ActivosPage,
    children: [
      { path: 'resumen', component: ResumenActivosPage, canActivate: [ActivosGestionGuard] },
      { path: 'inventario', component: InventarioPage, canActivate: [ActivosGestionGuard] },
      { path: 'asignacion', component: AsignacionMultiplePage, canActivate: [ActivosGestionGuard] },
      { path: 'salidas', component: SalidasActivosPage, canActivate: [ActivosGestionGuard] },
      { path: 'bajas', component: BajasActivosPage, canActivate: [ActivosGestionGuard] },
      { path: 'custodios', component: CustodiosPage, canActivate: [ActivosGestionGuard] },
      { path: 'catalogos', component: CatalogosActivosPage, canActivate: [ActivosGestionGuard] },
      { path: 'mis-activos', component: MisActivosPage },
      { path: '', pathMatch: 'full', canActivate: [ActivosInicioGuard], children: [] },
      { path: '**', canActivate: [ActivosInicioGuard], children: [] }
    ]
  }
];

@NgModule({
  declarations: [
    ActivosPage, ResumenActivosPage, InventarioPage, AsignacionMultiplePage,
    SalidasActivosPage, BajasActivosPage, CustodiosPage, CatalogosActivosPage, MisActivosPage
  ],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class ActivosModule {}
