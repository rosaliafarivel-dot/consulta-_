import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { TrabajoSocialPage } from './trabajo-social.page';
import { CasosPage } from './casos/casos.page';

const routes: Routes = [
  {
    path: '',
    component: TrabajoSocialPage,
    children: [
      { path: 'casos', component: CasosPage },
      { path: '',      redirectTo: 'casos', pathMatch: 'full' },
      { path: '**',    redirectTo: 'casos' }
    ]
  }
];

@NgModule({
  declarations: [TrabajoSocialPage, CasosPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class TrabajoSocialModule {}
