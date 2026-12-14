import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Sub-pestañas de "Personal" idénticas al sistema PHP INTEGRA. */
@Component({
  selector: 'app-personal-tabs',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <ul class="nav nav-tabs integra-personal-tabs mb-3">
      <li class="nav-item">
        <a class="nav-link" routerLink="/empleados" routerLinkActive="active">
          <i class="bi bi-people me-1"></i> Personal
        </a>
      </li>
      <li class="nav-item">
        <a class="nav-link" routerLink="/movimientos" routerLinkActive="active">
          <i class="bi bi-geo-alt text-warning me-1"></i> Cambio de Regional
        </a>
      </li>
    </ul>
  `,
  styles: [`
    .integra-personal-tabs {
      border-bottom: 1px solid var(--border-subtle, #e2e8f0);
      gap: 4px;
    }
    .integra-personal-tabs .nav-link {
      font-size: 0.85rem;
      font-weight: 500;
      color: var(--text-muted, #64748b);
      border: 1px solid transparent;
      border-radius: 8px 8px 0 0;
      padding: 8px 16px;
      background: transparent;
    }
    .integra-personal-tabs .nav-link.active {
      color: var(--text-main, #0f172a);
      font-weight: 600;
      background: var(--bg-card, #ffffff);
      border-color: var(--border-subtle, #e2e8f0) var(--border-subtle, #e2e8f0) var(--bg-card, #ffffff);
    }
  `],
})
export class PersonalTabsComponent {}
