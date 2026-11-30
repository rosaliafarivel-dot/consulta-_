import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AlertController, LoadingController } from '@ionic/angular';
import { of, throwError } from 'rxjs';
import { LoginPage } from './login.page';
import { AuthService } from '../../../core/services/auth.service';
import { EstablecimientoService } from '../../../core/services/establecimiento.service';
import { SesionUsuario, Usuario, Rol } from '../../../core/models/usuario.model';
import { Establecimiento } from '../../../core/models/medico.model';

const mockUsuario: Usuario = {
  srs_id: 1,
  srs_nombre: 'Administrador',
  srs_apellido: 'Sistema',
  srs_email: 'admin@integra.gob.bo',
  srs_usuario: 'admin',
  srs_contrasena: 'Admin@2026',
  srs_rol_id: 1,
  srs_establecimiento_id: 1,
  srs_estado: 'activo',
  srs_creado_en: '2026-01-01T00:00:00'
};

const mockRol: Rol = {
  rls_id: 1,
  rls_nombre: 'Administrador',
  rls_codigo: 'ADMIN',
  rls_descripcion: 'Administrador del sistema',
  rls_estado: 'activo'
};

const mockSesion: SesionUsuario = {
  usuario: mockUsuario,
  rol: mockRol,
  token: 'jwt-de-prueba'
};

const mockEstablecimiento: Establecimiento = {
  stb_id: 1,
  stb_nombre: 'Hospital Central CNS La Paz',
  stb_tipo: 'hospital',
  stb_departamento: 'La Paz',
  stb_ciudad: 'La Paz',
  stb_direccion: 'Av. Brasil 239',
  stb_telefono: '22421919',
  stb_nivel: 'tercer nivel',
  stb_ente_gestor: 'CNS',
  stb_estado: 'activo'
};

