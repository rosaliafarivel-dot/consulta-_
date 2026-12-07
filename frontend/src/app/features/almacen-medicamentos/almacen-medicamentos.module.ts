import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { SharedModule } from '../../shared/shared.module';
import { AlmacenMedicamentosRoutingModule } from './almacen-medicamentos-routing.module';

import { InventarioPage } from './pages/inventario/inventario.page';
import { IngresosPage } from './pages/ingresos/ingresos.page';
import { SalidasPage } from './pages/salidas/salidas.page';
import { ReembolsosPage } from './pages/reembolsos/reembolsos.page';
import { KardexPage } from './pages/kardex/kardex.page';
import { ReportesPage } from './pages/reportes/reportes.page';
import { CierreMensualPage } from './pages/cierre-mensual/cierre-mensual.page';
import { GlassSelectComponent } from './components/glass-select/glass-select.component';

@NgModule({
  declarations: [
    InventarioPage,
    IngresosPage,
    SalidasPage,
    ReembolsosPage,
    KardexPage,
    ReportesPage,
    CierreMensualPage,
    GlassSelectComponent,
  ],
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    IonicModule,
    SharedModule,
    AlmacenMedicamentosRoutingModule,
  ],
})
export class AlmacenMedicamentosModule {}
