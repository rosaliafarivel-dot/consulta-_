import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { FormControl, Validators } from '@angular/forms';
import { FormFieldComponent } from './form-field.component';

describe('FormField: indicador de validación', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule], declarations: [FormFieldComponent], schemas: [CUSTOM_ELEMENTS_SCHEMA]
    }).compileComponents();
  });

  it('muestra el icono junto a la etiqueta y el mensaje al recibir un error', () => {
    const fixture = TestBed.createComponent(FormFieldComponent);
    fixture.componentInstance.label = 'Nombres';
    fixture.componentInstance.error = 'Ingrese los nombres.';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ff-label .ff-indicador-error')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Ingrese los nombres.');
    expect(fixture.nativeElement.classList.contains('ff-invalido')).toBeTrue();
    fixture.componentInstance.error = null;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ff-indicador-error')).toBeNull();
    expect(fixture.nativeElement.classList.contains('ff-invalido')).toBeFalse();
    fixture.destroy();
  });

  it('mantiene la validación existente de un control obligatorio tocado', () => {
    const fixture = TestBed.createComponent(FormFieldComponent);
    const control = new FormControl('', Validators.required);
    fixture.componentInstance.label = 'Apellido';
    fixture.componentInstance.control = control;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ff-indicador-error')).toBeNull();
    control.markAsTouched();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ff-error').textContent).toContain('Este campo es obligatorio');
    control.setValue('PRUEBA');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.ff-error')).toBeNull();
    fixture.destroy();
  });
});