describe('LoginPage — pruebas de autenticación', () => {
  let component: LoginPage;
  let fixture: ComponentFixture<LoginPage>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let establecimientoServiceSpy: jasmine.SpyObj<EstablecimientoService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let loadingCtrlSpy: jasmine.SpyObj<LoadingController>;
  let alertCtrlSpy: jasmine.SpyObj<AlertController>;

  const mockLoading = { present: jasmine.createSpy('present').and.resolveTo(), dismiss: jasmine.createSpy('dismiss').and.resolveTo() };
  const mockAlert = { present: jasmine.createSpy('present').and.resolveTo() };

  /** Simula que el usuario ya seleccionó el establecimiento cargado por ngOnInit. */
  function seleccionarEstablecimiento(): void {
    component.establecimientoSeleccionado = mockEstablecimiento.stb_id;
  }

  beforeEach(async () => {
    authServiceSpy = jasmine.createSpyObj('AuthService', ['iniciarSesion']);
    establecimientoServiceSpy = jasmine.createSpyObj('EstablecimientoService', ['listarEstablecimientosParaLogin']);
    routerSpy = jasmine.createSpyObj('Router', ['navigateByUrl']);
    loadingCtrlSpy = jasmine.createSpyObj('LoadingController', ['create']);
    alertCtrlSpy = jasmine.createSpyObj('AlertController', ['create']);

    establecimientoServiceSpy.listarEstablecimientosParaLogin.and.returnValue(of([mockEstablecimiento]));
    loadingCtrlSpy.create.and.resolveTo(mockLoading as any);
    alertCtrlSpy.create.and.resolveTo(mockAlert as any);
    routerSpy.navigateByUrl.and.resolveTo(true);

    await TestBed.configureTestingModule({
      declarations: [LoginPage],
      providers: [
        { provide: AuthService, useValue: authServiceSpy },
        { provide: EstablecimientoService, useValue: establecimientoServiceSpy },
        { provide: Router, useValue: routerSpy },
        { provide: LoadingController, useValue: loadingCtrlSpy },
        { provide: AlertController, useValue: alertCtrlSpy }
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    }).compileComponents();

    fixture = TestBed.createComponent(LoginPage);
    component = fixture.componentInstance;
    fixture.detectChanges(); // dispara ngOnInit y carga this.establecimientos desde el spy
  });

  it('debe crear el componente', () => {
    expect(component).toBeTruthy();
  });

  it('debe cargar los establecimientos activos al iniciar', () => {
    expect(establecimientoServiceSpy.listarEstablecimientosParaLogin).toHaveBeenCalled();
    expect(component.establecimientos).toEqual([mockEstablecimiento]);
  });

  describe('Login exitoso — admin / Admin@2026', () => {
    it('debe iniciar sesión y redirigir a /landing', fakeAsync(() => {
      authServiceSpy.iniciarSesion.and.returnValue(of(mockSesion));

      component.usuario = 'admin';
      component.contrasena = 'Admin@2026';
      seleccionarEstablecimiento();
      component.ingresar();
      tick();

      expect(authServiceSpy.iniciarSesion).toHaveBeenCalledWith('admin', 'Admin@2026', mockEstablecimiento);
      expect(loadingCtrlSpy.create).toHaveBeenCalledWith({ message: 'Verificando credenciales...' });
      expect(mockLoading.present).toHaveBeenCalled();
      expect(mockLoading.dismiss).toHaveBeenCalled();
      expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/landing', { replaceUrl: true });
    }));

    it('no debe mostrar alerta de error en login exitoso', fakeAsync(() => {
      authServiceSpy.iniciarSesion.and.returnValue(of(mockSesion));

      component.usuario = 'admin';
      component.contrasena = 'Admin@2026';
      seleccionarEstablecimiento();
      component.ingresar();
      tick();

      expect(alertCtrlSpy.create).not.toHaveBeenCalled();
    }));
  });

  describe('Login fallido — credenciales incorrectas', () => {
    it('debe mostrar alerta "Acceso denegado" con contraseña incorrecta', fakeAsync(() => {
      authServiceSpy.iniciarSesion.and.returnValue(throwError(() => new Error('Credenciales incorrectas')));

      component.usuario = 'admin';
      component.contrasena = 'claveIncorrecta';
      seleccionarEstablecimiento();
      component.ingresar();
      tick();

      expect(authServiceSpy.iniciarSesion).toHaveBeenCalledWith('admin', 'claveIncorrecta', mockEstablecimiento);
      expect(alertCtrlSpy.create).toHaveBeenCalledWith(jasmine.objectContaining({
        header: 'Acceso denegado',
        message: 'Usuario o contraseña incorrectos'
      }));
      expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
    }));

    it('debe mostrar alerta "Acceso denegado" con usuario inexistente', fakeAsync(() => {
      authServiceSpy.iniciarSesion.and.returnValue(throwError(() => new Error('Credenciales incorrectas')));

      component.usuario = 'usuarioInexistente';
      component.contrasena = 'Admin@2026';
      seleccionarEstablecimiento();
      component.ingresar();
      tick();

      expect(alertCtrlSpy.create).toHaveBeenCalledWith(jasmine.objectContaining({
        header: 'Acceso denegado'
      }));
    }));
  });

  describe('Validación de campos requeridos', () => {
    it('debe mostrar alerta "Campos requeridos" si usuario y contraseña están vacíos', fakeAsync(() => {
      component.usuario = '';
      component.contrasena = '';
      seleccionarEstablecimiento();
      component.ingresar();
      tick();

      expect(alertCtrlSpy.create).toHaveBeenCalledWith(jasmine.objectContaining({
        header: 'Campos requeridos',
        message: 'Ingrese usuario, contraseña y seleccione un establecimiento'
      }));
      expect(authServiceSpy.iniciarSesion).not.toHaveBeenCalled();
    }));

    it('debe mostrar alerta si solo falta la contraseña', fakeAsync(() => {
      component.usuario = 'admin';
      component.contrasena = '';
      seleccionarEstablecimiento();
      component.ingresar();
      tick();

      expect(alertCtrlSpy.create).toHaveBeenCalledWith(jasmine.objectContaining({
        header: 'Campos requeridos'
      }));
      expect(authServiceSpy.iniciarSesion).not.toHaveBeenCalled();
    }));

    it('debe mostrar alerta si solo falta el usuario', fakeAsync(() => {
      component.usuario = '';
      component.contrasena = 'Admin@2026';
      seleccionarEstablecimiento();
      component.ingresar();
      tick();

      expect(alertCtrlSpy.create).toHaveBeenCalledWith(jasmine.objectContaining({
        header: 'Campos requeridos'
      }));
      expect(authServiceSpy.iniciarSesion).not.toHaveBeenCalled();
    }));

    it('debe mostrar alerta si no se seleccionó ningún establecimiento', fakeAsync(() => {
      component.usuario = 'admin';
      component.contrasena = 'Admin@2026';
      component.establecimientoSeleccionado = null;
      component.ingresar();
      tick();

      expect(alertCtrlSpy.create).toHaveBeenCalledWith(jasmine.objectContaining({
        header: 'Campos requeridos'
      }));
      expect(authServiceSpy.iniciarSesion).not.toHaveBeenCalled();
    }));
  });

  describe('Alternar visibilidad de contraseña', () => {
    it('debe iniciar con contraseña oculta', () => {
      expect(component.mostrarContrasena).toBeFalse();
    });

    it('debe alternar visibilidad al llamar alternarContrasena()', () => {
      component.alternarContrasena();
      expect(component.mostrarContrasena).toBeTrue();
      component.alternarContrasena();
      expect(component.mostrarContrasena).toBeFalse();
    });
  });
});
