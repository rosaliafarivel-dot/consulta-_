import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { RouterModule } from '@angular/router';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';

import { ModuloMenuComponent } from './components/modulo-menu/modulo-menu.component';
import { EnConstruccionPage } from './components/en-construccion/en-construccion.page';
import { PatientHeaderComponent } from './components/patient-header/patient-header.component';

// Librería de diseño Integra 2.0
import { StatusChipComponent } from './components/status-chip/status-chip.component';
import { EmptyStateComponent } from './components/empty-state/empty-state.component';
import { LoadingStateComponent } from './components/loading-state/loading-state.component';
import { SuccessInlineComponent } from './components/success-inline/success-inline.component';
import { SectionCardComponent } from './components/section-card/section-card.component';
import { StatCardComponent } from './components/stat-card/stat-card.component';
import { StatRowComponent } from './components/stat-row/stat-row.component';
import { FormFieldComponent } from './components/form-field/form-field.component';
import { PageScaffoldComponent } from './components/page-scaffold/page-scaffold.component';
import { MasterDetailComponent } from './components/master-detail/master-detail.component';
import { DataTableComponent } from './components/data-table/data-table.component';
import { SelectBuscableComponent } from './components/select-buscable/select-buscable.component';
import { PaginadorComponent } from './components/paginador/paginador.component';
import { UsuarioAvatarComponent } from './components/usuario-avatar/usuario-avatar.component';
import { MaskDirective } from './directives/mask.directive';
import { AdmisionFormComponent } from './components/admision-form/admision-form.component';
import { CamaSelectorComponent } from './components/cama-selector/cama-selector.component';
import { DictadoVozComponent } from './components/dictado-voz/dictado-voz.component';
import { OdontogramaComponent } from './components/odontograma/odontograma.component';
import { GraficoLineasComponent } from './components/grafico-lineas/grafico-lineas.component';
import { CurvaCrecimientoComponent } from './components/curva-crecimiento/curva-crecimiento.component';
import { FichaObstetricaComponent } from './components/ficha-obstetrica/ficha-obstetrica.component';
import { FichaPediatricaComponent } from './components/ficha-pediatrica/ficha-pediatrica.component';
import { FichaGinecologicaComponent } from './components/ficha-ginecologica/ficha-ginecologica.component';
import { FichaOftalmologicaComponent } from './components/ficha-oftalmologica/ficha-oftalmologica.component';
import { PlanillaSigepVistaComponent } from './components/planilla-sigep-vista/planilla-sigep-vista.component';

const LIBRERIA = [
  ModuloMenuComponent,
  EnConstruccionPage,
  PatientHeaderComponent,
  StatusChipComponent,
  EmptyStateComponent,
  LoadingStateComponent,
  SuccessInlineComponent,
  SectionCardComponent,
  StatCardComponent,
  StatRowComponent,
  FormFieldComponent,
  PageScaffoldComponent,
  MasterDetailComponent,
  DataTableComponent,
  SelectBuscableComponent,
  PaginadorComponent,
  UsuarioAvatarComponent,
  MaskDirective,
  AdmisionFormComponent,
  CamaSelectorComponent,
  DictadoVozComponent,
  OdontogramaComponent,
  FichaGinecologicaComponent,
  FichaOftalmologicaComponent,
  GraficoLineasComponent,
  CurvaCrecimientoComponent,
  FichaObstetricaComponent,
  FichaPediatricaComponent,
  PlanillaSigepVistaComponent
];

@NgModule({
  declarations: [...LIBRERIA],
  imports: [
    CommonModule,
    IonicModule,
    RouterModule,
    FormsModule,
    ReactiveFormsModule,
    HttpClientModule
  ],
  exports: [
    CommonModule,
    IonicModule,
    RouterModule,
    FormsModule,
    ReactiveFormsModule,
    HttpClientModule,
    ...LIBRERIA
  ]
})
export class SharedModule {}
