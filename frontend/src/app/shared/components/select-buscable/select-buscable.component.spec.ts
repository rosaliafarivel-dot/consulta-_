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

describe('SelectBuscable: búsqueda por palabras', () => {
  const etiquetas = (porPalabras: boolean, texto: string) => {
    const c = new SelectBuscableComponent({ detectChanges() {}, markForCheck() {} } as any);
    c.porPalabras = porPalabras;
    c.opciones = ['A04 — Otras infecciones intestinales', 'B35.3 — Tiña del pie', 'E11.2 — Diabetes tipo 2 con complicaciones renales'].map((etiqueta, valor) => ({ valor, etiqueta }));
    c.alEscribir(texto);
    return c.visibles.map(o => o.etiqueta.split(' ')[0]);
  };

  it('muestra primero las palabras que empiezan con lo escrito', () => expect(etiquetas(true, 'tiña')).toEqual(['B35.3', 'A04']));
  it('encuentra palabras separadas y códigos', () => {
    expect(etiquetas(true, 'diabetes renal')).toEqual(['E11.2']);
    expect(etiquetas(true, 'b35.3')).toEqual(['B35.3']);
  });
  it('sin activarla, la búsqueda sigue igual que antes', () => {
    expect(etiquetas(false, 'tiña')).toEqual(['A04', 'B35.3']);
    expect(etiquetas(false, 'diabetes renal')).toEqual([]);
  });
});
