import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { SharedModule } from '../../shared/shared.module';
import { MedicinaTrabajoPage } from './medicina-trabajo.page';
import { CamposComponent } from './componentes/campos.component';
import { CorregirComponent } from './componentes/corregir.component';
import { PaginasComponent } from './componentes/paginas.component';
import { PestanasComponent } from './componentes/pestanas.component';
import { AuditoriaPage } from './pages/auditoria.page';
import { BloqueosPage } from './pages/bloqueos.page';
import { CertificadoPage } from './pages/certificado.page';
import { ConfiguracionPage } from './pages/configuracion.page';
import { EmpresasPage } from './pages/empresas.page';
import { EnfermeriaPage } from './pages/enfermeria.page';
import { ExamenDetallePage } from './pages/examen-detalle.page';
import { ExamenFormPage } from './pages/examen-form.page';
import { ExamenesPage } from './pages/examenes.page';
import { FichasPage } from './pages/fichas.page';
import { HistorialPage } from './pages/historial.page';
import { IncapacidadDetallePage } from './pages/incapacidad-detalle.page';
import { IncapacidadFormPage } from './pages/incapacidad-form.page';
import { IncapacidadesPage } from './pages/incapacidades.page';
import { InformeFormPage } from './pages/informe-form.page';
import { InformesPage } from './pages/informes.page';
import { InicioPage } from './pages/inicio.page';
import { MedicosPage } from './pages/medicos.page';
import { RecepcionPage } from './pages/recepcion.page';
import { RegistrosPage } from './pages/registros.page';
import { ReportePage } from './pages/reporte.page';
import { RevisionPage } from './pages/revision.page';
import { SeguimientoPage } from './pages/seguimiento.page';
import { SignosPage } from './pages/signos.page';
import { UsuariosPage } from './pages/usuarios.page';
import { REPORTES } from './reportes';
import { TRAMITES } from './tramites';

const AREAS = ['laboratorio', 'rayos-x'];

const rutas: Routes = [{
  path: '', component: MedicinaTrabajoPage, children: [
    { path: '', pathMatch: 'full', redirectTo: 'inicio' },
    { path: 'inicio', component: InicioPage },
    { path: 'medicos', component: MedicosPage },
    { path: 'enfermeria', component: EnfermeriaPage },
    { path: 'empresas', component: EmpresasPage },
    // Pre, Post y Control comparten pantallas.
    ...TRAMITES.reduce<Routes>((todas, tramite) => todas.concat([
      { path: tramite.ruta, component: ExamenesPage, data: { tramite } },
      { path: `${tramite.ruta}/nuevo`, component: ExamenFormPage, data: { tramite } },
      { path: `${tramite.ruta}/:id`, component: ExamenDetallePage, data: { tramite } },
      { path: `${tramite.ruta}/:id/editar`, component: ExamenFormPage, data: { tramite } },
    ]), []),
    { path: 'incapacidades', component: IncapacidadesPage },
    { path: 'incapacidades/nuevo', component: IncapacidadFormPage },
    { path: 'incapacidades/:id', component: IncapacidadDetallePage },
    { path: 'incapacidades/:id/editar', component: IncapacidadFormPage },
    { path: 'fichas', component: FichasPage },
    { path: 'bloqueos', component: BloqueosPage },
    { path: 'signos', component: SignosPage },
    { path: 'revision', component: RevisionPage },
    { path: 'certificado/:id', component: CertificadoPage },
    { path: 'historial', component: HistorialPage },
    { path: 'seguimiento', component: SeguimientoPage },
    { path: 'registro-administrativo', component: RegistrosPage },
    ...REPORTES.map(reporte => ({ path: reporte.ruta, component: ReportePage, data: { reporte } })),
    ...AREAS.reduce<Routes>((todas, area) => todas.concat([
      { path: `informes-${area}`, component: InformesPage, data: { area } },
      { path: `informes-${area}/:id/:clase`, component: InformeFormPage, data: { area } },
      { path: `recepcion-${area}`, component: RecepcionPage, data: { area } },
    ]), []),
    { path: 'usuarios', component: UsuariosPage },
    { path: 'configuracion', component: ConfiguracionPage },
    { path: 'auditoria', component: AuditoriaPage },
    { path: '**', redirectTo: 'inicio' },
  ],
}];

@NgModule({
  imports: [CommonModule, FormsModule, IonicModule, SharedModule, RouterModule.forChild(rutas)],
  declarations: [
    MedicinaTrabajoPage, CamposComponent, CorregirComponent, PaginasComponent, PestanasComponent,
    AuditoriaPage, BloqueosPage, CertificadoPage, ConfiguracionPage, EmpresasPage, EnfermeriaPage,
    ExamenDetallePage, ExamenFormPage, ExamenesPage, FichasPage, HistorialPage, IncapacidadDetallePage,
    IncapacidadFormPage, IncapacidadesPage, InformeFormPage, InformesPage, InicioPage, MedicosPage,
    RecepcionPage, RegistrosPage, ReportePage, RevisionPage, SeguimientoPage, SignosPage,
    UsuariosPage,
  ],
})
export class MedicinaTrabajoModule {}
