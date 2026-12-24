import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { VigenciaDerechosSharedModule } from '../afiliacion/vigencia-derechos-shared.module';
import { HistorialActividadPage } from '../afiliacion/historial-actividad/historial-actividad.page';
import { IncapacidadesPage } from '../afiliacion/incapacidades/incapacidades.page';
import { ReportesAfiliacionPage } from '../afiliacion/reportes/reportes-afiliacion.page';
import { VerificarDerechosPage } from '../afiliacion/verificar-derechos/verificar-derechos.page';

const routes: Routes = [
  { path: '', component: VerificarDerechosPage, pathMatch: 'full' },
  { path: 'incapacidades', component: IncapacidadesPage },
  { path: 'reportes', component: ReportesAfiliacionPage },
  { path: 'historial-de-actividad', component: HistorialActividadPage },
  { path: '**', redirectTo: '' }
];

@NgModule({
  imports: [VigenciaDerechosSharedModule, RouterModule.forChild(routes)]
})
export class VigenciaDerechosModule {}
