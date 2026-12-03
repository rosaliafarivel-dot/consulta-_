import { CommonModule } from '@angular/common';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { ThemeService } from '../../../core/services/theme.service';
import { VerificarDocumentoPage } from './verificar-documento.page';
import { environment } from '../../../../environments/environment';

describe('Verificación documental pública', () => {
  let fixture: ComponentFixture<VerificarDocumentoPage>;
  let http: HttpTestingController;
  const uuid = 'c5ba481d-6a46-4cd0-bc58-e90a94de991c';
  const bytes = '%PDF-1.4 documento de prueba';
  const huella = async (contenido: string) => Array.from(new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(contenido))
  ), valor => valor.toString(16).padStart(2, '0')).join('');
  const entrada = (contenido: string) => {
    const input = document.createElement('input');
    Object.defineProperty(input, 'files', {
      value: { item: () => new File([contenido], 'documento.pdf', { type: 'application/pdf' }) }
    });
    return input;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [VerificarDocumentoPage],
      imports: [CommonModule, HttpClientTestingModule],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ uuid })) } },
        { provide: ThemeService, useValue: { oscuroActivo: signal(false), alternar: jasmine.createSpy() } }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(VerificarDocumentoPage);
    fixture.detectChanges();
  });
  afterEach(() => http.verify());

  it('distingue la coincidencia del archivo y su estado administrativo sin enviar el PDF', async () => {
    http.expectOne(environment.apiUrl + '/verificar/documento/' + uuid).flush({ data: {
      uuid, titulo: 'Planilla salarial', codigo: 'DOC-QA', expediente: { codigo: 'EXP-QA' },
      version: 2, emitidoEn: '2026-12-03T12:00:00Z', estado: 'ANULADO',
      sha256: await huella(bytes), institucion: 'CSCyRA'
    } });
    await fixture.componentInstance.comprobarArchivo(entrada(bytes));
    fixture.detectChanges();
    const vista: HTMLElement = fixture.nativeElement;
    expect(vista.textContent).toContain('Documento anulado');
    expect(vista.textContent).toContain('Integridad verificada');
    http.expectNone(peticion => peticion.method === 'POST');
    await fixture.componentInstance.comprobarArchivo(entrada(bytes + ' alterado'));
    expect(fixture.componentInstance.integridad).toContain('Integridad no verificada');
  });

  it('muestra el documento ausente', () => {
    http.expectOne(environment.apiUrl + '/verificar/documento/' + uuid)
      .flush({}, { status: 404, statusText: 'No encontrado' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Documento no encontrado');
    expect(fixture.nativeElement.querySelector('input')).toBeNull();
  });

  it('muestra un error temporal recuperable', () => {
    http.expectOne(environment.apiUrl + '/verificar/documento/' + uuid)
      .flush({}, { status: 503, statusText: 'No disponible' });
    expect(fixture.componentInstance.error).toContain('en este momento');
    expect(fixture.componentInstance.cargando).toBeFalse();
  });
});
