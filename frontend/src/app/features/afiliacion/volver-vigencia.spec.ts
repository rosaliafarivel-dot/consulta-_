import { CommonModule } from '@angular/common';
import { Component, NgModule } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, RouterModule, convertToParamMap, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IonicModule } from '@ionic/angular';
import { of } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { PadronService } from '../../core/services/padron.service';
import { VerificarDerechosPage } from './verificar-derechos/verificar-derechos.page';
import { VolverVigenciaComponent } from './vigencia-encabezado.component';

@Component({ standalone: false, template: '<app-volver-vigencia></app-volver-vigencia>' })
class DestinoComponent {}
@Component({ standalone: false, template: '' })
class ConsultaComponent {}
@NgModule({ declarations: [VolverVigenciaComponent, DestinoComponent, ConsultaComponent],
  imports: [CommonModule, RouterModule, IonicModule.forRoot()] })
class PruebaModule {}

describe('Volver a Vigencia de Derechos', () => {
  it('regresa a la persona consultada solo si se llegó desde Consulta', async () => {
    TestBed.configureTestingModule({ imports: [PruebaModule], providers: [provideRouter([
      { path: 'vigencia-derechos/consulta', component: ConsultaComponent }, { path: '**', component: DestinoComponent },
    ])] });
    const arnes = await RouterTestingHarness.create('/afiliacion/carnets?personaId=7');
    expect(arnes.routeNativeElement?.querySelector('ion-button')).toBeNull();
    await arnes.navigateByUrl('/afiliacion/carnets?origen=vigencia&personaId=7');
    arnes.detectChanges();
    arnes.routeNativeElement?.querySelector<HTMLElement>('ion-button')?.click();
    await arnes.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/vigencia-derechos/consulta?personaId=7&detalle=documentos');
  });

  it('Consulta abre de nuevo a la persona en Documentos y carnets, sin imprimir', fakeAsync(() => {
    const abrir = (params: Record<string, string>) => {
      const obtenerPaciente = jasmine.createSpy().and.returnValue(of({ id: 7, rol: 'BENEFICIARIO', derechos: {} }));
      const pagina = new VerificarDerechosPage({ obtenerPaciente } as unknown as PadronService,
        { snapshot: { queryParamMap: convertToParamMap(params) } } as ActivatedRoute, {} as Router, {} as AuthService);
      const imprimir = spyOn(pagina, 'imprimirInforme');
      pagina.ngOnInit();
      tick();
      expect(imprimir).not.toHaveBeenCalled();
      return [obtenerPaciente.calls.allArgs(), pagina.verMas, pagina.detalle, pagina.resultado?.paciente?.id];
    };
    expect(abrir({ personaId: '7', detalle: 'documentos' })).toEqual([[[7]], true, 'documentos', 7]);
    expect(abrir({ personaId: '7' })).toEqual([[], false, 'personales', undefined]);
  }));
});
