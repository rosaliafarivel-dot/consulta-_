import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { AlertController, IonicModule, LoadingController } from '@ionic/angular';
import { of, throwError } from 'rxjs';
import { LoginPage } from './login.page';
import {
  MapaBoliviaLoginComponent,
  PREFERENCIA_VISTA_LOGIN_KEY,
} from './components/mapa-bolivia-login/mapa-bolivia-login.component';
import {
  agruparMarcadoresPorProximidad,
  calcularMarcadoresDesplegados,
  construirMarcadoresRegionales,
  resolverUbicacionEtiquetas,
} from './bolivia-regionales.config';
import {
  calcularDuracionCamaraMs,
  calcularPosicionLuzPorcentaje,
  distanciaKmWgs84,
  puntoEnPoligonoWgs84,
} from './bolivia-proyeccion.util';
import { BOLIVIA_DEPARTAMENTOS_GEOJSON } from '../../../shared/data/bolivia-departamentos.geojson';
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
  srs_creado_en: '2026-01-01T00:00:00',
};

const mockRol: Rol = {
  rls_id: 1,
  rls_nombre: 'Administrador',
  rls_codigo: 'ADMIN',
  rls_descripcion: 'Administrador del sistema',
  rls_estado: 'activo',
};

const mockSesion: SesionUsuario = {
  usuario: mockUsuario,
  rol: mockRol,
  token: 'jwt-de-prueba',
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
  stb_estado: 'activo',
};

