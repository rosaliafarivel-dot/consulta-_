import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { FarmaciaPage } from './farmacia.page';
import { InicioFarmaciaPage } from './inicio/inicio.page';
import { CatalogoPage } from './catalogo/catalogo.page';
import { InventarioPage } from './inventario/inventario.page';
import { DispensacionPage } from './dispensacion/dispensacion.page';
import { FarmacovigilanciaPage } from './farmacovigilancia/farmacovigilancia.page';
import { ReportesFarmaciaPage } from './reportes/reportes.page';
// Antes módulo aparte "Farmadoc" (reporte mensual de movimientos de insumos por sucursal).
import { MovimientoMensualPage } from './movimiento-mensual/movimiento-mensual.page';
import { HistorialPage } from './historial/historial.page';
import { ValidarPage } from './validar/validar.page';
import { DashboardFarmadocPage } from './dashboard/dashboard.page';
import { InsumosPage } from './insumos/insumos.page';
import { OrganizacionPage } from './organizacion/organizacion.page';
import { NotificacionesFarmadocPage } from './notificaciones/notificaciones.page';

const routes: Routes = [
  {
    path: '',
    component: FarmaciaPage,
    children: [
      { path: 'inicio', component: InicioFarmaciaPage },
      // Farmacia hospitalaria
      { path: 'catalogo', component: CatalogoPage },
      { path: 'inventario', component: InventarioPage },
      { path: 'dispensacion', component: DispensacionPage },
      { path: 'farmacovigilancia', component: FarmacovigilanciaPage },
      { path: 'reportes', component: ReportesFarmaciaPage },
      // Kardex mensual por sucursal (ex Farmadoc)
      { path: 'movimiento-mensual', component: MovimientoMensualPage },
      { path: 'historial', component: HistorialPage },
      { path: 'historial/:id', component: HistorialPage },
      { path: 'validar', component: ValidarPage },
      { path: 'dashboard', component: DashboardFarmadocPage },
      { path: 'insumos', component: InsumosPage },
      { path: 'organizacion', component: OrganizacionPage },
      { path: 'notificaciones', component: NotificacionesFarmadocPage },
      { path: '', redirectTo: 'inicio', pathMatch: 'full' },
      { path: '**', redirectTo: 'inicio' }
    ]
  }
];

@NgModule({
  declarations: [
    FarmaciaPage, InicioFarmaciaPage, CatalogoPage, InventarioPage, DispensacionPage, FarmacovigilanciaPage,
    ReportesFarmaciaPage, MovimientoMensualPage, HistorialPage, ValidarPage, DashboardFarmadocPage,
    InsumosPage, OrganizacionPage, NotificacionesFarmadocPage
  ],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class FarmaciaModule {}
