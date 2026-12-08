import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../../shared/shared.module';
import { LoginPage } from './login.page';
import { MapaBoliviaLoginComponent } from './components/mapa-bolivia-login/mapa-bolivia-login.component';

const routes: Routes = [{ path: '', component: LoginPage }];

@NgModule({
  declarations: [LoginPage, MapaBoliviaLoginComponent],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class LoginModule {}
