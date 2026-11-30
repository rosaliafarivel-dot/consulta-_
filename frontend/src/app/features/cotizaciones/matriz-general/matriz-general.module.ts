import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../../shared/shared.module';
import { MatrizGeneralPage } from './matriz-general.page';
import { EstadoIngresosComponent } from './estado-ingresos/estado-ingresos.component';
import { MatrizComponent } from './matriz/matriz.component';
import { KardexComponent } from './kardex/kardex.component';
import { DetalleMoraComponent } from './detalle-mora/detalle-mora.component';
import { DetalleEmpresaMoraComponent } from './detalle-mora/detalle-empresa-mora.component';

export const MATRIZ_GENERAL_ROUTES: Routes = [
  {
    path: '',
    component: MatrizGeneralPage,
    children: [
      { path: 'estado-ingresos', component: EstadoIngresosComponent },
      { path: 'matriz', component: MatrizComponent },
      { path: 'kardex', component: KardexComponent },
      { path: 'detalle-mora', component: DetalleMoraComponent },
      { path: '', redirectTo: 'estado-ingresos', pathMatch: 'full' },
      { path: '**', redirectTo: 'estado-ingresos' }
    ]
  }
];

@NgModule({
  declarations: [
    MatrizGeneralPage,
    EstadoIngresosComponent,
    MatrizComponent,
    KardexComponent,
    DetalleMoraComponent,
    DetalleEmpresaMoraComponent
  ],
  imports: [SharedModule, RouterModule.forChild(MATRIZ_GENERAL_ROUTES)]
})
export class MatrizGeneralModule {}
