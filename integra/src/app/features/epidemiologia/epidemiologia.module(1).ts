import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { CatalogoEpidemiologiaPage } from './catalogo/catalogo.page';
import { NotificacionesEpidemiologiaPage } from './notificaciones/notificaciones.page';

const routes: Routes = [
  {
    path: '',
    children: [
      { path: 'catalogo', component: CatalogoEpidemiologiaPage },
      { path: 'notificaciones', component: NotificacionesEpidemiologiaPage },
      { path: '', redirectTo: 'notificaciones', pathMatch: 'full' },
      { path: '**', redirectTo: 'notificaciones' }
    ]
  }
];

@NgModule({
  declarations: [CatalogoEpidemiologiaPage, NotificacionesEpidemiologiaPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class EpidemiologiaModule {}
