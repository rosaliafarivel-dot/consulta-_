import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { VacunacionPage } from './vacunacion.page';
import { CatalogoPage } from './catalogo/catalogo.page';
import { AplicacionesPage } from './aplicaciones/aplicaciones.page';

const routes: Routes = [
  {
    path: '',
    component: VacunacionPage,
    children: [
      { path: 'catalogo', component: CatalogoPage },
      { path: 'aplicaciones', component: AplicacionesPage },
      { path: '', redirectTo: 'aplicaciones', pathMatch: 'full' },
      { path: '**', redirectTo: 'aplicaciones' }
    ]
  }
];

@NgModule({
  declarations: [VacunacionPage, CatalogoPage, AplicacionesPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class VacunacionModule {}
