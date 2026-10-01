import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { ConsultasPage } from './consultas/consultas.page';

const routes: Routes = [
  { path: 'consultas', component: ConsultasPage },
  { path: '',          redirectTo: 'consultas', pathMatch: 'full' },
  { path: '**',        redirectTo: 'consultas' }
];

@NgModule({
  declarations: [ConsultasPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class OdontologiaModule {}
