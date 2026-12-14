import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { RrhhPage } from './rrhh.page';

const routes: Routes = [
  { path: 'control-personal', loadChildren: () => import('../control-personal/control-personal.module').then(m => m.ControlPersonalModule) },
  { path: '', component: RrhhPage }
];

@NgModule({ declarations: [RrhhPage], imports: [SharedModule, RouterModule.forChild(routes)] })
export class RrhhModule {}
