import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { CotizacionesPage } from './cotizaciones.page';
import { SeguimientoPlanillasComponent } from './planillas/seguimiento-planillas.component';
import { PlanillasPage } from './planillas/planillas.page';
import { MatrizPage } from './matriz/matriz.page';
import { ConveniosPage } from './convenios/convenios.page';
import { RecibosPage } from './recibos/recibos.page';

const routes: Routes = [
  {
    path: '',
    component: CotizacionesPage,
    children: [
      { path: 'planillas', component: PlanillasPage },
      { path: 'matriz', component: MatrizPage },
      { path: 'convenios', component: ConveniosPage },
      { path: 'recibos', component: RecibosPage },
      { path: '', redirectTo: 'planillas', pathMatch: 'full' },
      { path: '**', redirectTo: 'planillas' }
    ]
  }
];

@NgModule({
  declarations: [
    CotizacionesPage,
    PlanillasPage,
    SeguimientoPlanillasComponent,
    MatrizPage,
    ConveniosPage,
    RecibosPage
  ],
  imports: [
    SharedModule,
    RouterModule.forChild(routes)
  ]
})
export class CotizacionesModule {}
