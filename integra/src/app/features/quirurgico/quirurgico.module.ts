import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { QuirurgicoPage } from './quirurgico.page';
import { DashboardPage } from './dashboard/dashboard.page';
import { ProgramacionQuirurgicoPage } from './programacion/programacion.page';
import { QuirofanosPage } from './quirofanos/quirofanos.page';
import { PreoperatorioPage } from './preoperatorio/preoperatorio.page';
import { IntraoperatorioPage } from './intraoperatorio/intraoperatorio.page';
import { PostoperatorioPage } from './postoperatorio/postoperatorio.page';
import { ConsentimientosProcedimientoPage } from './consentimientos/consentimientos.page';

const routes: Routes = [
  {
    path: '',
    component: QuirurgicoPage,
    children: [
      { path: 'dashboard', component: DashboardPage },
      { path: 'programacion', component: ProgramacionQuirurgicoPage },
      { path: 'quirofanos', component: QuirofanosPage },
      { path: 'preoperatorio', component: PreoperatorioPage },
      { path: 'intraoperatorio', component: IntraoperatorioPage },
      { path: 'postoperatorio', component: PostoperatorioPage },
      { path: 'consentimientos', component: ConsentimientosProcedimientoPage },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**', redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [QuirurgicoPage, DashboardPage, ProgramacionQuirurgicoPage, QuirofanosPage, PreoperatorioPage, IntraoperatorioPage, PostoperatorioPage, ConsentimientosProcedimientoPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class QuirurgicoModule {}
