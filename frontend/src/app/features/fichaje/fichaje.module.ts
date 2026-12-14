import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { ReservaVistasModule } from '../reserva-fichas/reserva-vistas.module';
import { PersonalSaludVistasModule } from '../personal-salud/personal-salud-vistas.module';
import { MedicosPersonalPage } from '../personal-salud/medicos/medicos.page';
import { ColaConsultoriosPage, ColaSignosPage } from './cola-fichaje.page';
import { CuposExtraPage } from './cupos-extra.page';
import { GestionConsultoriosFichajePage } from './gestion-consultorios-fichaje.page';
import { HorariosFichajePage } from './horarios-fichaje.page';
import { LlamadosPage } from './llamados.page';
import { TurnosFichajePage } from './turnos-fichaje.page';
import { fichajeGuard } from './fichaje.guard';

const routes: Routes = [{
  path: '',
  canActivateChild: [fichajeGuard],
  children: [
    { path: 'turnos', component: TurnosFichajePage },
    { path: 'turnos/solicitudes', component: CuposExtraPage, data: { coordinacion: false } },
    { path: 'signos-vitales', component: ColaSignosPage },
    { path: 'consultorios', component: ColaConsultoriosPage },
    { path: 'gestion-consultorios', component: GestionConsultoriosFichajePage },
    { path: 'profesionales', component: MedicosPersonalPage },
    { path: 'horarios', component: HorariosFichajePage },
    { path: 'horarios/cupos-extra', component: CuposExtraPage, data: { coordinacion: true } },
    { path: 'llamados', component: LlamadosPage },
    { path: '', redirectTo: 'turnos', pathMatch: 'full' },
    { path: '**', redirectTo: 'turnos' }
  ]
}];

@NgModule({
  declarations: [
    ColaSignosPage,
    ColaConsultoriosPage,
    LlamadosPage,
    CuposExtraPage,
    TurnosFichajePage,
    HorariosFichajePage,
    GestionConsultoriosFichajePage,
  ],
  imports: [
    SharedModule,
    ReservaVistasModule,
    PersonalSaludVistasModule,
    RouterModule.forChild(routes),
  ]
})
export class FichajeModule {}
