import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { IncapacidadesPage } from '../afiliacion/incapacidades/incapacidades.page';
import { AvisoCotizacionComponent } from '../afiliacion/empresas/aviso-cotizacion.component';
import { SubsidiosPage } from '../afiliacion/subsidios/subsidios.page';

import { ReingresoPage } from './reingreso/reingreso.page';
import { SelectorCertificadoComponent } from '../afiliacion/incapacidades/selector-certificado.component';

const routes: Routes = [
  { path: 'formularios', component: SubsidiosPage, data: { vista: 'formularios' } },
  { path: 'incapacidades', component: IncapacidadesPage },
  { path: 'reingreso', component: ReingresoPage },
  { path: 'reconocimientos', component: SubsidiosPage, data: { vista: 'reconocimientos' } },
  { path: 'lotes', component: SubsidiosPage, data: { vista: 'lotes' } },
  { path: '', redirectTo: 'formularios', pathMatch: 'full' },
  { path: '**', redirectTo: 'formularios' },
];

@NgModule({
  declarations: [IncapacidadesPage, SubsidiosPage, ReingresoPage, SelectorCertificadoComponent],
  imports: [SharedModule, AvisoCotizacionComponent, RouterModule.forChild(routes)],
})
export class SubsidiosModule {}
