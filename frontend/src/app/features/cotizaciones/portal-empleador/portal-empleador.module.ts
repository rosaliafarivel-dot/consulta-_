import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../../shared/shared.module';
import { PortalEmpleadorPage } from './portal-empleador.page';

import { EvolucionMoraComponent } from './evolucion-mora.component';
import { ValidacionPlanillasComponent } from './validacion-planillas.component';
import { SelectorPagadorComponent } from './selector-pagador.component';

const routes: Routes = [{ path: '', component: PortalEmpleadorPage }];

@NgModule({
  declarations: [PortalEmpleadorPage, EvolucionMoraComponent, ValidacionPlanillasComponent, SelectorPagadorComponent],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class PortalEmpleadorModule {}
