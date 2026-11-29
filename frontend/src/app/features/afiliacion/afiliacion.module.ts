import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { AfiliacionPage } from './afiliacion.page';
import { PersonasPage } from './personas/personas.page';
import { RelacionesPage } from './relaciones/relaciones.page';
import { EmpresasPage } from './empresas/empresas.page';
import { VerificarDerechosPage } from './verificar-derechos/verificar-derechos.page';
import { SaneamientoPage } from './saneamiento/saneamiento.page';
import { CarnetsPage } from './carnets/carnets.page';
import { BajasPage } from './bajas/bajas.page';
import { PadronLegadoPage } from './padron-legado/padron-legado.page';
import { IncapacidadesPage } from './incapacidades/incapacidades.page';
import { SubsidiosPage } from './subsidios/subsidios.page';

const routes: Routes = [
  {
    path: '',
    component: AfiliacionPage,
    children: [
      { path: 'personas', component: PersonasPage },
      { path: 'relaciones', component: RelacionesPage },
      { path: 'empresas', component: EmpresasPage },
      { path: 'verificar-derechos', component: VerificarDerechosPage },
      { path: 'saneamiento', component: SaneamientoPage },
      { path: 'carnets', component: CarnetsPage },
      { path: 'bajas', component: BajasPage },
      { path: 'padron-legado', component: PadronLegadoPage },
      { path: 'incapacidades', component: IncapacidadesPage },
      { path: 'subsidios', component: SubsidiosPage },
      { path: '', redirectTo: 'personas', pathMatch: 'full' },
      { path: '**', redirectTo: 'personas' }
    ]
  }
];

@NgModule({
  declarations: [
    AfiliacionPage,
    PersonasPage,
    RelacionesPage,
    EmpresasPage,
    VerificarDerechosPage,
    SaneamientoPage,
    CarnetsPage,
    BajasPage,
    PadronLegadoPage,
    IncapacidadesPage
    ,SubsidiosPage
  ],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class AfiliacionModule {}
