import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { InteroperabilidadAdminPage } from './interoperabilidad.page';
import { TokensPage } from './tokens/tokens.page';
import { AccesosPage } from './accesos/accesos.page';
import { EndpointsPage } from './endpoints/endpoints.page';
import { InteroperabilidadPage } from './transporte/interoperabilidad.page';

const routes: Routes = [
  {
    path: '',
    component: InteroperabilidadAdminPage,
    children: [
      { path: 'tokens', component: TokensPage },
      { path: 'endpoints', component: EndpointsPage },
      { path: 'accesos', component: AccesosPage },
      { path: 'hl7', component: InteroperabilidadPage, data: { pestania: 'hl7' } },
      { path: 'pacs', component: InteroperabilidadPage, data: { pestania: 'dicom' } },
      { path: 'transporte', redirectTo: 'hl7', pathMatch: 'full' },
      { path: '', redirectTo: 'tokens', pathMatch: 'full' },
      { path: '**', redirectTo: 'tokens' }
    ]
  }
];

@NgModule({
  declarations: [InteroperabilidadAdminPage, TokensPage, AccesosPage, EndpointsPage, InteroperabilidadPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class InteroperabilidadModule {}
