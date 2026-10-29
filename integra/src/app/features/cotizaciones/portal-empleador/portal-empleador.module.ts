import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../../shared/shared.module';
import { PortalEmpleadorPage } from './portal-empleador.page';

const routes: Routes = [{ path: '', component: PortalEmpleadorPage }];

@NgModule({
  declarations: [PortalEmpleadorPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class PortalEmpleadorModule {}
