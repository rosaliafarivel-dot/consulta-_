import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { EnfermeriaPage } from './enfermeria.page';
import { ProduccionEnfermeriaPage } from './produccion/produccion.page';
import { PedidosEnfermeriaPage } from './pedidos/pedidos.page';
import { CensoEnfermeriaPage } from './censo.page';
import { AlmacenMedicamentosEnfermeriaPage } from './almacen-medicamentos/almacen-medicamentos.page';
import { GestionTurnosPage } from './gestion-turnos/gestion-turnos.page';
import { CuadernoInternacionPage as LibroInternacionPage } from './libros/internacion/cuaderno-internacion.page';
import { CuadernoEmergenciaPage as LibroEmergenciaPage } from './libros/emergencia/cuaderno-emergencia.page';
import { InformeDiarioPage } from './libros/informe-diario/informe-diario.page';

const routes: Routes = [
  { path: '', redirectTo: 'notas', pathMatch: 'full' },
  { path: 'notas', component: EnfermeriaPage, data: { seccion: 'notas' } },
  { path: 'cuidados', component: EnfermeriaPage, data: { seccion: 'cuidados' } },
  { path: 'signos-vitales', component: EnfermeriaPage, data: { seccion: 'signos-vitales' } },
  { path: 'balance', component: EnfermeriaPage, data: { seccion: 'balance' } },
  { path: 'valoraciones', component: EnfermeriaPage, data: { seccion: 'valoraciones' } },
  { path: 'medicacion', component: EnfermeriaPage, data: { seccion: 'medicacion' } },
  { path: 'alertas', component: EnfermeriaPage, data: { seccion: 'alertas' } },
  { path: 'turnos', component: EnfermeriaPage, data: { seccion: 'turnos' } },
  { path: 'produccion', component: ProduccionEnfermeriaPage },
  { path: 'pedidos', component: PedidosEnfermeriaPage },
  { path: 'censo', component: CensoEnfermeriaPage },
  { path: 'cuaderno-internacion', component: LibroInternacionPage },
  { path: 'cuaderno-emergencias', component: LibroEmergenciaPage },
  { path: 'cuaderno-emergencia', component: LibroEmergenciaPage },
  { path: 'informe-diario', component: InformeDiarioPage },
  { path: 'personal', component: GestionTurnosPage, data: { seccion: 'personal' } },
  { path: 'rol-mensual', component: GestionTurnosPage, data: { seccion: 'rol-mensual' } },
  { path: 'rotaciones', component: GestionTurnosPage, data: { seccion: 'rotaciones' } },
  { path: 'permutas', component: GestionTurnosPage, data: { seccion: 'permutas' } },
  { path: 'novedades', component: GestionTurnosPage, data: { seccion: 'novedades' } },
  { path: 'informes-turnos', component: GestionTurnosPage, data: { seccion: 'informes-turnos' } },
  { path: 'almacen-medicamentos', component: AlmacenMedicamentosEnfermeriaPage },
  { path: '**', redirectTo: 'notas' }
];

@NgModule({ declarations: [EnfermeriaPage, ProduccionEnfermeriaPage, PedidosEnfermeriaPage, CensoEnfermeriaPage, LibroInternacionPage, LibroEmergenciaPage, InformeDiarioPage, AlmacenMedicamentosEnfermeriaPage, GestionTurnosPage], imports: [SharedModule, RouterModule.forChild(routes)] })
export class EnfermeriaModule {}
