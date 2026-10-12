import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { PerfilPage } from './perfil.page';

const routes: Routes = [{ path: '', component: PerfilPage }];

@NgModule({
  declarations: [PerfilPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class PerfilModule {}
