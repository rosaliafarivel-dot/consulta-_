import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { AlmacenesPage } from './almacenes.page';
import { GestionPage } from './gestion/gestion.page';
import { IngresosPage } from './ingresos/ingresos.page';
import { RemisionesPage } from './remisiones/remisiones.page';
import { ReportesAlmacenesPage } from './reportes/reportes.page';
import { StockPage } from './stock/stock.page';
import { KardexPage } from './kardex/kardex.page';
import { TransferenciasPage } from './transferencias/transferencias.page';
import { ProveedoresPage } from './proveedores/proveedores.page';
import { BajasPage } from './bajas/bajas.page';
import { ReposicionPage } from './reposicion/reposicion.page';
import { InventarioPage } from './inventario/inventario.page';
import { ConsultaCodigoPage } from './consulta/consulta.page';
import { BitacoraPage } from './bitacora/bitacora.page';

const routes: Routes = [
  {
    path: '',
    component: AlmacenesPage,
    children: [
      { path: 'gestion',    component: GestionPage },
      { path: 'ingresos',   component: IngresosPage },
      { path: 'stock',          component: StockPage },
      { path: 'remisiones', component: RemisionesPage },
      { path: 'transferencias', component: TransferenciasPage },
      { path: 'kardex',         component: KardexPage },
      { path: 'proveedores',    component: ProveedoresPage },
      { path: 'bajas',          component: BajasPage },
      { path: 'reposicion',     component: ReposicionPage },
      { path: 'inventario',     component: InventarioPage },
      { path: 'consulta',       component: ConsultaCodigoPage },
      { path: 'bitacora',       component: BitacoraPage },
      { path: 'reportes',   component: ReportesAlmacenesPage },
      { path: '',           redirectTo: 'gestion', pathMatch: 'full' },
      { path: '**',         redirectTo: 'gestion' }
    ]
  }
];

@NgModule({
  declarations: [
    AlmacenesPage, GestionPage, IngresosPage, RemisionesPage, ReportesAlmacenesPage,
    StockPage, KardexPage, TransferenciasPage, ProveedoresPage, BajasPage, ReposicionPage, InventarioPage, ConsultaCodigoPage, BitacoraPage
  ],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class AlmacenesModule {}
