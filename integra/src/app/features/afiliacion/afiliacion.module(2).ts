import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { AfiliacionPage } from './afiliacion.page';
import { AseguradosPage } from './asegurados/asegurados.page';
import { BeneficiariosPage } from './beneficiarios/beneficiarios.page';
import { EmpresasPage } from './empresas/empresas.page';
import { ValidarDerechosPage } from './validar-derechos/validar-derechos.page';
const routes: Routes = [
  {
    path: '',
    component: AfiliacionPage,
    children: [
      { path: 'asegurados', component: AseguradosPage },
      { path: 'beneficiarios', component: BeneficiariosPage },
      { path: 'empresas', component: EmpresasPage },
      { path: 'validar-derechos', component: ValidarDerechosPage },
      { path: '', redirectTo: 'asegurados', pathMatch: 'full' },
      { path: '**', redirectTo: 'asegurados' }
    ]
  }
];

@NgModule({
  declarations: [AfiliacionPage, AseguradosPage, BeneficiariosPage, EmpresasPage, ValidarDerechosPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class AfiliacionModule {}
