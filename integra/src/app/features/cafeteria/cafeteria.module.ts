import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { CafeteriaPage } from './cafeteria.page';
import { VentasCafPage } from './ventas/ventas.page';
import { PedidosCafPage } from './pedidos/pedidos.page';

// Pendientes de portar desde PHP: caja (cierre/historial), catálogo, inventario,
// clientes, promociones y reportes. Se añaden aquí como hijos de la misma ruta.
const routes: Routes = [
  {
    path: '',
    component: CafeteriaPage,
    children: [
      { path: 'ventas', component: VentasCafPage },
      { path: 'pedidos', component: PedidosCafPage },
      { path: '', redirectTo: 'ventas', pathMatch: 'full' },
      { path: '**', redirectTo: 'ventas' }
    ]
  }
];

@NgModule({
  declarations: [CafeteriaPage, VentasCafPage, PedidosCafPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class CafeteriaModule {}
