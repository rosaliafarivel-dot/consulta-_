import { StorageService } from './storage.service';

describe('StorageService: recuperación de datos dañados', () => {
  const servicio = new StorageService();
  const clave = 'integra_qa_storage';

  afterEach(() => localStorage.removeItem(clave));

  it('recupera los valores guardados', () => {
    servicio.guardar(clave, { mensaje: 'Prueba' });
    expect(servicio.obtener(clave)).toEqual({ mensaje: 'Prueba' });
  });

  it('descarta JSON dañado sin bloquear el arranque', () => {
    localStorage.setItem(clave, '{sesion incompleta');
    expect(() => servicio.obtener(clave)).not.toThrow();
    expect(servicio.obtener(clave)).toBeNull();
    expect(localStorage.getItem(clave)).toBeNull();
  });
});
