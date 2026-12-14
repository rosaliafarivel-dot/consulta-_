import { Component } from '@angular/core';

@Component({
  standalone: false,
  templateUrl: './horarios-fichaje.page.html',
  styles: [`
    :host { display: flex; flex-direction: column; height: 100%; }
    .fichaje-topbar { padding: .85rem 1.25rem; border-bottom: 1px solid var(--glass-border-soft); display: flex; flex-wrap: wrap; gap: .5rem; align-items: center; justify-content: space-between; }
    .fichaje-stage { position: relative; flex: 1 1 auto; min-height: 0; }
  `]
})
export class HorariosFichajePage {
  vista: 'planificacion' | 'extra' = 'planificacion';
}
