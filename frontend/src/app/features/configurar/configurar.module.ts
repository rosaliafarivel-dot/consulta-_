import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { ConfigurarPage } from './configurar.page';
import { EstablecimientosPage } from './establecimientos/establecimientos.page';
import { NuevoEstablecimientoPage } from './establecimientos/nuevo/nuevo-establecimiento.page';

const routes: Routes = [
  {
    path: '',
    component: ConfigurarPage,
    children: [
      { path: 'establecimientos', component: EstablecimientosPage },
      { path: 'establecimientos/nuevo', component: NuevoEstablecimientoPage },
      { path: '', redirectTo: 'establecimientos', pathMatch: 'full' },
      { path: '**', redirectTo: 'establecimientos' }
    ]
  }
];

@NgModule({
  declarations: [ConfigurarPage, EstablecimientosPage, NuevoEstablecimientoPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class ConfigurarModule {}