describe('LoginPage — pruebas de autenticación y mapa geográfico WGS84', () => {
  let component: LoginPage;
  let fixture: ComponentFixture<LoginPage>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let establecimientoServiceSpy: jasmine.SpyObj<EstablecimientoService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let loadingCtrlSpy: jasmine.SpyObj<LoadingController>;
  let alertCtrlSpy: jasmine.SpyObj<AlertController>;

  const mockLoading = {
    present: jasmine.createSpy('present').and.resolveTo(),
    dismiss: jasmine.createSpy('dismiss').and.resolveTo(),
  };
  const mockAlert = { present: jasmine.createSpy('present').and.resolveTo() };

  function seleccionarEstablecimiento(): void {
    component.establecimientoSeleccionado = mockEstablecimiento.stb_id;
  }

  beforeEach(async () => {
    localStorage.removeItem(PREFERENCIA_VISTA_LOGIN_KEY);
    authServiceSpy = jasmine.createSpyObj('AuthService', ['iniciarSesion']);
    establecimientoServiceSpy = jasmine.createSpyObj('EstablecimientoService', [
      'listarEstablecimientosParaLogin',
    ]);
    routerSpy = jasmine.createSpyObj('Router', ['navigateByUrl']);
    loadingCtrlSpy = jasmine.createSpyObj('LoadingController', ['create']);
    alertCtrlSpy = jasmine.createSpyObj('AlertController', ['create']);

    establecimientoServiceSpy.listarEstablecimientosParaLogin.and.returnValue(of([mockEstablecimiento]));
    loadingCtrlSpy.create.and.resolveTo(mockLoading as any);
    alertCtrlSpy.create.and.resolveTo(mockAlert as any);
    routerSpy.navigateByUrl.and.resolveTo(true);

    await TestBed.configureTestingModule({
      declarations: [LoginPage, MapaBoliviaLoginComponent],
      imports: [IonicModule.forRoot(), FormsModule],
      providers: [
        { provide: AuthService, useValue: authServiceSpy },
        { provide: EstablecimientoService, useValue: establecimientoServiceSpy },
        { provide: Router, useValue: routerSpy },
        { provide: LoadingController, useValue: loadingCtrlSpy },
        { provide: AlertController, useValue: alertCtrlSpy },
      ],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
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

      expect(authServiceSpy.iniciarSesion).toHaveBeenCalledWith(
        'admin',
        'Admin@2026',
        mockEstablecimiento
      );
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
      authServiceSpy.iniciarSesion.and.returnValue(
        throwError(() => new Error('Credenciales incorrectas'))
      );

      component.usuario = 'admin';
      component.contrasena = 'claveIncorrecta';
      seleccionarEstablecimiento();
      component.ingresar();
      tick();

      expect(authServiceSpy.iniciarSesion).toHaveBeenCalledWith(
        'admin',
        'claveIncorrecta',
        mockEstablecimiento
      );
      expect(alertCtrlSpy.create).toHaveBeenCalledWith(
        jasmine.objectContaining({
          header: 'Acceso denegado',
          message: 'Usuario o contraseña incorrectos',
        })
      );
      expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
    }));

    it('debe mostrar alerta "Acceso denegado" con usuario inexistente', fakeAsync(() => {
      authServiceSpy.iniciarSesion.and.returnValue(
        throwError(() => new Error('Credenciales incorrectas'))
      );

      component.usuario = 'usuarioInexistente';
      component.contrasena = 'Admin@2026';
      seleccionarEstablecimiento();
      component.ingresar();
      tick();

      expect(alertCtrlSpy.create).toHaveBeenCalledWith(
        jasmine.objectContaining({
          header: 'Acceso denegado',
        })
      );
    }));
  });

  describe('Validación de campos requeridos', () => {
    it('debe mostrar alerta "Campos requeridos" si usuario y contraseña están vacíos', fakeAsync(() => {
      component.usuario = '';
      component.contrasena = '';
      seleccionarEstablecimiento();
      component.ingresar();
      tick();

      expect(alertCtrlSpy.create).toHaveBeenCalledWith(
        jasmine.objectContaining({
          header: 'Campos requeridos',
          message: 'Ingrese usuario, contraseña y seleccione un establecimiento',
        })
      );
      expect(authServiceSpy.iniciarSesion).not.toHaveBeenCalled();
    }));

    it('debe mostrar alerta si solo falta la contraseña', fakeAsync(() => {
      component.usuario = 'admin';
      component.contrasena = '';
      seleccionarEstablecimiento();
      component.ingresar();
      tick();

      expect(alertCtrlSpy.create).toHaveBeenCalledWith(
        jasmine.objectContaining({ header: 'Campos requeridos' })
      );
      expect(authServiceSpy.iniciarSesion).not.toHaveBeenCalled();
    }));

    it('debe mostrar alerta si solo falta el usuario', fakeAsync(() => {
      component.usuario = '';
      component.contrasena = 'Admin@2026';
      seleccionarEstablecimiento();
      component.ingresar();
      tick();

      expect(alertCtrlSpy.create).toHaveBeenCalledWith(
        jasmine.objectContaining({ header: 'Campos requeridos' })
      );
      expect(authServiceSpy.iniciarSesion).not.toHaveBeenCalled();
    }));

    it('debe mostrar alerta si no se seleccionó ningún establecimiento', fakeAsync(() => {
      component.usuario = 'admin';
      component.contrasena = 'Admin@2026';
      component.establecimientoSeleccionado = null;
      component.ingresar();
      tick();

      expect(alertCtrlSpy.create).toHaveBeenCalledWith(
        jasmine.objectContaining({ header: 'Campos requeridos' })
      );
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

  describe('Precisión geográfica WGS84, proyección y agrupación por proximidad', () => {
    const catalogoCompleto: Establecimiento[] = [
      { ...mockEstablecimiento, stb_id: 1, stb_nombre: 'Hospital Central CNS La Paz', stb_departamento: 'La Paz', stb_ciudad: 'La Paz', stb_direccion: 'Av. Brasil 239' },
      { ...mockEstablecimiento, stb_id: 2, stb_nombre: 'Policlínico CNS Sopocachi', stb_departamento: 'La Paz', stb_ciudad: 'La Paz', stb_direccion: 'Av. 6 de Agosto 2874' },
      { ...mockEstablecimiento, stb_id: 3, stb_nombre: 'Hospital Obrero Cochabamba', stb_departamento: 'Cochabamba', stb_ciudad: 'Cochabamba', stb_direccion: 'Av. Aniceto Arce 0-1' },
      { ...mockEstablecimiento, stb_id: 4, stb_nombre: 'Clínica CNS Santa Cruz', stb_departamento: 'Santa Cruz', stb_ciudad: 'Santa Cruz de la Sierra', stb_direccion: 'Av. Cristo Redentor 1234' },
      { ...mockEstablecimiento, stb_id: 5, stb_nombre: 'Clínica CNS Sucre', stb_departamento: 'Chuquisaca', stb_ciudad: 'Sucre', stb_direccion: 'Calle España 456' },
      { ...mockEstablecimiento, stb_id: 6, stb_nombre: 'Hospital Obrajes CSC', stb_departamento: 'La Paz', stb_ciudad: 'La Paz', stb_direccion: 'Av. 14 de Septiembre Obrajes' },
      { ...mockEstablecimiento, stb_id: 9, stb_nombre: 'Hospital Materno Infantil', stb_departamento: 'Oruro', stb_ciudad: 'Oruro', stb_direccion: '' },
      { ...mockEstablecimiento, stb_id: 10, stb_nombre: 'Policlínico Sur', stb_departamento: 'Potosí', stb_ciudad: 'Potosí', stb_direccion: '' },
      { ...mockEstablecimiento, stb_id: 12, stb_nombre: 'Hospital Regional del Valle', stb_departamento: 'Tarija', stb_ciudad: 'Tarija', stb_direccion: '' },
      { ...mockEstablecimiento, stb_id: 13, stb_nombre: 'Consultorio Zonal Villa Fátima', stb_departamento: 'Beni', stb_ciudad: 'Trinidad', stb_direccion: '' },
      { ...mockEstablecimiento, stb_id: 14, stb_nombre: 'Centro Médico Integral', stb_departamento: 'Pando', stb_ciudad: 'Cobija', stb_direccion: '' },
      { ...mockEstablecimiento, stb_id: 15, stb_nombre: 'Hospital de Especialidades', stb_departamento: 'La Paz', stb_ciudad: 'El Alto', stb_direccion: '' },
      { ...mockEstablecimiento, stb_id: 16, stb_nombre: 'Regional Tupiza - Caja de Salud de Caminos y R.A.', stb_departamento: 'Potosí', stb_ciudad: 'Tupiza', stb_direccion: '' },
      { ...mockEstablecimiento, stb_id: 17, stb_nombre: 'Policonsultorio Uyuni', stb_departamento: 'Potosí', stb_ciudad: 'Uyuni', stb_direccion: '' },
      { ...mockEstablecimiento, stb_id: 18, stb_nombre: 'Regional Riberalta', stb_departamento: 'Beni', stb_ciudad: 'Riberalta', stb_direccion: '' },
      { ...mockEstablecimiento, stb_id: 19, stb_nombre: 'Oficina Yacuiba', stb_departamento: 'Tarija', stb_ciudad: 'Yacuiba', stb_direccion: '' },
    ];

    it('ubica cada establecimiento exactamente dentro del polígono WGS84 oficial de su departamento', () => {
      const marcadores = construirMarcadoresRegionales(catalogoCompleto);
      expect(marcadores.length).toBe(catalogoCompleto.length);

      for (const m of marcadores) {
        const poligono = BOLIVIA_DEPARTAMENTOS_GEOJSON.find(d => d.slug === m.departamentoSlug);
        expect(poligono).withContext(`Polígono para ${m.departamentoSlug}`).toBeDefined();
        const dentro = puntoEnPoligonoWgs84(m.lat, m.lon, poligono!.coordinates);
        expect(dentro)
          .withContext(`${m.nombre} (${m.ciudad}) [${m.lat}, ${m.lon}] dentro de ${poligono!.nombre}`)
          .toBeTrue();
      }
    });

    it('mantiene coordenadas distintas entre La Paz, Sopocachi, Obrajes y El Alto sin perder proximidad metropolitana', () => {
      const marcadores = construirMarcadoresRegionales(catalogoCompleto);
      const miraflores = marcadores.find(m => m.id === 1)!;
      const sopocachi = marcadores.find(m => m.id === 2)!;
      const obrajes = marcadores.find(m => m.id === 6)!;
      const elAlto = marcadores.find(m => m.id === 15)!;

      expect(miraflores.esAproximada).toBeFalse();
      expect(distanciaKmWgs84(miraflores, elAlto)).toBeGreaterThan(3);
      expect(distanciaKmWgs84(miraflores, elAlto)).toBeLessThan(15);
      expect(distanciaKmWgs84(sopocachi, obrajes)).toBeGreaterThan(1.5);
      expect(miraflores.x).not.toBe(elAlto.x);
      expect(sopocachi.y).not.toBe(obrajes.y);
    });

    it('agrupa establecimientos cercanos por ciudad sin fusionar ciudades distantes del mismo departamento', () => {
      const marcadores = construirMarcadoresRegionales(catalogoCompleto);
      const grupos = agruparMarcadoresPorProximidad(marcadores);

      const grupoLaPaz = grupos.find(g => g.marcadores.some(m => m.id === 1))!;
      expect(grupoLaPaz.marcadores.map(m => m.id)).toEqual([1, 2, 6, 15]);

      const grupoPotosi = grupos.find(g => g.marcadores.some(m => m.id === 10))!;
      const grupoTupiza = grupos.find(g => g.marcadores.some(m => m.id === 16))!;
      const grupoUyuni = grupos.find(g => g.marcadores.some(m => m.id === 17))!;
      expect(grupoPotosi.clave).not.toBe(grupoTupiza.clave);
      expect(grupoPotosi.clave).not.toBe(grupoUyuni.clave);

      const grupoTrinidad = grupos.find(g => g.marcadores.some(m => m.id === 13))!;
      const grupoRiberalta = grupos.find(g => g.marcadores.some(m => m.id === 18))!;
      expect(grupoTrinidad.clave).not.toBe(grupoRiberalta.clave);

      const grupoTarija = grupos.find(g => g.marcadores.some(m => m.id === 12))!;
      const grupoYacuiba = grupos.find(g => g.marcadores.some(m => m.id === 19))!;
      expect(grupoTarija.clave).not.toBe(grupoYacuiba.clave);
    });

    it('separa marcadores muy cercanos al calcular vista desplegada sin mutar sus coordenadas reales', () => {
      const marcadores = construirMarcadoresRegionales([
        catalogoCompleto[0],
        catalogoCompleto[1],
        catalogoCompleto[5],
        catalogoCompleto[11],
      ]);
      const originalX = marcadores[0].x;
      const desplegados = calcularMarcadoresDesplegados(marcadores, 12, 54);
      expect(marcadores[0].x).toBe(originalX);
      expect(desplegados.length).toBe(4);
    });
  });

  describe('Navegación de 3 niveles, controles de zoom y sincronización bidireccional', () => {
    const sedeCochabamba: Establecimiento = {
      ...mockEstablecimiento,
      stb_id: 3,
      stb_nombre: 'Hospital Obrero Cochabamba',
      stb_departamento: 'Cochabamba',
      stb_ciudad: 'Cochabamba',
      stb_direccion: 'Av. Aniceto Arce 0-1',
    };
    const sedeSopocachi: Establecimiento = {
      ...mockEstablecimiento,
      stb_id: 2,
      stb_nombre: 'Policlínico CNS Sopocachi',
      stb_departamento: 'La Paz',
      stb_ciudad: 'La Paz',
      stb_direccion: 'Av. 6 de Agosto 2874',
    };
    const sedeElAlto: Establecimiento = {
      ...mockEstablecimiento,
      stb_id: 15,
      stb_nombre: 'Hospital de Especialidades',
      stb_departamento: 'La Paz',
      stb_ciudad: 'El Alto',
      stb_direccion: '',
    };

    beforeEach(() => {
      establecimientoServiceSpy.listarEstablecimientosParaLogin.and.returnValue(
        of([mockEstablecimiento, sedeSopocachi, sedeElAlto, sedeCochabamba])
      );
      component.ngOnInit();
      fixture.detectChanges();
    });

    it('inicia en Nivel 1 (nacional) con 9 departamentos y clusters por proximidad', () => {
      const deptos = fixture.debugElement.queryAll(By.css('.depto-path'));
      expect(deptos.length).toBe(9);
      const deshabilitados = fixture.debugElement.queryAll(By.css('.depto-path--sin-sede'));
      expect(deshabilitados.length).toBe(7);

      const clusters = fixture.debugElement.queryAll(By.css('.marcador-cluster'));
      expect(clusters.length).toBe(2); // Grupo La Paz-El Alto (3) + Cochabamba (1)

      const mapaComp = fixture.debugElement.query(By.directive(MapaBoliviaLoginComponent))
        .componentInstance as MapaBoliviaLoginComponent;
      expect(mapaComp.nivelVista).toBe('nacional');
    });

    it('al hacer clic en grupo metropolitano con varias sedes pasa a Nivel 2 (ciudad) sin elegir sucursal arbitrariamente', fakeAsync(() => {
      const grupoLaPaz = fixture.debugElement
        .queryAll(By.css('.marcador-cluster'))
        .find(el => (el.nativeElement.getAttribute('aria-label') || '').includes('3 sucursales'));
      expect(grupoLaPaz).toBeTruthy();

      grupoLaPaz!.triggerEventHandler('click', null);
      tick(1000);
      fixture.detectChanges();

      const mapaComp = fixture.debugElement.query(By.directive(MapaBoliviaLoginComponent))
        .componentInstance as MapaBoliviaLoginComponent;
      expect(mapaComp.nivelVista).toBe('ciudad');
      expect(mapaComp.zoomActual).toBeGreaterThan(3);
      expect(component.establecimientoSeleccionado).toBeNull();

      const marcadoresSucursal = fixture.debugElement.queryAll(By.css('.marcador-regional'));
      expect(marcadoresSucursal.length).toBe(4);
    }));

    it('pasa de Nivel 2 a Nivel 3 al elegir una sucursal y permite volver a la vista de ciudad', fakeAsync(() => {
      const mapaComp = fixture.debugElement.query(By.directive(MapaBoliviaLoginComponent))
        .componentInstance as MapaBoliviaLoginComponent;
      mapaComp.elegirGrupoNacional(mapaComp.gruposNacionales.find(g => g.cantidad === 3)!);
      tick(1000);
      fixture.detectChanges();

      const marcadorElAlto = fixture.debugElement
        .queryAll(By.css('.marcador-regional'))
        .find(el => (el.nativeElement.getAttribute('aria-label') || '').includes('El Alto'));
      expect(marcadorElAlto).toBeTruthy();

      marcadorElAlto!.triggerEventHandler('click', null);
      tick(1000);
      fixture.detectChanges();

      expect(mapaComp.nivelVista).toBe('sucursal');
      expect(component.establecimientoSeleccionado).toBe(15);
      expect(component.etiquetaEstablecimientoSeleccionado).toBe('Hospital de Especialidades — El Alto');
      expect(mapaComp.puedeVolverACiudad).toBeTrue();

      mapaComp.volverAVistaCiudad();
      tick(1000);
      fixture.detectChanges();
      expect(mapaComp.nivelVista).toBe('ciudad');
    }));

    it('sincroniza al hacer clic en una ciudad con sede única o zona departamental', fakeAsync(() => {
      const deptos = fixture.debugElement.queryAll(By.css('.depto-path--habilitado'));
      const deptoCbba = deptos.find(d => (d.nativeElement.textContent || '').includes('Cochabamba'));
      expect(deptoCbba).toBeTruthy();

      deptoCbba!.triggerEventHandler('click', null);
      tick(1000);
      fixture.detectChanges();

      expect(component.establecimientoSeleccionado).toBe(3);
      expect(component.etiquetaEstablecimientoSeleccionado).toBe('Hospital Obrero Cochabamba — Cochabamba');
      expect(component.selectorSede?.value).toBe(3);

      const tarjeta = fixture.debugElement.query(By.css('.tarjeta-regional'));
      expect(tarjeta).toBeTruthy();
      expect(tarjeta.nativeElement.textContent).toContain('Hospital Obrero Cochabamba');
    }));

    it('sincroniza desde el desplegable hacia el mapa enfocando Nivel 3', fakeAsync(() => {
      component.establecimientoSeleccionado = 15;
      fixture.detectChanges();
      tick(1000);
      fixture.detectChanges();

      const mapaComp = fixture.debugElement.query(By.directive(MapaBoliviaLoginComponent))
        .componentInstance as MapaBoliviaLoginComponent;
      expect(mapaComp.nivelVista).toBe('sucursal');
      expect(mapaComp.zoomActual).toBeGreaterThan(3);

      const marcadorActivo = fixture.debugElement.query(By.css('.marcador-regional--activo'));
      expect(marcadorActivo).toBeTruthy();
      expect(marcadorActivo.nativeElement.getAttribute('aria-label')).toContain('El Alto');
    }));

    it('permite controles manuales +, -, teclado y reinicio a Vista nacional dentro de límites', fakeAsync(() => {
      const mapaComp = fixture.debugElement.query(By.directive(MapaBoliviaLoginComponent))
        .componentInstance as MapaBoliviaLoginComponent;

      mapaComp.acercar();
      tick(350);
      fixture.detectChanges();
      expect(mapaComp.zoomActual).toBeGreaterThan(1.4);
      expect(mapaComp.vistaModificada).toBeTrue();

      mapaComp.restablecerVistaNacional();
      tick(1000);
      fixture.detectChanges();
      expect(mapaComp.zoomActual).toBe(1);
      expect(mapaComp.nivelVista).toBe('nacional');
      expect(mapaComp.vistaModificada).toBeFalse();
    }));

    it('desplaza la iluminación ambiental dinámica hacia occidente, oriente y sur según la sede seleccionada y calcula duración 500–900 ms', fakeAsync(() => {
      const sedeSantaCruz: Establecimiento = {
        ...mockEstablecimiento,
        stb_id: 4,
        stb_nombre: 'Clínica CNS Santa Cruz',
        stb_departamento: 'Santa Cruz',
        stb_ciudad: 'Santa Cruz de la Sierra',
        stb_direccion: 'Av. Cristo Redentor 1234',
      };
      const sedeTupiza: Establecimiento = {
        ...mockEstablecimiento,
        stb_id: 16,
        stb_nombre: 'Regional Tupiza - Caja de Salud de Caminos y R.A.',
        stb_departamento: 'Potosí',
        stb_ciudad: 'Tupiza',
        stb_direccion: '',
      };

      const marcadores = construirMarcadoresRegionales([
        mockEstablecimiento,
        sedeSantaCruz,
        sedeTupiza,
      ]);
      const lp = marcadores.find(m => m.id === 1)!;
      const sc = marcadores.find(m => m.id === 4)!;
      const tp = marcadores.find(m => m.id === 16)!;

      const camNacional = { cx: 500, cy: 560, zoom: 1 };
      const luzLp = calcularPosicionLuzPorcentaje(lp, camNacional, 800, 560);
      const luzSc = calcularPosicionLuzPorcentaje(sc, camNacional, 800, 560);
      const luzTp = calcularPosicionLuzPorcentaje(tp, camNacional, 800, 560);

      expect(luzLp.xPct).toBeLessThan(luzSc.xPct);
      expect(luzTp.yPct).toBeGreaterThan(75);

      const duracionCorta = calcularDuracionCamaraMs(camNacional, { cx: lp.x, cy: lp.y, zoom: 4 });
      const duracionLarga = calcularDuracionCamaraMs(
        { cx: lp.x, cy: lp.y, zoom: 12 },
        { cx: sc.x, cy: sc.y, zoom: 8 }
      );
      expect(duracionCorta).toBeGreaterThanOrEqual(500);
      expect(duracionLarga).toBeLessThanOrEqual(900);

      expect(fixture.debugElement.query(By.css('.mapa-capa-fondo'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.mapa-capa-textura'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.mapa-capa-iluminacion'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.bolivia-silueta-base'))).toBeTruthy();

      component.establecimientoSeleccionado = 3;
      fixture.detectChanges();
      tick(1000);
      fixture.detectChanges();

      expect(fixture.debugElement.query(By.css('.bolivia-ondas-ambientales'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.marcador-anillo-externo'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.bolivia-reflejo-cristal'))).toBeTruthy();
      expect(fixture.debugElement.query(By.css('.marco-perimetral-luminoso'))).toBeTruthy();
    }));

    it('intercambia entre mapa y fotografía conservando zoom, cámara y sucursal seleccionada', fakeAsync(() => {
      spyOn(window, 'matchMedia').and.returnValue({ matches: false } as MediaQueryList);
      const mapaComp = fixture.debugElement.query(By.directive(MapaBoliviaLoginComponent))
        .componentInstance as MapaBoliviaLoginComponent;

      component.establecimientoSeleccionado = 3; // Cochabamba
      fixture.detectChanges();
      tick(1000);
      fixture.detectChanges();

      const zoomPrevio = mapaComp.zoomActual;
      const camaraPrevia = { ...mapaComp.camara };
      expect(zoomPrevio).toBeGreaterThan(4);
      expect(mapaComp.vistaActiva).toBe('mapa');
      expect(mapaComp.etiquetaBotonIntercambio).toBe('Ver fotografía institucional');

      const btnIntercambio = fixture.debugElement.query(By.css('.btn-intercambio-vista'));
      expect(btnIntercambio).toBeTruthy();
      btnIntercambio.triggerEventHandler('click', null);
      fixture.detectChanges();

      expect(mapaComp.vistaActiva).toBe('fotografia');
      expect(mapaComp.enTransicionVista).toBeTrue();
      expect(mapaComp.etiquetaBotonIntercambio).toBe('Ver mapa interactivo');

      const img = fixture.debugElement.query(By.css('.foto-institucional-img'));
      expect(img.nativeElement.getAttribute('src')).toBe('assets/login/fachada-caja-salud.webp');

      const escenaMapaEl = fixture.debugElement.query(By.css('.escena-mapa')).nativeElement as HTMLElement;
      expect(escenaMapaEl.getAttribute('aria-hidden')).toBe('true');
      expect(escenaMapaEl.hasAttribute('inert')).toBeTrue();

      tick(620);
      fixture.detectChanges();
      expect(mapaComp.enTransicionVista).toBeFalse();

      // Al volver al mapa debe conservar exactamente la cámara y sucursal previas
      btnIntercambio.triggerEventHandler('click', null);
      tick(620);
      fixture.detectChanges();

      expect(mapaComp.vistaActiva).toBe('mapa');
      expect(mapaComp.zoomActual).toBe(zoomPrevio);
      expect(mapaComp.camara).toEqual(camaraPrevia);
      expect(component.establecimientoSeleccionado).toBe(3);
    }));

    it('actualiza la ubicación interna al cambiar el selector mientras se muestra la fotografía sin forzar regreso al mapa', fakeAsync(() => {
      const mapaComp = fixture.debugElement.query(By.directive(MapaBoliviaLoginComponent))
        .componentInstance as MapaBoliviaLoginComponent;

      component.establecimientoSeleccionado = 3; // Cochabamba
      fixture.detectChanges();
      tick(1000);

      mapaComp.intercambiarVista();
      tick(620);
      fixture.detectChanges();
      expect(mapaComp.vistaActiva).toBe('fotografia');

      const cxCochabamba = mapaComp.camara.cx;

      // Usuario cambia en el desplegable a El Alto (15) mientras ve la fotografía
      component.establecimientoSeleccionado = 15;
      fixture.detectChanges();

      expect(mapaComp.vistaActiva).toBe('fotografia');
      expect(mapaComp.marcadorSeleccionado?.id).toBe(15);
      expect(mapaComp.camara.cx).not.toBe(cxCochabamba);

      // Al regresar al mapa, aparece enfocado directamente en El Alto (La Paz)
      mapaComp.seleccionarVista('mapa');
      tick(620);
      fixture.detectChanges();
      expect(mapaComp.vistaActiva).toBe('mapa');
      expect(mapaComp.marcadorSeleccionado?.ciudad).toBe('El Alto');
    }));

    it('maneja clics rápidos repetidos y persiste únicamente la preferencia visual', fakeAsync(() => {
      const mapaComp = fixture.debugElement.query(By.directive(MapaBoliviaLoginComponent))
        .componentInstance as MapaBoliviaLoginComponent;

      mapaComp.intercambiarVista();
      tick(150);
      mapaComp.intercambiarVista();
      tick(150);
      mapaComp.intercambiarVista();
      tick(620);
      fixture.detectChanges();

      expect(mapaComp.vistaActiva).toBe('fotografia');
      expect(mapaComp.enTransicionVista).toBeFalse();
      expect(localStorage.getItem(PREFERENCIA_VISTA_LOGIN_KEY)).toBe('"fotografia"');

      // Al instanciar nuevamente el componente debe recordar la preferencia visual
      const nuevoFixture = TestBed.createComponent(MapaBoliviaLoginComponent);
      expect(nuevoFixture.componentInstance.vistaActiva).toBe('fotografia');
      nuevoFixture.destroy();
    }));

    it('renderiza marcadores Liquid Glass ampliados con áreas táctiles >= 48 unidades SVG, etiquetas sin colisión y ordenación Z superior', () => {
      const hits = fixture.debugElement.queryAll(By.css('.marcador-hit'));
      expect(hits.length).toBeGreaterThan(0);
      for (const hit of hits) {
        expect(Number(hit.nativeElement.getAttribute('r'))).toBeGreaterThanOrEqual(48);
      }

      const grupoOrbe = fixture.debugElement.query(By.css('.cluster-anillo'));
      expect(Number(grupoOrbe.nativeElement.getAttribute('r'))).toBeGreaterThanOrEqual(22);

      // Detección de colisiones prioriza el marcador activo/hover sobre los adyacentes
      const mapaComp = fixture.debugElement.query(By.directive(MapaBoliviaLoginComponent))
        .componentInstance as MapaBoliviaLoginComponent;
      const resueltas = resolverUbicacionEtiquetas(
        [
          { clave: 'a', x: 300, y: 600, texto: 'Cochabamba', radioMarcador: 24, prioritario: true, peso: 20 },
          { clave: 'b', x: 305, y: 615, texto: 'Sacaba', radioMarcador: 18.5, prioritario: false, peso: 10 },
        ],
        1,
        27
      );
      expect(resueltas.get('a')?.visible).toBeTrue();
      expect(mapaComp.gruposNacionalesVista.length).toBe(2);

      // Al hacer hover o foco por teclado, el elemento pasa al final del DOM (encima) y muestra tooltip enriquecido
      const primerCluster = fixture.debugElement.query(By.css('.marcador-cluster'));
      primerCluster.triggerEventHandler('focus', null);
      fixture.detectChanges();

      const tooltip = fixture.debugElement.query(By.css('.mapa-tooltip'));
      expect(tooltip).toBeTruthy();
      expect(tooltip.nativeElement.textContent).toContain('establecimiento');
    });

    it('redirige suavemente la cámara si el usuario cambia de ciudad antes de terminar la animación y activa onda de clic', fakeAsync(() => {
      spyOn(window, 'matchMedia').and.returnValue({ matches: false } as MediaQueryList);
      const mapaComp = fixture.debugElement.query(By.directive(MapaBoliviaLoginComponent))
        .componentInstance as MapaBoliviaLoginComponent;

      const grupoLaPaz = mapaComp.gruposNacionales.find(g => g.cantidad > 1)!;
      mapaComp.elegirGrupoNacional(grupoLaPaz);
      expect(mapaComp.ondaClicClave).toBe(grupoLaPaz.clave);

      tick(180);
      const zoomIntermedio = mapaComp.zoomActual;
      expect(zoomIntermedio).toBeGreaterThan(1);

      // Redirige mid-flight hacia Cochabamba
      component.establecimientoSeleccionado = 3;
      fixture.detectChanges();
      tick(1000);
      fixture.detectChanges();

      expect(mapaComp.nivelVista).toBe('sucursal');
      expect(mapaComp.marcadorSeleccionado?.id).toBe(3);
      expect(mapaComp.ondaClicClave).toBeNull();
    }));
  });
});
