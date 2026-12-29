import { Component, HostListener, OnInit } from '@angular/core';
import { ItemMenu, Modulo } from '../../core/models/modulo.model';
import { ModuloService } from '../../core/services/modulo.service';

@Component({
  standalone: false, selector: 'app-reserva-fichas', templateUrl: './reserva-fichas.page.html' })
export class ReservaFichasPage implements OnInit {
  modulo: Modulo | null = null;
  menuItems: ItemMenu[] = [];
  constructor(private moduloService: ModuloService) {}
  ngOnInit(): void {
    this.moduloService.obtenerModulos().subscribe(m => { this.modulo = m.find(x => x.mdl_id === 3) ?? null; });
    this.moduloService.obtenerMenusDeModulo(3).subscribe(items => this.menuItems = items);
  }

  /** Convierte en vivo a MAYÚSCULAS todos los campos de texto en Reserva de Fichas (excepto correo/password). */
  @HostListener('input', ['$event'])
  onInputMayusculas(event: Event): void {
    const target = event.target as (HTMLInputElement | HTMLTextAreaElement | null);
    if (!target || (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA')) return;
    const type = (target.getAttribute('type') || 'text').toLowerCase();
    if (['email', 'password', 'number', 'date', 'time', 'datetime-local', 'file', 'checkbox', 'radio', 'range'].includes(type)) return;
    if (target.closest('ion-searchbar')) return;

    const host = target.closest('ion-input, ion-textarea') as (HTMLElement & { value?: string }) | null;
    const meta = [
      target.getAttribute('name'),
      target.getAttribute('id'),
      target.getAttribute('placeholder'),
      target.getAttribute('autocomplete'),
      host?.getAttribute('formControlName'),
      host?.getAttribute('name'),
    ].filter(Boolean).join(' ');
    if (/email|correo|password|clave/i.test(meta)) return;

    const actual = target.value;
    if (typeof actual !== 'string') return;
    target.style.textTransform = 'uppercase';
    const upper = actual.toUpperCase();
    if (actual === upper) return;

    const start = target.selectionStart;
    const end = target.selectionEnd;
    target.value = upper;
    if (host && 'value' in host && host.value !== upper) {
      host.value = upper;
    }
    if (start !== null && end !== null && typeof target.setSelectionRange === 'function') {
      try { target.setSelectionRange(start, end); } catch {}
    }
  }
}
