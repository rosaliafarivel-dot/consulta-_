import { Component, ViewEncapsulation } from '@angular/core';

@Component({
  standalone: false,
  selector: 'app-activos',
  styleUrls: ['./activos.page.scss'],
  encapsulation: ViewEncapsulation.None,
  template: '<ion-router-outlet></ion-router-outlet>'
})
export class ActivosPage {}
