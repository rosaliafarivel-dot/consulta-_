import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Contenedor de página responsivo. Centra el contenido con un ancho máximo en
 * pantallas anchas y usa padding a sangre completa en teléfono. Ofrece un
 * encabezado con título/subtítulo y slots proyectados para acciones y filtros.
 */
@Component({
  standalone: false,
  selector: 'app-page-scaffold',
  templateUrl: './page-scaffold.component.html',
  styleUrls: ['./page-scaffold.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PageScaffoldComponent {
  @Input() titulo?: string;
  @Input() subtitulo?: string;
}
