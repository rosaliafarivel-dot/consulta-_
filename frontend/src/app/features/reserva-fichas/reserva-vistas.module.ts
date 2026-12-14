import { NgModule } from '@angular/core';
import { SharedModule } from '../../shared/shared.module';
import { NuevaReservaPage } from './nueva/nueva.page';
import { PlanificacionPage } from './planificacion/planificacion.page';
import { AgendaPage } from './agenda/agenda.page';
import { EspecialidadesPage } from './especialidades/especialidades.page';
import { ConsultoriosPage } from './consultorios/consultorios.page';

@NgModule({
  declarations: [
    NuevaReservaPage,
    PlanificacionPage,
    AgendaPage,
    EspecialidadesPage,
    ConsultoriosPage,
  ],
  imports: [SharedModule],
  exports: [
    NuevaReservaPage,
    PlanificacionPage,
    AgendaPage,
    EspecialidadesPage,
    ConsultoriosPage,
  ],
})
export class ReservaVistasModule {}
