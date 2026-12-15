import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { SharedModule } from '../../../shared/shared.module';
import { VerificarDocumentoPage } from './verificar-documento.page';

@NgModule({
  declarations: [VerificarDocumentoPage],
  imports: [SharedModule, RouterModule.forChild([{ path: '', component: VerificarDocumentoPage }])]
})
export class VerificarDocumentoModule {}
