import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { AppComponent } from './app.component';

@Component({ template: '', standalone: true })
class PantallaPruebaComponent {}

describe('AppComponent', () => {

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AppComponent],
      providers: [provideRouter([
        { path: 'login', component: PantallaPruebaComponent },
        { path: 'portal-empleador', component: PantallaPruebaComponent, data: { paletaPortal: true } },
        { path: 'verificar/documento/:uuid', component: PantallaPruebaComponent, data: { paletaPortal: true } },
      ])],
      schemas: [CUSTOM_ELEMENTS_SCHEMA],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('activa la paleta de INTEGRA solo en sus rutas al navegar', async () => {
    const fixture = TestBed.createComponent(AppComponent);
    const router = TestBed.inject(Router);
    const raiz = document.documentElement;
    const activa = raiz.classList.contains('tema-integra');

    try {
      await router.navigateByUrl('/login');
      expect(raiz.classList.contains('tema-integra')).toBeTrue();
      await router.navigateByUrl('/portal-empleador');
      expect(raiz.classList.contains('tema-integra')).toBeFalse();
      await router.navigateByUrl('/verificar/documento/prueba');
      expect(raiz.classList.contains('tema-integra')).toBeFalse();
      await router.navigateByUrl('/login');
      expect(raiz.classList.contains('tema-integra')).toBeTrue();
    } finally {
      fixture.destroy();
      raiz.classList.toggle('tema-integra', activa);
    }
  });
});
