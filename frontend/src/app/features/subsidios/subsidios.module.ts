import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { AvisoCotizacionComponent } from '../afiliacion/empresas/aviso-cotizacion.component';
import { SubsidiosPage } from '../afiliacion/subsidios/subsidios.page';

import { ReingresoPage } from './reingreso/reingreso.page';

const routes: Routes = [
  { path: 'formularios', component: SubsidiosPage, data: { vista: 'formularios' } },
  { path: 'incapacidades', redirectTo: '/vigencia-derechos/incapacidades', pathMatch: 'full' },
  { path: 'reingreso', component: ReingresoPage },
  { path: 'reconocimientos', component: SubsidiosPage, data: { vista: 'reconocimientos' } },
  { path: 'lotes', component: SubsidiosPage, data: { vista: 'lotes' } },
  { path: '', redirectTo: 'formularios', pathMatch: 'full' },
  { path: '**', redirectTo: 'formularios' },
];

@NgModule({
  declarations: [SubsidiosPage, ReingresoPage],
  imports: [SharedModule, AvisoCotizacionComponent, RouterModule.forChild(routes)],
})
export class SubsidiosModule {}
