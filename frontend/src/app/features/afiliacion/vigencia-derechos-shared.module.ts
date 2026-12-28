import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { BajasPage } from './bajas/bajas.page';
import { HistorialActividadPage } from './historial-actividad/historial-actividad.page';
import { IncapacidadesPage } from './incapacidades/incapacidades.page';
import { SelectorCertificadoComponent } from './incapacidades/selector-certificado.component';
import { ReportesAfiliacionPage } from './reportes/reportes-afiliacion.page';
import { BajasTemporalesComponent } from './reportes/bajas-temporales.component';
import { VerificarDerechosPage } from './verificar-derechos/verificar-derechos.page';
import { VigenciaContextoComponent, VigenciaPanelLinkComponent, VolverVigenciaComponent } from './vigencia-encabezado.component';

@NgModule({
  declarations: [
    VigenciaContextoComponent,
    VigenciaPanelLinkComponent,
    VolverVigenciaComponent,
    BajasPage,
    HistorialActividadPage,
    IncapacidadesPage,
    SelectorCertificadoComponent,
    ReportesAfiliacionPage,
    VerificarDerechosPage
  ],
  imports: [SharedModule, BajasTemporalesComponent],
  exports: [
    BajasPage,
    HistorialActividadPage,
    IncapacidadesPage,
    ReportesAfiliacionPage,
    VerificarDerechosPage,
    VolverVigenciaComponent
  ]
})
export class VigenciaDerechosSharedModule {}
