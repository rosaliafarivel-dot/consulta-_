import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { DonantesPage } from './donantes/donantes.page';
import { InventarioPage } from './inventario/inventario.page';
import { SolicitudesPage } from './solicitudes/solicitudes.page';

const routes: Routes = [
  { path: 'donantes', component: DonantesPage },
  { path: 'inventario', component: InventarioPage },
  { path: 'solicitudes', component: SolicitudesPage },
  { path: '', redirectTo: 'solicitudes', pathMatch: 'full' },
  { path: '**', redirectTo: 'solicitudes' }
];

@NgModule({
  declarations: [DonantesPage, InventarioPage, SolicitudesPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class BancoSangreModule {}
