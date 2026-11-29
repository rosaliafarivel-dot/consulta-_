import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { RrhhPage } from './rrhh.page';

const routes: Routes = [{ path: '', component: RrhhPage }];

@NgModule({ declarations: [RrhhPage], imports: [SharedModule, RouterModule.forChild(routes)] })
export class RrhhModule {}
