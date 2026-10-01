import { Component } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  standalone: false,
  selector: 'app-en-construccion',
  templateUrl: './en-construccion.page.html'
})
export class EnConstruccionPage {
  get seccion(): string {
    const partes = this.router.url.split('/').filter(Boolean);
    return partes[partes.length - 1]?.replace(/-/g, ' ') ?? '';
  }
  constructor(private router: Router) {}
}
