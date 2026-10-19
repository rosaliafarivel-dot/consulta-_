import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { FarmaciaPage } from './farmacia.page';
import { CatalogoPage } from './catalogo/catalogo.page';
import { InventarioPage } from './inventario/inventario.page';
import { DispensacionPage } from './dispensacion/dispensacion.page';
import { FarmacovigilanciaPage } from './farmacovigilancia/farmacovigilancia.page';
import { ReportesFarmaciaPage } from './reportes/reportes.page';

const routes: Routes = [
  {
    path: '',
    component: FarmaciaPage,
    children: [
      { path: 'catalogo', component: CatalogoPage },
      { path: 'inventario', component: InventarioPage },
      { path: 'dispensacion', component: DispensacionPage },
      { path: 'farmacovigilancia', component: FarmacovigilanciaPage },
      { path: 'reportes', component: ReportesFarmaciaPage },
      { path: '', redirectTo: 'catalogo', pathMatch: 'full' },
      { path: '**', redirectTo: 'catalogo' }
    ]
  }
];

@NgModule({
  declarations: [FarmaciaPage, CatalogoPage, InventarioPage, DispensacionPage, FarmacovigilanciaPage, ReportesFarmaciaPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class FarmaciaModule {}
