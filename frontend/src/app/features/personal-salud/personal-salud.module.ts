import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { PersonalSaludVistasModule } from './personal-salud-vistas.module';
import { PersonalSaludPage } from './personal-salud.page';
import { MedicosPersonalPage } from './medicos/medicos.page';
import { EnfermerasPage } from './enfermeras/enfermeras.page';

const routes: Routes = [
  {
    path: '',
    component: PersonalSaludPage,
    children: [
      { path: 'medicos',    component: MedicosPersonalPage },
      { path: 'enfermeras', component: EnfermerasPage },
      { path: '',           redirectTo: 'medicos', pathMatch: 'full' },
      { path: '**',         redirectTo: 'medicos' }
    ]
  }
];

@NgModule({
  declarations: [PersonalSaludPage, EnfermerasPage],
  imports: [SharedModule, PersonalSaludVistasModule, RouterModule.forChild(routes)]
})
export class PersonalSaludModule {}
