import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SelectBuscableComponent } from './select-buscable.component';

@Component({
  standalone: false,
  template: '<app-select-buscable [(ngModel)]="valor" [opciones]="opciones" [disabled]="bloqueado"></app-select-buscable>'
})
class FormularioPrueba {
  valor = '';
  bloqueado = false;
  // Reproduce una lista que el padre vuelve a construir en cada detección.
  get opciones() {
    return [
      { valor: '1', etiqueta: 'Empresa uno', detalle: 'NIT: 101' },
      { valor: '2', etiqueta: 'Empresa dos', detalle: 'NIT: 202' }
    ];
  }
}

describe('SelectBuscable: selección de entidad empleadora', () => {
  let fixture: ComponentFixture<FormularioPrueba>;
  const panel = () => document.querySelector('.sb__panel') as HTMLElement;
  const opciones = () => Array.from(panel().querySelectorAll<HTMLElement>('.sb__opcion'));
  const abrir = async () => {
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    await fixture.whenStable();
  };
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, FormsModule],
      declarations: [FormularioPrueba, SelectBuscableComponent],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    }).compileComponents();
    fixture = TestBed.createComponent(FormularioPrueba);
    fixture.detectChanges();
    await fixture.whenStable();
  });
  afterEach(() => fixture.destroy());

  it('mantiene la fila durante el hover y guarda la empresa al hacer clic', async () => {
    await abrir();
    const fila = opciones()[1];
    fila.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    expect(opciones()[1]).toBe(fila);
    fila.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(opciones()[1]).toBe(fila);
    fila.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.valor).toBe('2');
    expect(fixture.nativeElement.querySelector('.sb__texto').textContent).toContain('Empresa dos');
    expect(document.querySelector('.sb__panel')).toBeNull();
  });

  it('selecciona mediante clic sin depender del mousedown, como una activación táctil', async () => {
    await abrir();
    opciones()[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.valor).toBe('1');
  });

  it('busca por NIT y selecciona con el teclado', async () => {
    await abrir();
    const entrada = panel().querySelector('input')!;
    entrada.value = '202';
    entrada.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(opciones().length).toBe(1);
    entrada.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.valor).toBe('2');
  });
});
