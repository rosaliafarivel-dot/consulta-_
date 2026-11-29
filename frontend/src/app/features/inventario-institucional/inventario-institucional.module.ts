import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { InventarioInstitucionalPage } from './inventario-institucional.page';
import { InventarioIinPage } from './inventario/inventario.page';
import { IngresosIinPage } from './ingresos/ingresos.page';
import { SalidasIinPage } from './salidas/salidas.page';
import { KardexIinPage } from './kardex/kardex.page';
import { CierreMensualIinPage } from './cierre-mensual/cierre-mensual.page';
import { AjustesIinPage } from './ajustes/ajustes.page';
import { TransferenciasIinPage } from './transferencias/transferencias.page';
import { AccesosIinPage } from './accesos/accesos.page';
import { ReembolsosIinPage } from './reembolsos/reembolsos.page';

// Cada ruta coincide con un menú de inventario-institucional-navegacion.json (2801–2808).
// El acceso por rol lo controla el menú (menu_rol) y, en definitiva, la API (requireRole).
const routes: Routes = [
  {
    path: '',
    component: InventarioInstitucionalPage,
    children: [
      { path: 'inventario', component: InventarioIinPage },
      { path: 'ingresos', component: IngresosIinPage },
      { path: 'salidas', component: SalidasIinPage },
      { path: 'kardex', component: KardexIinPage },
      { path: 'cierre-mensual', component: CierreMensualIinPage },
      { path: 'ajustes', component: AjustesIinPage },
      { path: 'transferencias', component: TransferenciasIinPage },
      { path: 'accesos', component: AccesosIinPage },
      { path: 'reembolsos', component: ReembolsosIinPage },
      { path: '', redirectTo: 'inventario', pathMatch: 'full' },
      { path: '**', redirectTo: 'inventario' }
    ]
  }
];

@NgModule({
  declarations: [InventarioInstitucionalPage, InventarioIinPage, IngresosIinPage, SalidasIinPage, KardexIinPage, CierreMensualIinPage, AjustesIinPage, TransferenciasIinPage, AccesosIinPage, ReembolsosIinPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class InventarioInstitucionalModule {}
