import { fakeAsync, tick } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { IncapacidadesService, OpcionCertificado, TipoSelector } from '../../../core/services/incapacidades.service';
import { SelectorCertificadoComponent } from './selector-certificado.component';

describe('Selección en un certificado de incapacidad', () => {
  for (const tipo of ['empresa', 'asegurado', 'medico', 'diagnostico'] as TipoSelector[]) {
    it('consulta ' + tipo + ' al escribir y descarta respuestas anteriores', fakeAsync(() => {
      const api = jasmine.createSpyObj<IncapacidadesService>('api', ['buscarOpciones']);
      const primera = new Subject<OpcionCertificado[]>();
      const ultima = new Subject<OpcionCertificado[]>();
      api.buscarOpciones.and.returnValues(primera, ultima);
      const campo = new SelectorCertificadoComponent(api);
      campo.tipo = tipo;
      campo.buscar('');
      campo.buscar('a');
      tick(300);
      expect(api.buscarOpciones).not.toHaveBeenCalled();
      campo.buscar('an');
      tick(250);
      campo.buscar('ana');
      primera.next([{ id: 1, nombre: 'Anterior', detalle: null }]);
      expect(campo.opciones).toEqual([]);
      tick(250);
      expect(api.buscarOpciones.calls.allArgs()).toEqual([[tipo, 'an'], [tipo, 'ana']]);
      const opcion = { id: 2, nombre: 'Elegida', detalle: null };
      ultima.next([opcion]);
      expect(campo.opciones).toEqual([opcion]);
      const emitido = spyOn(campo.seleccion, 'emit');
      campo.seleccionar(opcion);
      expect(emitido).toHaveBeenCalledWith(opcion);
      campo.seleccionar(null);
      expect(emitido).toHaveBeenCalledWith(null);
      campo.buscar('pendiente');
      campo.ngOnDestroy();
      tick(300);
      expect(api.buscarOpciones).toHaveBeenCalledTimes(2);
    }));
  }
});
