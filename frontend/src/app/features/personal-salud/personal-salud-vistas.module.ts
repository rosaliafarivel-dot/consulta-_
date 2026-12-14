import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { MedicosPersonalPage } from './medicos/medicos.page';

@NgModule({
  declarations: [MedicosPersonalPage],
  imports: [SharedModule],
  exports: [MedicosPersonalPage],
})
export class PersonalSaludVistasModule {}
