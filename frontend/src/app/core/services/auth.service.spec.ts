import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { StorageService } from './storage.service';
import { Usuario, Rol } from '../models/usuario.model';

const mockUsuario: Usuario = {
  srs_id: 1,
  srs_nombre: 'Administrador',
  srs_apellido: 'Sistema',
  srs_email: 'admin@integra.gob.bo',
  srs_usuario: 'admin',
  srs_contrasena: '',
  srs_rol_id: 1,
  srs_establecimiento_id: 1,
  srs_estado: 'activo',
  srs_creado_en: '2026-01-01T00:00:00'
};

const mockRol: Rol = {
  rls_id: 1,
  rls_nombre: 'Administrador',
  rls_codigo: 'admin',
  rls_descripcion: 'Acceso total al sistema',
  rls_estado: 'activo'
};

describe('AuthService', () => {
  let service: AuthService;
  let storageService: StorageService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [AuthService, StorageService]
    });

    service = TestBed.inject(AuthService);
    storageService = TestBed.inject(StorageService);
    httpMock = TestBed.inject(HttpTestingController);
    storageService.cerrarSesion();
  });

  afterEach(() => {
    httpMock.verify();
    storageService.cerrarSesion();
  });

  it('debe crearse', () => {
    expect(service).toBeTruthy();
  });

  describe('iniciarSesion', () => {
    it('debe enviar usuario/contrasena al backend y guardar la sesión resultante', () => {
      let sesionRecibida: any;

      service.iniciarSesion('admin', 'Admin@2026').subscribe(sesion => {
        sesionRecibida = sesion;
      });

      const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ usuario: 'admin', contrasena: 'Admin@2026', establecimientoId: undefined });

      req.flush({ data: { token: 'jwt-de-prueba', usuario: mockUsuario, rol: mockRol } });

      expect(sesionRecibida.usuario).toEqual(mockUsuario);
      expect(sesionRecibida.rol).toEqual(mockRol);
      expect(sesionRecibida.token).toBe('jwt-de-prueba');
      expect(sesionRecibida.establecimientoSeleccionado).toBeUndefined();
      expect(service.estaSesionActiva()).toBeTrue();
      // JSON.stringify (usado por StorageService) omite las claves en undefined,
      // así que la sesión persistida no incluye establecimientoSeleccionado.
      expect(storageService.obtenerSesion()).toEqual({
        usuario: mockUsuario,
        rol: mockRol,
        token: 'jwt-de-prueba',
        alcanceDatos: 'sede',
        soloLectura: false
      });
    });

    it('debe incluir el establecimiento seleccionado cuando se provee', () => {
      const establecimiento: any = { stb_id: 1, stb_nombre: 'Hospital Central CNS La Paz' };
      let sesionRecibida: any;

      service.iniciarSesion('admin', 'Admin@2026', establecimiento).subscribe(sesion => {
        sesionRecibida = sesion;
      });

      httpMock.expectOne(`${environment.apiUrl}/auth/login`)
        .flush({ data: { token: 'jwt-de-prueba', usuario: mockUsuario, rol: mockRol } });

      expect(sesionRecibida.establecimientoSeleccionado).toBe(establecimiento);
    });

    it('debe propagar el error cuando el backend rechaza las credenciales', () => {
      let errorRecibido: any;

      service.iniciarSesion('admin', 'claveIncorrecta').subscribe({
        next: () => fail('no debía emitir un valor exitoso'),
        error: err => (errorRecibido = err)
      });

      const req = httpMock.expectOne(`${environment.apiUrl}/auth/login`);
      req.flush(
        { error: { code: 'credenciales_invalidas', message: 'Usuario o contraseña incorrectos' } },
        { status: 401, statusText: 'Unauthorized' }
      );

      expect(errorRecibido.status).toBe(401);
      expect(errorRecibido.error.error.message).toBe('Usuario o contraseña incorrectos');
      expect(service.estaSesionActiva()).toBeFalse();
    });
  });

  describe('estado de sesión derivado del almacenamiento', () => {
    it('estaSesionActiva/obtenerRolActual/obtenerUsuarioActual reflejan la sesión guardada', () => {
      expect(service.estaSesionActiva()).toBeFalse();
      expect(service.obtenerRolActual()).toBeNull();
      expect(service.obtenerUsuarioActual()).toBeNull();

      storageService.guardarSesion({ usuario: mockUsuario, rol: mockRol, token: 'jwt-de-prueba' });

      expect(service.estaSesionActiva()).toBeTrue();
      expect(service.obtenerRolActual()).toEqual(mockRol);
      expect(service.obtenerUsuarioActual()).toEqual(mockUsuario);
    });

    it('cerrarSesion debe limpiar la sesión almacenada', () => {
      storageService.guardarSesion({ usuario: mockUsuario, rol: mockRol, token: 'jwt-de-prueba' });
      expect(service.estaSesionActiva()).toBeTrue();

      service.cerrarSesion();

      expect(service.estaSesionActiva()).toBeFalse();
      expect(service.obtenerSesion()).toBeNull();
    });
  });
});
