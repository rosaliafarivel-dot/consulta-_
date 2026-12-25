import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { SharedModule } from '../../shared/shared.module';
import { AlmacenesPruebaPage } from './almacenes-prueba.page';
import { PedidoFormComponent } from './pedido-form.component';
import { TablaMovimientosComponent } from './tabla-movimientos.component';
import { AuditoriaPage } from './pages/auditoria.page';
import { FuncionesPage } from './pages/funciones.page';
import { GestionesPage } from './pages/gestiones.page';
import { ImportarPage } from './pages/importar.page';
import { InicioPage } from './pages/inicio.page';
import { KardexPage } from './pages/kardex.page';
import { LotesPage } from './pages/lotes.page';
import { MovimientosPage } from './pages/movimientos.page';
import { ProductosPage } from './pages/productos.page';
import { ReportesPage } from './pages/reportes.page';
import { SolicitudDetallePage } from './pages/solicitud-detalle.page';
import { SolicitudNuevaPage } from './pages/solicitud-nueva.page';
import { SolicitudesPage } from './pages/solicitudes.page';
import { VencidosPage } from './pages/vencidos.page';

const rutas: Routes = [{
  path: '', component: AlmacenesPruebaPage, children: [
    { path: '', pathMatch: 'full', redirectTo: 'inicio' },
    { path: 'inicio', component: InicioPage },
    { path: 'productos', component: ProductosPage },
    { path: 'lotes', component: LotesPage },
    { path: 'movimientos', component: MovimientosPage },
    { path: 'kardex', component: KardexPage },
    { path: 'solicitudes', component: SolicitudesPage },
    { path: 'solicitudes/nueva', component: SolicitudNuevaPage },
    { path: 'solicitudes/:id', component: SolicitudDetallePage },
    { path: 'vencidos', component: VencidosPage },
    { path: 'reportes', component: ReportesPage },
    { path: 'importar', component: ImportarPage },
    { path: 'gestiones', component: GestionesPage },
    { path: 'funciones', component: FuncionesPage },
    { path: 'auditoria', component: AuditoriaPage },
    { path: '**', redirectTo: 'inicio' },
  ],
}];

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, SharedModule, RouterModule.forChild(rutas)],
  declarations: [
    AlmacenesPruebaPage, PedidoFormComponent, TablaMovimientosComponent, AuditoriaPage, FuncionesPage, GestionesPage, ImportarPage, InicioPage, KardexPage,
    LotesPage, MovimientosPage, ProductosPage, ReportesPage, SolicitudDetallePage, SolicitudNuevaPage, SolicitudesPage, VencidosPage,
  ],
})
export class AlmacenesPruebaModule {}
