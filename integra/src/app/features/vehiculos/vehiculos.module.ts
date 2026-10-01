import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { VehiculosPage } from './vehiculos.page';
import { DashboardVehiculosPage } from './dashboard/dashboard.page';
import { VehiculosListaPage } from './vehiculos/vehiculos.page';
import { ConductoresPage } from './conductores/conductores.page';
import { AsignacionesPage } from './asignaciones/asignaciones.page';
import { SalidasPage } from './salidas/salidas.page';
import { MantenimientosPage } from './mantenimientos/mantenimientos.page';
import { TalleresPage } from './talleres/talleres.page';
import { RepuestosPage } from './repuestos/repuestos.page';
import { FlotaPage as FlotaAmbulanciasPage } from '../ambulancias/flota/flota.page';
import { PersonalAmbulanciaPage } from '../ambulancias/personal/personal.page';
import { ProgramacionPage as ProgramacionAmbulanciasPage } from '../ambulancias/programacion/programacion.page';
import { ServiciosAmbulanciaPage } from '../ambulancias/servicios/servicios.page';

const routes: Routes = [
  {
    path: '',
    component: VehiculosPage,
    children: [
      { path: 'dashboard',    component: DashboardVehiculosPage },
      { path: 'flota',        component: VehiculosListaPage },
      { path: 'conductores',  component: ConductoresPage },
      { path: 'asignaciones', component: AsignacionesPage },
      { path: 'salidas',      component: SalidasPage },
      { path: 'mantenimiento', component: MantenimientosPage },
      { path: 'talleres',      component: TalleresPage },
      { path: 'repuestos',     component: RepuestosPage },
      { path: 'ambulancias/flota', redirectTo: 'ambulancias', pathMatch: 'full' },
      { path: 'ambulancias/gestion', component: FlotaAmbulanciasPage },
      { path: 'ambulancias', component: VehiculosListaPage, data: { categoriaInicial: 'ambulancias' } },
      { path: 'ambulancias/personal', component: PersonalAmbulanciaPage },
      { path: 'ambulancias/programacion', component: ProgramacionAmbulanciasPage },
      { path: 'ambulancias/servicios', component: ServiciosAmbulanciaPage },
      { path: 'rastreo', component: VehiculosListaPage, data: { vistaInicial: 'mapa' } },
      { path: '',             redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**',           redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [VehiculosPage, DashboardVehiculosPage, VehiculosListaPage, ConductoresPage, AsignacionesPage, SalidasPage,
    MantenimientosPage, TalleresPage, RepuestosPage, FlotaAmbulanciasPage,
    PersonalAmbulanciaPage, ProgramacionAmbulanciasPage, ServiciosAmbulanciaPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class VehiculosModule {}
