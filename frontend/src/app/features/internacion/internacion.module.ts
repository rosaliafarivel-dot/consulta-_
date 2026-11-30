import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { InternacionPage } from './internacion.page';
import { DashboardPage } from './dashboard/dashboard.page';
import { CamasPage } from './camas/camas.page';
import { IngresosPage } from './ingresos/ingresos.page';
import { EvolucionPage } from './evolucion/evolucion.page';
import { DietasPage } from './dietas/dietas.page';
import { KardexPage } from './kardex/kardex.page';
import { AltasPage } from './altas/altas.page';
import { FiltrarInternacionPipe } from './filtrar-internacion.pipe';

const routes: Routes = [
  {
    path: '',
    component: InternacionPage,
    children: [
      { path: 'dashboard', component: DashboardPage },
      { path: 'camas',     component: CamasPage },
      { path: 'ingresos',  component: IngresosPage },
      { path: 'evolucion', component: EvolucionPage },
      { path: 'dietas',    component: DietasPage },
      { path: 'kardex',    component: KardexPage },
      { path: 'altas',     component: AltasPage },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**', redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [InternacionPage, DashboardPage, CamasPage, IngresosPage, EvolucionPage, DietasPage, KardexPage, AltasPage, FiltrarInternacionPipe],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class InternacionModule {}
