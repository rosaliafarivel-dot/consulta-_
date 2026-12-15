import { RecepcionComponent } from './planillas/recepcion.component';
import { SelectorEmpleadorComponent } from './selector-empleador.component';
import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { CotizacionesPage } from './cotizaciones.page';
import { SeguimientoPlanillasComponent } from './planillas/seguimiento-planillas.component';
import { PlanillasPage } from './planillas/planillas.page';
import { RevisionOperacionComponent } from './planillas/revision-operacion.component';
import { MatrizPage } from './matriz/matriz.page';
import { ConveniosPage } from './convenios/convenios.page';
import { PlanillaSigepVistaComponent } from '../../shared/components/planilla-sigep-vista/planilla-sigep-vista.component';

const routes: Routes = [
  {
    path: '',
    component: CotizacionesPage,
    children: [
      { path: 'planillas', component: PlanillasPage },
      { path: 'matriz/consulta-anterior', component: MatrizPage },
      { path: 'matriz', redirectTo: 'reportes-generales', pathMatch: 'full' },
      { path: 'matriz-general', redirectTo: 'reportes-generales', pathMatch: 'full' },
      { path: 'reportes-generales', loadChildren: () => import('./matriz-general/matriz-general.module').then(m => m.MatrizGeneralModule) },
      { path: 'convenios', component: ConveniosPage },
      { path: '', redirectTo: 'planillas', pathMatch: 'full' },
      { path: '**', redirectTo: 'planillas' }
    ]
  }
];

@NgModule({
  declarations: [
    SelectorEmpleadorComponent,
    RecepcionComponent,
    CotizacionesPage,
    PlanillasPage,
    RevisionOperacionComponent,
    SeguimientoPlanillasComponent,
    MatrizPage,
    ConveniosPage,
    PlanillaSigepVistaComponent
  ],
  imports: [
    SharedModule,
    RouterModule.forChild(routes)
  ]
})
export class CotizacionesModule {}
