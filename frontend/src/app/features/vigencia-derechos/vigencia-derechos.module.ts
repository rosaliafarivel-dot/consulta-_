import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { VigenciaDerechosSharedModule } from '../afiliacion/vigencia-derechos-shared.module';
import { BajasPage } from '../afiliacion/bajas/bajas.page';
import { HistorialActividadPage } from '../afiliacion/historial-actividad/historial-actividad.page';
import { IncapacidadesPage } from '../afiliacion/incapacidades/incapacidades.page';
import { ReportesAfiliacionPage } from '../afiliacion/reportes/reportes-afiliacion.page';
import { VerificarDerechosPage } from '../afiliacion/verificar-derechos/verificar-derechos.page';

const routes: Routes = [
  { path: '', redirectTo: 'consulta', pathMatch: 'full' },
  { path: 'consulta', component: VerificarDerechosPage },
  { path: 'incapacidades', component: IncapacidadesPage },
  { path: 'reportes', component: ReportesAfiliacionPage },
  { path: 'historial-de-actividad', component: HistorialActividadPage },
  { path: 'bajas', component: BajasPage },
  { path: '**', redirectTo: '' }
];

@NgModule({
  imports: [VigenciaDerechosSharedModule, RouterModule.forChild(routes)]
})
export class VigenciaDerechosModule {}
