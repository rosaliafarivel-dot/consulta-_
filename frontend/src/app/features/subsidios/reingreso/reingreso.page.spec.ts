import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { SharedModule } from '../../../shared/shared.module';
import { ToastService } from '../../../shared/services/toast.service';
import { ReingresoPage } from './reingreso.page';
import { ReingresoService } from './reingreso.service';

describe('Reingreso desde el listado', () => {
  it('abre el certificado elegido, permite cancelar y vuelve al listado actualizado al guardar', async () => {
    const certificado = { id: 17, numeroCertificado: 'C-17', afiliado: 'Persona de prueba',
      fechaInicio: '2026-12-01', fechaFin: '2026-12-04', reingreso: null };
    const registro = { fechaReingreso: '2026-12-05', usuario: 'Prueba' };
    const pagina = { items: [certificado], page: 1, total: 1 };
    const api = {
      listar: jasmine.createSpy().and.returnValues(of(pagina), of({ ...pagina, items: [{ ...certificado, reingreso: registro }] })),
      registrar: jasmine.createSpy().and.returnValue(of(registro)),
    };
    await TestBed.configureTestingModule({
      imports: [SharedModule], declarations: [ReingresoPage],
      providers: [{ provide: ReingresoService, useValue: api }, { provide: ToastService, useValue: { exito: () => {} } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(ReingresoPage);
    const el: HTMLElement = fixture.nativeElement;
    fixture.detectChanges();
    const abrir = () => {
      el.querySelector<HTMLElement>('tbody ion-button')!.click();
      fixture.detectChanges();
      expect(el.querySelector('form')?.textContent).toContain('C-17');
      expect(el.querySelector('table')).toBeNull();
    };
    abrir();
    el.querySelector<HTMLElement>('form ion-button[type="button"]')!.click();
    fixture.detectChanges();
    expect(api.registrar).not.toHaveBeenCalled();
    abrir();
    fixture.componentInstance.fechaReingreso = registro.fechaReingreso;
    el.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(api.registrar).toHaveBeenCalledOnceWith(17, '2026-12-05', '');
    expect(el.querySelector('tbody')?.textContent).toContain('05/12/2026');
    expect(el.querySelector('tbody ion-button')).toBeNull();
  });
});
