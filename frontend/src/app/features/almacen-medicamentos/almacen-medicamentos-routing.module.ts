import { inject, NgModule } from '@angular/core';
import { CanActivateFn, Router, RouterModule, Routes } from '@angular/router';
import { AlmacenMedicamentosService } from '../../core/services/almacen-medicamentos.service';

import { InventarioPage } from './pages/inventario/inventario.page';
import { IngresosPage } from './pages/ingresos/ingresos.page';
import { SalidasPage } from './pages/salidas/salidas.page';
import { ReembolsosPage } from './pages/reembolsos/reembolsos.page';
import { KardexPage } from './pages/kardex/kardex.page';
import { ReportesPage } from './pages/reportes/reportes.page';
import { CierreMensualPage } from './pages/cierre-mensual/cierre-mensual.page';

const operador: CanActivateFn = () => inject(AlmacenMedicamentosService).puedeOperar
  || inject(Router).parseUrl('/almacen-medicamentos/inventario');

const routes: Routes = [
  { path: 'inventario', component: InventarioPage },
  { path: 'ingresos', component: IngresosPage, canActivate: [operador] },
  { path: 'ingresos/editar/:id', component: IngresosPage, canActivate: [operador] },
  { path: 'salidas', component: SalidasPage, canActivate: [operador] },
  { path: 'salidas/editar/:id', component: SalidasPage, canActivate: [operador] },
  { path: 'reembolsos', component: ReembolsosPage, canActivate: [operador] },
  { path: 'kardex', component: KardexPage },
  { path: 'reportes', component: ReportesPage },
  { path: 'cierre-mensual', component: CierreMensualPage },
  { path: '', redirectTo: 'inventario', pathMatch: 'full' },
  { path: '**', redirectTo: 'inventario' },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class AlmacenMedicamentosRoutingModule {}
