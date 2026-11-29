import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { ImagenologiaPage } from './imagenologia.page';
import { DashboardPage } from './dashboard/dashboard.page';
import { SolicitudesImagenPage } from './solicitudes/solicitudes.page';
import { ProgramacionImagenPage } from './programacion/programacion.page';
import { InformesImagenPage } from './informes/informes.page';
import { EquipamientoPage } from './equipamiento/equipamiento.page';
import { FiltrarImagenPipe } from './filtrar-imagen.pipe';

const routes: Routes = [
  {
    path: '',
    component: ImagenologiaPage,
    children: [
      { path: 'dashboard',    component: DashboardPage },
      { path: 'solicitudes',  component: SolicitudesImagenPage },
      { path: 'programacion', component: ProgramacionImagenPage },
      { path: 'informes',     component: InformesImagenPage },
      { path: 'equipamiento', component: EquipamientoPage },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**', redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [ImagenologiaPage, DashboardPage, SolicitudesImagenPage, ProgramacionImagenPage, InformesImagenPage, EquipamientoPage, FiltrarImagenPipe],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class ImagenologiaModule {}
