import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { InventarioPage } from './pages/inventario/inventario.page';
import { IngresosPage } from './pages/ingresos/ingresos.page';
import { SalidasPage } from './pages/salidas/salidas.page';
import { ReembolsosPage } from './pages/reembolsos/reembolsos.page';
import { KardexPage } from './pages/kardex/kardex.page';
import { ReportesPage } from './pages/reportes/reportes.page';
import { CierreMensualPage } from './pages/cierre-mensual/cierre-mensual.page';

const routes: Routes = [
  { path: 'inventario', component: InventarioPage },
  { path: 'ingresos', component: IngresosPage },
  { path: 'salidas', component: SalidasPage },
  { path: 'reembolsos', component: ReembolsosPage },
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
