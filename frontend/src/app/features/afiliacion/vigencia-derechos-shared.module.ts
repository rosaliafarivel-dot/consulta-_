import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { BajasPage } from './bajas/bajas.page';
import { IncapacidadesPage } from './incapacidades/incapacidades.page';
import { SelectorCertificadoComponent } from './incapacidades/selector-certificado.component';
import { ReportesAfiliacionPage } from './reportes/reportes-afiliacion.page';
import { BajasTemporalesComponent } from './reportes/bajas-temporales.component';
import { VerificarDerechosPage } from './verificar-derechos/verificar-derechos.page';

@NgModule({
  declarations: [
    BajasPage,
    IncapacidadesPage,
    SelectorCertificadoComponent,
    ReportesAfiliacionPage,
    VerificarDerechosPage
  ],
  imports: [SharedModule, BajasTemporalesComponent],
  exports: [
    IncapacidadesPage,
    ReportesAfiliacionPage,
    VerificarDerechosPage
  ]
})
export class VigenciaDerechosSharedModule {}
