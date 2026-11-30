import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { CafeteriaPage } from './cafeteria.page';
import { VentasCafPage } from './ventas/ventas.page';
import { PedidosCafPage } from './pedidos/pedidos.page';
import { CajaCafPage } from './caja/caja.page';
import { CatalogoCafPage } from './catalogo/catalogo.page';
import { InventarioCafPage } from './inventario/inventario.page';
import { ClientesCafPage } from './clientes/clientes.page';
import { PromocionesCafPage } from './promociones/promociones.page';
import { ReportesCafPage } from './reportes/reportes.page';
import { NotificacionesCafComponent } from './notificaciones/notificaciones.component';
import { CafImagenComponent } from './imagen/imagen.component';

// Cada ruta coincide con un menú de cafeteria-navegacion.json (2501–2508).
// El acceso por rol lo controla el menú (menu_rol) y, en definitiva, la API (requireRole).
const routes: Routes = [
  {
    path: '',
    component: CafeteriaPage,
    children: [
      { path: 'ventas', component: VentasCafPage },
      { path: 'pedidos', component: PedidosCafPage },
      { path: 'caja', component: CajaCafPage },
      { path: 'catalogo', component: CatalogoCafPage },
      { path: 'inventario', component: InventarioCafPage },
      { path: 'clientes', component: ClientesCafPage },
      { path: 'promociones', component: PromocionesCafPage },
      { path: 'reportes', component: ReportesCafPage },
      { path: '', redirectTo: 'ventas', pathMatch: 'full' },
      { path: '**', redirectTo: 'ventas' }
    ]
  }
];

@NgModule({
  declarations: [
    CafeteriaPage, VentasCafPage, PedidosCafPage, CajaCafPage, CatalogoCafPage,
    InventarioCafPage, ClientesCafPage, PromocionesCafPage, ReportesCafPage, NotificacionesCafComponent, CafImagenComponent
  ],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class CafeteriaModule {}
