import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { AfiliacionPage } from './afiliacion.page';
import { PersonasPage } from './personas/personas.page';
import { RelacionesPage } from './relaciones/relaciones.page';
import { AvisoCotizacionComponent } from './empresas/aviso-cotizacion.component';
import { EmpresasPage } from './empresas/empresas.page';
import { PlanillaAfiliacionComponent } from './empresas/planilla-afiliacion.component';
import { VerificarDerechosPage } from './verificar-derechos/verificar-derechos.page';
import { SaneamientoPage } from './saneamiento/saneamiento.page';
import { CarnetsPage } from './carnets/carnets.page';
import { BajasPage } from './bajas/bajas.page';
import { PadronLegadoPage } from './padron-legado/padron-legado.page';
import { ReportesAfiliacionPage } from './reportes/reportes-afiliacion.page';
import { BajasTemporalesComponent } from './reportes/bajas-temporales.component';
import { CarnetsGestionComponent } from './carnets/carnets-gestion.component';
import { EditorFotoCarnetComponent } from './carnets/editor-foto-carnet.component';

const routes: Routes = [
  {
    path: '',
    component: AfiliacionPage,
    children: [
      { path: 'personas', component: PersonasPage },
      { path: 'titulares', component: PersonasPage, data: { rol: 'TITULAR' } },
      { path: 'beneficiarios', component: PersonasPage, data: { rol: 'BENEFICIARIO' } },
      { path: 'relaciones', component: RelacionesPage },
      { path: 'empresas', component: EmpresasPage },
      { path: 'verificar-derechos', component: VerificarDerechosPage },
      { path: 'saneamiento', component: SaneamientoPage },
      { path: 'carnets', component: CarnetsPage },
      { path: 'kardex', component: CarnetsPage, data: { vista: 'kardex' } },
      { path: 'bajas/lotes', redirectTo: '/subsidios/lotes', pathMatch: 'full' },
      { path: 'verificar-derechos/bajas', redirectTo: '/afiliacion/verificar-derechos?gestion=bajas', pathMatch: 'full' },
      { path: 'bajas', redirectTo: '/afiliacion/verificar-derechos?gestion=bajas', pathMatch: 'full' },
      { path: 'reportes', component: ReportesAfiliacionPage },
      { path: 'padron-legado', component: PadronLegadoPage },
      { path: 'incapacidades', redirectTo: '/subsidios/incapacidades', pathMatch: 'full' },
      { path: 'subsidios', redirectTo: '/subsidios/formularios', pathMatch: 'full' },
      { path: '', redirectTo: 'empresas', pathMatch: 'full' },
      { path: '**', redirectTo: 'empresas' }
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
    CarnetsGestionComponent,
    BajasPage,
    PadronLegadoPage,
    ReportesAfiliacionPage
  ],
  imports: [SharedModule, AvisoCotizacionComponent, PlanillaAfiliacionComponent, EditorFotoCarnetComponent, BajasTemporalesComponent, RouterModule.forChild(routes)]
})
export class AfiliacionModule {}
